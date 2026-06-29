import { supabase } from "@/integrations/supabase/client";
import { insertProfileFn, updateProfileFn } from "./db.functions";
import type { ViewerProfile, AppSettings } from "./types";

function rowToProfile(row: any): ViewerProfile {
  return {
    username: row.username,
    nickname: row.nickname ?? undefined,
    userId: row.user_id ?? undefined,
    profilePicture: row.profile_picture ?? undefined,
    royaltyBalance: Number(row.royalty_balance ?? 0),
    comments: row.comments ?? 0,
    giftsReceived: row.gifts_received ?? 0,
    follows: row.follows ?? 0,
    shares: row.shares ?? 0,
    songRequests: row.song_requests ?? 0,
    skipsUsed: row.skips_used ?? 0,
    totalSpins: row.total_spins ?? 0,
    totalRoyaltiesWon: Number(row.total_royalties_won ?? 0),
    totalRoyaltiesSpent: Number(row.total_royalties_spent ?? 0),
    biggestWin: Number(row.biggest_win ?? 0),
    lastSpinTime: row.last_spin_time ? Number(row.last_spin_time) : undefined,
    lastSeen: row.last_seen ? new Date(row.last_seen).getTime() : Date.now(),
  };
}

export async function getProfile(username: string): Promise<ViewerProfile | null> {
  const { data } = await supabase
    .from("viewer_profiles")
    .select("*")
    .eq("username", username)
    .maybeSingle();
  return data ? rowToProfile(data) : null;
}

export async function getOrCreateProfile(
  username: string,
  starter: number,
  meta?: { nickname?: string; userId?: string; profilePicture?: string },
): Promise<ViewerProfile> {
  const existing = await getProfile(username);
  if (existing) {
    if (meta && (meta.nickname || meta.profilePicture || meta.userId)) {
      await updateProfileFn({
        data: {
          username,
          patch: {
            nickname: meta.nickname ?? existing.nickname ?? null,
            user_id: meta.userId ?? existing.userId ?? null,
            profile_picture: meta.profilePicture ?? existing.profilePicture ?? null,
            last_seen: new Date().toISOString(),
          },
        },
      });
    }
    return existing;
  }
  const row = await insertProfileFn({
    data: {
      row: {
        username,
        nickname: meta?.nickname ?? null,
        user_id: meta?.userId ?? null,
        profile_picture: meta?.profilePicture ?? null,
        royalty_balance: starter,
        last_seen: new Date().toISOString(),
      },
    },
  });
  return rowToProfile(row);
}

export async function adjustBalance(username: string, delta: number): Promise<number> {
  const p = await getProfile(username);
  if (!p) throw new Error("Profile missing");
  const next = p.royaltyBalance + delta;
  const patch: any = { royalty_balance: next, last_seen: new Date().toISOString() };
  if (delta < 0) patch.total_royalties_spent = p.totalRoyaltiesSpent + -delta;
  else patch.total_royalties_won = p.totalRoyaltiesWon + delta;
  await updateProfileFn({ data: { username, patch } });
  return next;
}

export async function applyGift(
  username: string,
  diamondCount: number,
  repeatCount: number,
  settings: AppSettings,
  meta?: { nickname?: string; userId?: string; profilePicture?: string },
): Promise<{ profile: ViewerProfile; reward: number }> {
  const reward = Math.max(10, (diamondCount || 0) * (repeatCount || 1));
  const p = await getOrCreateProfile(username, settings.starterRoyalties, meta);
  const next = p.royaltyBalance + reward;
  await updateProfileFn({
    data: {
      username,
      patch: {
        royalty_balance: next,
        gifts_received: p.giftsReceived + 1,
        total_royalties_won: p.totalRoyaltiesWon + reward,
        last_seen: new Date().toISOString(),
      },
    },
  });
  const updated = (await getProfile(username))!;
  return { profile: updated, reward };
}

export async function applyFollow(
  username: string,
  settings: AppSettings,
  meta?: { nickname?: string; userId?: string; profilePicture?: string },
) {
  const p = await getOrCreateProfile(username, settings.starterRoyalties, meta);
  const reward = settings.followReward;
  await updateProfileFn({
    data: {
      username,
      patch: {
        royalty_balance: p.royaltyBalance + reward,
        follows: p.follows + 1,
        total_royalties_won: p.totalRoyaltiesWon + reward,
        last_seen: new Date().toISOString(),
      },
    },
  });
  return reward;
}

export async function applyShare(
  username: string,
  settings: AppSettings,
  meta?: { nickname?: string; userId?: string; profilePicture?: string },
) {
  const p = await getOrCreateProfile(username, settings.starterRoyalties, meta);
  const reward = settings.shareReward;
  await updateProfileFn({
    data: {
      username,
      patch: {
        royalty_balance: p.royaltyBalance + reward,
        shares: p.shares + 1,
        total_royalties_won: p.totalRoyaltiesWon + reward,
        last_seen: new Date().toISOString(),
      },
    },
  });
  return reward;
}

export async function applyComment(
  username: string,
  meta?: { nickname?: string; userId?: string; profilePicture?: string },
  starter = 100,
) {
  const p = await getOrCreateProfile(username, starter, meta);
  await updateProfileFn({
    data: {
      username,
      patch: { comments: p.comments + 1, last_seen: new Date().toISOString() },
    },
  });
}

export type TransferResult =
  | { ok: true; sender: string; recipient: string; amount: number }
  | { ok: false; reason: string };

export async function transferRoyalties(
  sender: string,
  recipient: string,
  amount: number,
  settings: AppSettings,
): Promise<TransferResult> {
  if (!Number.isFinite(amount) || amount < 5 || amount > 500) {
    return { ok: false, reason: "Transfers must be between 5 and 500 Royalties." };
  }
  if (sender.toLowerCase() === recipient.toLowerCase()) {
    return { ok: false, reason: "You cannot send Royalties to yourself." };
  }
  const senderProfile = await getProfile(sender);
  if (!senderProfile) {
    return { ok: false, reason: `${sender} has no Royalties yet.` };
  }
  if (senderProfile.royaltyBalance < amount) {
    return { ok: false, reason: `${sender} needs more Royalties to send.` };
  }
  const recipientProfile = await getOrCreateProfile(
    recipient,
    settings.starterRoyalties,
  );
  await updateProfileFn({
    data: {
      username: sender,
      patch: {
        royalty_balance: senderProfile.royaltyBalance - amount,
        total_royalties_spent: senderProfile.totalRoyaltiesSpent + amount,
      },
    },
  });
  await updateProfileFn({
    data: {
      username: recipient,
      patch: {
        royalty_balance: recipientProfile.royaltyBalance + amount,
        total_royalties_won: recipientProfile.totalRoyaltiesWon + amount,
      },
    },
  });
  return { ok: true, sender, recipient, amount };
}

export { rowToProfile };