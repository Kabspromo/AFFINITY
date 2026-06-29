// Orchestrates an InternalEvent into all side effects: royalties, activities, song requests, wheel.

import type { InternalEvent, AppSettings, Track, WheelSpin } from "./types";
import { parseCommand } from "./command-parser";
import {
  applyComment,
  applyFollow,
  applyGift,
  applyShare,
  getOrCreateProfile,
  getProfile,
  adjustBalance,
  transferRoyalties,
} from "./royalty-engine";
import { pushActivity } from "./activity";
import { insertSongRequest } from "./song-store";
import { checkCooldown, resolveSpin, validateSpinAmount, commitSpin } from "./wheel-engine";
import { fmt } from "./number-format";
import { useEphemeral } from "./ephemeral-store";
import { broadcastWheel } from "./realtime";
import { spotifySearch, spotifyQueueTrack, spotifySkip } from "./spotify.functions";

type Ctx = { settings: AppSettings };

const likeLogThrottle = new Map<string, number>();

export async function handleEvent(event: InternalEvent, ctx: Ctx) {
  const settings = ctx.settings;
  switch (event.type) {
    case "comment":
      await onComment(event, settings);
      break;
    case "gift": {
      const { reward } = await applyGift(event.username, event.diamondCount, event.repeatCount, settings, {
        nickname: event.nickname,
        userId: event.userId,
        profilePicture: event.profilePicture,
      });
      await pushActivity("gift", `${event.username} earned ${fmt(reward)} Royalties from ${event.giftName}.`);
      break;
    }
    case "follow": {
      const reward = await applyFollow(event.username, settings, {
        nickname: event.nickname,
        userId: event.userId,
        profilePicture: event.profilePicture,
      });
      await pushActivity("royalty", `${event.username} followed and earned ${fmt(reward)} Royalties.`);
      break;
    }
    case "share": {
      const reward = await applyShare(event.username, settings, {
        nickname: event.nickname,
        userId: event.userId,
        profilePicture: event.profilePicture,
      });
      await pushActivity("royalty", `${event.username} shared the LIVE and earned ${fmt(reward)} Royalties.`);
      break;
    }
    case "like": {
      if (!settings.likeRewardEnabled || !event.username) return;
      const reward = (event.count ?? 1) * settings.likeReward;
      const p = await getOrCreateProfile(event.username, settings.starterRoyalties);
      await adjustBalance(event.username, reward);
      const now = Date.now();
      const last = likeLogThrottle.get(event.username) ?? 0;
      if (now - last > 30000) {
        likeLogThrottle.set(event.username, now);
        await pushActivity("royalty", `${event.username} earned ${fmt(reward)} Royalties from likes.`);
      }
      void p;
      break;
    }
    case "subscribe":
      await applyFollow(event.username, settings, {
        nickname: event.nickname,
        userId: event.userId,
        profilePicture: event.profilePicture,
      });
      await pushActivity("royalty", `Star ${event.username} became a premium supporter.`);
      break;
    case "roomUser":
      // tracked via tikfinity counters; no activity spam
      break;
  }
}

async function onComment(
  event: Extract<InternalEvent, { type: "comment" }>,
  settings: AppSettings,
) {
  await applyComment(
    event.username,
    {
      nickname: event.nickname,
      userId: event.userId,
      profilePicture: event.profilePicture,
    },
    settings.starterRoyalties,
  );
  const cmd = parseCommand(event.comment);
  switch (cmd.type) {
    case "songRequest":
      await handleSongRequest(event.username, event.profilePicture, event.nickname, cmd.query, settings);
      break;
    case "skip":
      await handleSkip(event.username, settings);
      break;
    case "spin":
      await handleSpin(event.username, event.profilePicture, cmd.amount, settings);
      break;
    case "balance": {
      const p = await getProfile(event.username);
      const bal = p?.royaltyBalance ?? 0;
      broadcastWheel({ kind: "balance", username: event.username, balance: bal });
      await pushActivity("royalty", `${event.username} has ${fmt(bal)} Royalties.`);
      break;
    }
    case "transfer": {
      const result = await transferRoyalties(event.username, cmd.target, cmd.amount, settings);
      if (result.ok) {
        await pushActivity(
          "transfer",
          `${result.sender} sent ${fmt(result.amount)} Royalties to ${result.recipient}.`,
        );
      } else {
        await pushActivity("error", result.reason);
      }
      break;
    }
    case "queue":
    case "nowPlaying":
    case "unknown":
      // chat-only, no side effect
      break;
  }
}

