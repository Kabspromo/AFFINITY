import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { NowPlayingCard } from "@/components/overlay/NowPlayingCard";
import { RoyaltyWheel } from "@/components/overlay/RoyaltyWheel";
import { ActivityTicker } from "@/components/overlay/ActivityTicker";
import { QueuePreview } from "@/components/overlay/QueuePreview";
import { useEphemeral } from "@/lib/ephemeral-store";
import {
  subscribeRealtimeStatus,
  subscribeWheel,
  type RealtimeStatus,
  type WheelBroadcast,
} from "@/lib/realtime";
import { loadSettings } from "@/lib/settings-store";
import { rowToActivity } from "@/lib/activity";
import type { SongRow } from "@/lib/song-store";
import type { ActivityItem, AppSettings, Track, WheelSpin } from "@/lib/types";
import { DEFAULT_SETTINGS } from "@/lib/types";
import { spotifyCurrent } from "@/lib/spotify.functions";
import { motion, AnimatePresence } from "framer-motion";
import { fmt } from "@/lib/number-format";

export const Route = createFileRoute("/overlay")({
  head: () => ({
    meta: [
      { title: "VIP Live Studio · Overlay" },
      { name: "description", content: "Browser overlay for OBS / TikTok LIVE Studio." },
    ],
  }),
  component: OverlayPage,
});

const INITIAL_REALTIME: RealtimeStatus = {
  connected: false,
  lastSent: null,
  lastReceived: null,
};