async function handleSongRequest(
  username: string,
  profilePicture: string | undefined,
  nickname: string | undefined,
  query: string,
  settings: AppSettings,
) {
  if (!settings.songRequestsEnabled) {
    await pushActivity("system", `Song requests are paused right now.`);
    return;
  }
  const profile = await getOrCreateProfile(username, settings.starterRoyalties, {
    nickname,
    profilePicture,
  });
  const cost = settings.songRequestCost;
  if (profile.royaltyBalance < cost) {
    await pushActivity("error", `${username} needs more Royalties to request a song.`);
    return;
  }
  await adjustBalance(username, -cost);
  // Search Spotify. In mock mode, create a real local track so the overlay still updates.
  let track: Track | undefined;
  let mock = true;
  let errorMsg: string | undefined;
  try {
    const res = await spotifySearch({ data: { query } });
    mock = res.mock;
    track = res.tracks[0];
  } catch (e) {
    errorMsg = (e as Error)?.message;
  }
  if (!track && mock) {
    track = createMockTrack(query);
    console.info("[spotify mock] now playing", track);
  }
  if (track && !mock) {
    try {
      const q = await spotifyQueueTrack({ data: { uri: track.uri } });
      if (!q.ok) {
        errorMsg = q.error;
      }
    } catch (e) {
      errorMsg = (e as Error)?.message;
    }
  }
  await insertSongRequest({
    username,
    nickname,
    profilePicture,
    query,
    track,
    status: track ? (mock ? "pending" : "queued") : "failed",
    error: errorMsg,
  });
  if (track) {
    await pushActivity(
      "song",
      `${username} requested ${track.name} by ${track.artists.join(", ")}.`,
    );
  } else {
    await pushActivity("song", `${username} requested "${query}" but no track was found.`);
  }
}

function createMockTrack(query: string): Track {
  const cleaned = query.trim().replace(/\s+/g, " ") || "Studio Request";
  const dashParts = cleaned.split(/\s+-\s+/);
  const words = cleaned.split(" ");
  const name = dashParts.length > 1 ? dashParts[0] : cleaned;
  const artist = dashParts.length > 1 ? dashParts.slice(1).join(" - ") : words.length > 1 ? words[0] : "VIP Studio";
  return {
    id: `mock-${cleaned.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
    uri: `mock:${cleaned}`,
    name,
    artists: [artist],
    albumName: "Mock Mode Queue",
    durationMs: 210000,
    progressMs: 0,
    isPlaying: true,
  };
}

async function handleSkip(username: string, settings: AppSettings) {
  const p = await getProfile(username);
  if (!p) {
    await pushActivity("error", `${username} needs more Royalties to skip.`);
    return;
  }
  if (p.royaltyBalance < settings.skipCost) {
    await pushActivity("error", `${username} needs more Royalties to skip.`);
    return;
  }
  await adjustBalance(username, -settings.skipCost);
  try {
    await spotifySkip();
  } catch {
    // mock mode
  }
  await pushActivity("skip", `${username} skipped the track for ${fmt(settings.skipCost)} Royalties.`);
}

async function handleSpin(
  username: string,
  profilePicture: string | undefined,
  amount: number | undefined,
  settings: AppSettings,
) {
  console.info("[wheel] Spin requested", { username, amount });
  const validation = validateSpinAmount(amount, settings);
  if (!validation.ok) {
    console.warn("[wheel] Spin rejected", { username, reason: validation.reason });
    await pushActivity("error", validation.reason);
    return;
  }
  if (amount !== undefined && !settings.boostedSpinsEnabled) {
    const reason = "Boosted spins are paused right now.";
    console.warn("[wheel] Spin rejected", { username, reason });
    await pushActivity("error", reason);
    return;
  }
  const profile = await getOrCreateProfile(username, settings.starterRoyalties, { profilePicture });
  if (profile.royaltyBalance < validation.cost) {
    const reason = `${username} needs more Royalties to spin.`;
    console.warn("[wheel] Spin rejected", { username, reason, balance: profile.royaltyBalance, cost: validation.cost });
    await pushActivity("error", reason);
    return;
  }
  if (!checkCooldown(profile, settings.wheelCooldownSeconds)) {
    const reason = `${username}, wait a few seconds before spinning again.`;
    console.warn("[wheel] Spin rejected", { username, reason });
    await pushActivity("system", reason);
    return;
  }

  console.info("[wheel] Spin accepted", { username, amount: validation.amount, multiplier: validation.multiplier });
  const forced = useEphemeral.getState().forcedSegmentIndex;
  const { base, reward, segmentIndex } = resolveSpin(validation.multiplier, forced);
  if (forced != null) useEphemeral.getState().setForcedSegment(null);

  try {
    await commitSpin(username, validation.amount, validation.multiplier, base, reward);
  } catch (error) {
    console.warn("[wheel] Spin rejected", { username, reason: "commit failed", error });
    await pushActivity("error", `Spin for ${username} could not be saved. Check Supabase service-role/RLS settings.`).catch((activityError) => console.warn("[wheel] Spin error activity failed", activityError));
    throw error;
  }

  const spin: WheelSpin = {
    id: globalThis.crypto?.randomUUID?.() ?? `${username}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    username,
    profilePicture: profilePicture ?? profile.profilePicture,
    amount: validation.amount,
    multiplier: validation.multiplier,
    base,
    reward,
    segmentIndex,
    startedAt: Date.now(),
  };

  useEphemeral.getState().enqueueSpin(spin);
  console.info("[wheel] Spin queued", {
    id: spin.id,
    username,
    queueLength: useEphemeral.getState().wheelQueue.length,
    amount: spin.amount,
    reward: spin.reward,
  });
  broadcastWheel({ kind: "queued", spin });
  await pushActivity("spin", `${username}'s Producer Spin has joined the queue.`);
  tryStartNextSpin();
}

let spinResultTimer: ReturnType<typeof setTimeout> | null = null;
let spinTimer: ReturnType<typeof setTimeout> | null = null;
function tryStartNextSpin() {
  const state = useEphemeral.getState();
  if (state.wheelCurrent) return;
  const next = state.startNextSpin();
  if (!next) return;
  console.info("[wheel] Spin started", {
    id: next.id,
    username: next.username,
    remainingQueue: useEphemeral.getState().wheelQueue.length,
  });
  broadcastWheel({ kind: "start", spin: next });

  if (spinResultTimer) clearTimeout(spinResultTimer);
  spinResultTimer = setTimeout(() => {
    useEphemeral.getState().setWheelCurrent({ ...next, phase: "result" });
    console.info("[wheel] Spin result emitted", { id: next.id, username: next.username, reward: next.reward });
    broadcastWheel({ kind: "result", spin: next });
    void pushActivity(
      "spin",
      next.reward > 0
        ? `${next.username} won ${fmt(next.reward)} Royalties.`
        : `${next.username} spun and won no Royalties this time.`,
    ).catch((activityError) => console.warn("[wheel] Spin result activity failed", activityError));
    if (spinTimer) clearTimeout(spinTimer);
    spinTimer = setTimeout(() => {
      useEphemeral.getState().setWheelCurrent(null);
      const queueLength = useEphemeral.getState().wheelQueue.length;
      console.info("[wheel] Spin completed", { id: next.id, queueLength });
      broadcastWheel({ kind: "complete", id: next.id });
      if (queueLength > 0) console.info("[wheel] Next queued spin starting", { queueLength });
      tryStartNextSpin();
    }, 5000);
  }, 5500);
}

export { tryStartNextSpin };