function OverlayPage() {
  const [songs, setSongs] = useState<SongRow[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [balanceToast, setBalanceToast] = useState<{ username: string; balance: number } | null>(null);
  const [overlayPresenceReady, setOverlayPresenceReady] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>(INITIAL_REALTIME);
  const clearWheelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentTrack = useEphemeral((s) => s.currentTrack);
  const currentRequester = useEphemeral((s) => s.currentRequester);
  const wheelCurrent = useEphemeral((s) => s.wheelCurrent);
  const setCurrentTrack = useEphemeral((s) => s.setCurrentTrack);
  const setWheelCurrent = useEphemeral((s) => s.setWheelCurrent);

  // Initial load
  useEffect(() => {
    let active = true;
    (async () => {
      const [s, songsRes, actRes] = await Promise.all([
        loadSettings(),
        supabase.from("song_requests").select("*").order("requested_at", { ascending: false }).limit(20),
        supabase.from("activity_items").select("*").order("created_at", { ascending: false }).limit(20),
      ]);
      if (!active) return;
      const songRows = (songsRes.data ?? []) as unknown as SongRow[];
      setSettings(s);
      setSongs(songRows);
      setActivity(((actRes.data ?? []) as any[]).map(rowToActivity));

      const latestTrack = songRows.find((row) => row.track && row.status !== "failed" && row.status !== "skipped");
      if (latestTrack?.track && !useEphemeral.getState().currentTrack) {
        setCurrentTrack(latestTrack.track, {
          username: latestTrack.username,
          profilePicture: latestTrack.profile_picture ?? undefined,
          nickname: latestTrack.nickname ?? undefined,
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [setCurrentTrack]);

  // Register this browser source as an active overlay client.
  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    root.classList.add("overlay-transparent");
    body.classList.add("overlay-transparent");

    const randomId = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
    const overlayId = `overlay-${randomId}`;
    const channel = supabase.channel("overlay-presence", {
      config: {
        presence: { key: overlayId },
        broadcast: { self: false, ack: false },
      },
    });

    channel.on("presence", { event: "sync" }, () => {
      console.info("[overlay presence] sync", channel.presenceState());
    });

    channel.subscribe(async (status) => {
      console.info("[overlay presence] status", status);
      if (status === "SUBSCRIBED") {
        await channel.track({ role: "overlay", at: Date.now(), page: "/overlay" });
        await channel.send({
          type: "broadcast",
          event: "overlay:connected",
          payload: { id: overlayId, at: Date.now() },
        });
        setOverlayPresenceReady(true);
        console.info("[overlay presence] overlay:connected", overlayId);
      }
      if (status === "CHANNEL_ERROR" || status === "CLOSED") {
        setOverlayPresenceReady(false);
      }
    });

    return () => {
      root.classList.remove("overlay-transparent");
      body.classList.remove("overlay-transparent");
      setOverlayPresenceReady(false);
      console.info("[overlay presence] overlay:disconnected", overlayId);
      void channel.send({
        type: "broadcast",
        event: "overlay:disconnected",
        payload: { id: overlayId, at: Date.now() },
      });
      void channel.untrack();
      supabase.removeChannel(channel);
    };
  }, []);

  // Realtime connection debug snapshot for the tiny overlay badge.
  useEffect(() => subscribeRealtimeStatus(setRealtimeStatus), []);

  // Realtime: song_requests + activity + settings
  useEffect(() => {
    const channel = supabase
      .channel("overlay-state")
      .on("postgres_changes", { event: "*", schema: "public", table: "song_requests" }, (p) => {
        if (p.eventType === "INSERT") {
          setSongs((prev) => [p.new as unknown as SongRow, ...prev].slice(0, 30));
          const row = p.new as unknown as SongRow;
          if (row.track) {
            setCurrentTrack(row.track, {
              username: row.username,
              profilePicture: row.profile_picture ?? undefined,
              nickname: row.nickname ?? undefined,
            });
          }
        } else if (p.eventType === "UPDATE") {
          setSongs((prev) => prev.map((r) => (r.id === (p.new as any).id ? (p.new as unknown as SongRow) : r)));
        } else if (p.eventType === "DELETE") {
          setSongs((prev) => prev.filter((r) => r.id !== (p.old as any).id));
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity_items" }, (p) => {
        setActivity((prev) => [rowToActivity(p.new), ...prev].slice(0, 50));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "app_settings" }, (p) => {
        const row = p.new as any;
        setSettings({
          songRequestsEnabled: row.song_requests_enabled,
          songRequestCost: row.song_request_cost,
          skipCost: row.skip_cost,
          starterRoyalties: row.starter_royalties,
          followReward: row.follow_reward,
          shareReward: row.share_reward,
          likeRewardEnabled: row.like_reward_enabled,
          likeReward: row.like_reward,
          wheelDefaultCost: row.wheel_default_cost,
          wheelMaxSpin: Number(row.wheel_max_spin),
          wheelCooldownSeconds: row.wheel_cooldown_seconds,
          boostedSpinsEnabled: row.boosted_spins_enabled,
        });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [setCurrentTrack]);

  // Wheel broadcast subscription
  useEffect(() => {
    const off = subscribeWheel((p: WheelBroadcast) => {
      console.info("[overlay wheel] event", p);
      if (clearWheelTimer.current) {
        clearTimeout(clearWheelTimer.current);
        clearWheelTimer.current = null;
      }
      if (p.kind === "start") {
        console.info("Overlay received wheel:start", p);
        setWheelCurrent({ ...(p.spin as WheelSpin), phase: "spinning" });
      } else if (p.kind === "result") {
        console.info("Overlay received wheel:result", p);
        setWheelCurrent({ ...(p.spin as WheelSpin), phase: "result" });
      } else if (p.kind === "complete") {
        console.info("Overlay received wheel:complete", p);
        clearWheelTimer.current = setTimeout(() => {
          const current = useEphemeral.getState().wheelCurrent;
          if (!current || current.id === p.id) setWheelCurrent(null);
        }, 1400);
      } else if (p.kind === "balance") {
        setBalanceToast({ username: p.username, balance: p.balance });
        setTimeout(() => setBalanceToast(null), 4000);
      }
    });
    return () => {
      off();
      if (clearWheelTimer.current) clearTimeout(clearWheelTimer.current);
    };
  }, [setWheelCurrent]);

  // Poll Spotify currently playing - keeps Now Playing always in sync with Spotify.
  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const res = await spotifyCurrent();
        if (!active) return;
        const cur = useEphemeral.getState().currentTrack;
        if (res.track) {
          const next = res.track as Track;
          console.info("[spotify] current track update", next);
          if (!cur || cur.id !== next.id || cur.progressMs !== next.progressMs) {
            // Match a recent song request to this track to keep requester DJ correct
            const match = songs.find((s) => s.track?.id === next.id);
            setCurrentTrack(
              next,
              match
                ? {
                    username: match.username,
                    profilePicture: match.profile_picture ?? undefined,
                    nickname: match.nickname ?? undefined,
                  }
                : undefined,
            );
          }
        } else if (cur && !res.mock) {
          // Real Spotify says nothing is playing. Do not clear mock-mode local requests.
          setCurrentTrack(null, null);
        }
      } catch {
        // ignore - Spotify might not be connected yet
      }
    }
    poll();
    const t = setInterval(poll, 3000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [setCurrentTrack, songs]);

  const connected = overlayPresenceReady && realtimeStatus.connected;

  return (
    <div data-overlay-root className="relative min-h-[100svh] w-full overflow-hidden bg-transparent text-cream">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent" />

      {/* Vertical 1080x1920 frame, scaled by the browser source viewport. */}
      <div className="relative mx-auto flex min-h-[100svh] w-full max-w-[1080px] flex-col gap-5 px-8 py-7 sm:px-10 sm:py-9">
        <div className="flex items-center justify-between gap-4">
          <motion.div
            className="glass-premium rounded-full px-4 py-2"
            animate={{ y: [0, -2, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          >
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-gold/90">
              <span className="h-2 w-2 rounded-full bg-gold pulse-gold" />
              VIP Live Studio
            </div>
          </motion.div>
          <StatusBadge
            connected={connected}
            detail={realtimeStatus.lastReceived ?? realtimeStatus.lastSent ?? "overlay ready"}
          />
        </div>

        <NowPlayingCard
          track={currentTrack}
          requester={currentRequester}
          skipCost={settings.skipCost}
          songCost={settings.songRequestCost}
        />

        <QueuePreview rows={songs} />

        <div className="mt-auto space-y-4 pb-3">
          <motion.div
            className="glass-premium rounded-2xl px-4 py-3 text-xs text-cream/80"
            animate={{ opacity: [0.82, 1, 0.82] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          >
            <SpinHint cost={settings.wheelDefaultCost} />
          </motion.div>
          <ActivityTicker items={activity} />
        </div>
      </div>

      <RoyaltyWheel current={wheelCurrent} />

      <AnimatePresence>
        {balanceToast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20 }}
            className="glass-premium fixed bottom-10 left-1/2 z-50 -translate-x-1/2 rounded-2xl px-6 py-4"
          >
            <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80">Royalty Balance</div>
            <div className="font-display text-xl text-cream">
              @{balanceToast.username}: <span className="gold-text font-bold">{fmt(balanceToast.balance)}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatusBadge({ connected, detail }: { connected: boolean; detail: string }) {
  return (
    <div className="glass-premium flex items-center gap-2 rounded-full px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-cream/75">
      <span className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-gold/70"}`} />
      <span className="text-cream/85">Overlay</span>
      <span className={connected ? "text-emerald-200" : "text-gold/80"}>{connected ? "Connected" : "Connecting"}</span>
      <span className="hidden max-w-[260px] truncate text-cream/35 sm:inline">{detail}</span>
    </div>
  );
}

function SpinHint({ cost }: { cost: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-semibold text-gold">!spin</span>
      <span className="text-cream/60">{fmt(cost)} Royalties, 0-30 base</span>
      <span className="text-cream/25">|</span>
      <span className="font-semibold text-gold">!spin amount</span>
      <span className="text-cream/60">multiplier x amount/10</span>
      <span className="ml-auto text-[10px] text-cream/40">No cash value. No prize redemption.</span>
    </div>
  );
}
