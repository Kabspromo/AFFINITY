import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TikFinityClient, type TikFinityState } from "@/lib/tikfinity-client";
import type { InternalEvent, ViewerProfile, AppSettings } from "@/lib/types";
import { DEFAULT_SETTINGS } from "@/lib/types";
import { handleEvent, tryStartNextSpin } from "@/lib/event-router";
import { loadSettings, saveSettings } from "@/lib/settings-store";
import { spotifyStatus, spotifyCurrent, spotifyReset } from "@/lib/spotify.functions";
import { useEphemeral } from "@/lib/ephemeral-store";
import { rowToProfile } from "@/lib/royalty-engine";
import { rowToActivity } from "@/lib/activity";
import type { ActivityItem } from "@/lib/types";
import { fmt } from "@/lib/number-format";
import { parseCommand } from "@/lib/command-parser";
import { pushActivity } from "@/lib/activity";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RoyaltyWheel } from "@/components/overlay/RoyaltyWheel";
import { broadcastWheel, subscribeRealtimeStatus, subscribeWheel, type RealtimeStatus, type WheelBroadcast } from "@/lib/realtime";
import type { WheelSpin } from "@/lib/types";
import { resolveSpin, validateSpinAmount } from "@/lib/wheel-engine";

type SupabaseDiagnostics = {
  supabaseUrlConfigured: boolean;
  anonKeyConfigured: boolean;
  serviceRoleKeyConfigured: boolean;
  databaseConnection: boolean;
  canReadRoyaltyUsers: boolean;
  canWriteTestUser: boolean;
  lastSafeError: string | null;
};
export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "VIP Live Studio · Admin" },
      { name: "description", content: "Control dashboard for TikFinity events, Spotify DJ, and the Royalty Wheel." },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  // -------- TikFinity --------
  const [tikUrl, setTikUrl] = useState("ws://localhost:21213/");
  const tfRef = useRef<TikFinityClient | null>(null);
  const tikfinity = useEphemeral((s) => s.tikfinity);
  const setTikFinity = useEphemeral((s) => s.setTikFinity);
  const spotify = useEphemeral((s) => s.spotify);
  const setSpotify = useEphemeral((s) => s.setSpotify);
  const currentTrack = useEphemeral((s) => s.currentTrack);
  const setCurrentTrack = useEphemeral((s) => s.setCurrentTrack);
  const wheelQueue = useEphemeral((s) => s.wheelQueue);
  const wheelCurrent = useEphemeral((s) => s.wheelCurrent);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [profiles, setProfiles] = useState<ViewerProfile[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [overlayConnected, setOverlayConnected] = useState(false);
  const [overlayClients, setOverlayClients] = useState(0);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>({
    connected: false,
    lastSent: null,
    lastReceived: null,
  });
  const [lastSocketEventSent, setLastSocketEventSent] = useState<string | null>(null);
  const [lastSocketEventReceived, setLastSocketEventReceived] = useState<string | null>(null);
  const [lastServerSpinEventReceived, setLastServerSpinEventReceived] = useState<string | null>(null);
  const [lastWheelError, setLastWheelError] = useState<string | null>(null);
  const [lastWheelResult, setLastWheelResult] = useState<string | null>(null);
  const [supabaseDiagnostics, setSupabaseDiagnostics] = useState<SupabaseDiagnostics | null>(null);
  const [supabaseDiagnosticsLoading, setSupabaseDiagnosticsLoading] = useState(false);
  const [supabaseLastDbError, setSupabaseLastDbError] = useState<string | null>(null);
  const [spotifyDetail, setSpotifyDetail] = useState<{
    expiresAt: number | null;
    scope: string | null;
    hasRefreshToken: boolean;
  }>({ expiresAt: null, scope: null, hasRefreshToken: false });
  const [spotifyBanner, setSpotifyBanner] = useState<{
    kind: "ok" | "error";
    reason?: string;
    desc?: string;
  } | null>(null);

  // Read ?spotify=connected|error&reason=&desc= from the callback redirect.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const flag = sp.get("spotify");
    if (!flag) return;
    if (flag === "connected") {
      setSpotifyBanner({ kind: "ok" });
    } else if (flag === "error") {
      setSpotifyBanner({
        kind: "error",
        reason: sp.get("reason") ?? "unknown",
        desc: sp.get("desc") ?? "Login failed. Check redirect URI and scopes in your Spotify dashboard.",
      });
    }
    // clean the URL so it doesn't stick on reload
    const clean = window.location.pathname + window.location.hash;
    window.history.replaceState({}, "", clean);
  }, []);

  const refreshSpotify = useCallback(async () => {
    const s = await spotifyStatus().catch(() => null);
    if (!s) return;
    setSpotify({ connected: s.connected, hasCredentials: s.hasCredentials, mockMode: s.mockMode });
    setSpotifyDetail({
      expiresAt: s.expiresAt ?? null,
      scope: s.scope ?? null,
      hasRefreshToken: s.hasRefreshToken ?? false,
    });
  }, [setSpotify]);

  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const dispatch = useCallback(
    (event: InternalEvent) => {
      handleEvent(event, { settings: settingsRef.current }).catch(console.error);
    },
    [],
  );

  // Init data
  useEffect(() => {
    (async () => {
      const [s, profRes, actRes] = await Promise.all([
        loadSettings(),
        supabase.from("viewer_profiles").select("*").order("royalty_balance", { ascending: false }).limit(50),
        supabase.from("activity_items").select("*").order("created_at", { ascending: false }).limit(50),
      ]);
      setSettings(s);
      setProfiles(((profRes.data ?? []) as any[]).map(rowToProfile));
      setActivity(((actRes.data ?? []) as any[]).map(rowToActivity));
      await refreshSpotify();
    })();
  }, [refreshSpotify]);

  // Re-check spotify status every 30s so the panel stays fresh.
  useEffect(() => {
    const t = setInterval(refreshSpotify, 30_000);
    return () => clearInterval(t);
  }, [refreshSpotify]);

  // Realtime subs
  useEffect(() => {
    const ch = supabase
      .channel("admin-state")
      .on("postgres_changes", { event: "*", schema: "public", table: "viewer_profiles" }, async () => {
        const r = await supabase
          .from("viewer_profiles")
          .select("*")
          .order("royalty_balance", { ascending: false })
          .limit(50);
        setProfiles(((r.data ?? []) as any[]).map(rowToProfile));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity_items" }, (p) => {
        setActivity((prev) => [rowToActivity(p.new), ...prev].slice(0, 80));
      })
      .on("presence", { event: "sync" }, () => {
        // not used
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  useEffect(() => {
    return subscribeRealtimeStatus((snapshot) => {
      setRealtimeStatus(snapshot);
      if (snapshot.lastSent) setLastSocketEventSent(snapshot.lastSent);
      if (snapshot.lastReceived) setLastSocketEventReceived(snapshot.lastReceived);
    });
  }, []);

  // Detect overlay presence via a separate channel
  useEffect(() => {
    const ch = supabase.channel("overlay-presence", {
      config: {
        presence: { key: `admin-${Math.random()}` },
        broadcast: { self: false, ack: false },
      },
    });

    const updateOverlayPresence = () => {
      const state = ch.presenceState();
      const count = Object.entries(state).reduce((total, [key, metas]) => {
        const entries = metas as Array<{ role?: string }>;
        const roleMatches = entries.filter((m) => m.role === "overlay").length;
        return total + (roleMatches || (key.startsWith("overlay-") ? entries.length : 0));
      }, 0);
      setOverlayClients(count);
      setOverlayConnected(count > 0);
      setLastSocketEventReceived(`overlay:presence:${count}`);
      console.info("[admin overlay presence]", { count, state });
    };

    ch.on("presence", { event: "sync" }, updateOverlayPresence);
    ch.on("broadcast", { event: "overlay:connected" }, ({ payload }) => {
      console.info("[admin overlay presence] overlay:connected", payload);
      setLastSocketEventReceived("overlay:connected");
      updateOverlayPresence();
    });
    ch.on("broadcast", { event: "overlay:disconnected" }, ({ payload }) => {
      console.info("[admin overlay presence] overlay:disconnected", payload);
      setLastSocketEventReceived("overlay:disconnected");
      updateOverlayPresence();
    });
    ch.subscribe(async (status) => {
      console.info("[admin overlay presence] status", status);
      if (status === "SUBSCRIBED") {
        await ch.track({ at: Date.now(), role: "admin" });
        updateOverlayPresence();
      }
    });
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  // Poll Spotify current track
  useEffect(() => {
    let active = true;
    async function tick() {
      try {
        const r = await spotifyCurrent();
        if (!active) return;
        if (r.track) {
          const cur = useEphemeral.getState().currentTrack;
          if (!cur || cur.id !== r.track.id) setCurrentTrack(r.track as any);
        }
      } catch {
        // ignore
      }
    }
    tick();
    const t = setInterval(tick, 8000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [setCurrentTrack]);

  // tickle wheel periodically (covers cases where router runs in another tab; here it's local)
  useEffect(() => {
    const t = setInterval(() => tryStartNextSpin(), 1500);
    return () => clearInterval(t);
  }, []);

  // Mirror wheel broadcasts into local store so the admin tab also renders the modal.
  const setWheelCurrentEph = useEphemeral((s) => s.setWheelCurrent);
  useEffect(() => {
    const off = subscribeWheel((p: WheelBroadcast) => {
      const eventName = `wheel:${p.kind}`;
      setLastServerSpinEventReceived(eventName);
      setLastSocketEventReceived(eventName);
      if (p.kind === "start") {
        setLastWheelError(null);
        setWheelCurrentEph({ ...(p.spin as WheelSpin), phase: "spinning" });
      } else if (p.kind === "result") {
        setLastWheelResult(`@${p.spin.username} won ${fmt(p.spin.reward)} from ${fmt(p.spin.amount)}`);
        setWheelCurrentEph({ ...(p.spin as WheelSpin), phase: "result" });
      } else if (p.kind === "complete") {
        setWheelCurrentEph(null);
      }
    });
    return off;
  }, [setWheelCurrentEph]);

  // TikFinity client lifecycle
  const connectTikFinity = () => {
    if (!tfRef.current) {
      tfRef.current = new TikFinityClient(tikUrl, {
        onEvent: (e) => dispatch(e),
        onStatus: (s) => setTikFinity(s),
      });
    } else {
      tfRef.current.setUrl(tikUrl);
    }
    tfRef.current.connect();
  };
  const disconnectTikFinity = () => {
    tfRef.current?.disconnect();
  };
  useEffect(() => {
    return () => tfRef.current?.disconnect();
  }, []);

  // ---------- Simulator state ----------
  const [simUser, setSimUser] = useState("nova");
  const [simNick, setSimNick] = useState("Nova");
  const [simAvatar, setSimAvatar] = useState("");
  const [simComment, setSimComment] = useState("!play Davido Feel");
  const [simGiftName, setSimGiftName] = useState("Rose");
  const [simDiamond, setSimDiamond] = useState(1);
  const [simRepeat, setSimRepeat] = useState(1);

  const simComm = () => void handleSimComment();
  const simGift = () =>
    dispatch({
      type: "gift",
      username: simUser,
      nickname: simNick,
      profilePicture: simAvatar || undefined,
      giftName: simGiftName,
      diamondCount: simDiamond,
      repeatCount: simRepeat,
    });
  const simFollow = () =>
    dispatch({ type: "follow", username: simUser, nickname: simNick, profilePicture: simAvatar || undefined });
  const simShare = () =>
    dispatch({ type: "share", username: simUser, nickname: simNick, profilePicture: simAvatar || undefined });
  const simLike = () => dispatch({ type: "like", username: simUser, count: 1 });

  const setWheelFailure = (message: string, error?: unknown) => {
    console.warn("[admin wheel]", message, error);
    setLastWheelError(message);
    setSupabaseLastDbError(message);
    setLastSocketEventReceived(`wheel:error:${message}`);
  };

  const postAdminApi = async <T,>(path: string, body: Record<string, unknown>): Promise<T> => {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || "Supabase admin request failed.");
    }
    return json.data as T;
  };

  const runSupabaseDiagnostics = async () => {
    setSupabaseDiagnosticsLoading(true);
    try {
      const res = await fetch("/api/supabase/diagnostics");
      const json = await res.json();
      if (!res.ok || json.ok === false) throw new Error(json.error || json.lastSafeError || "Supabase diagnostics failed.");
      setSupabaseDiagnostics(json as SupabaseDiagnostics);
      setSupabaseLastDbError(json.lastSafeError ?? null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Supabase diagnostics failed.";
      setSupabaseLastDbError(message);
      setLastWheelError(message);
    } finally {
      setSupabaseDiagnosticsLoading(false);
    }
  };

  const testSupabaseAdminWrite = async () => {
    setLastSocketEventSent("admin:testSupabaseWrite");
    try {
      await postAdminApi<{ username: string; balance: number }>("/api/royalties/give", {
        username: "vip_test",
        nickname: "VIP Test",
        amount: 1000,
      });
      setLastWheelError(null);
      setSupabaseLastDbError(null);
      await runSupabaseDiagnostics();
    } catch (error) {
      setWheelFailure(error instanceof Error ? error.message : "Supabase admin write test failed.", error);
    }
  };

  const simCommand = (comment: string) => {
    setSimComment(comment);
    const parsed = parseCommand(comment);
    if (parsed.type === "spin") {
      void simulateSpin(parsed.amount, comment);
      return;
    }
    console.info("[admin simulate] comment", { username: simUser, comment });
    setLastSocketEventSent("admin:simulateComment");
    setLastWheelError(null);
    dispatch({
      type: "comment",
      username: simUser,
      nickname: simNick,
      profilePicture: simAvatar || undefined,
      comment,
    });
  };

  const seedSpinUser = async (amount: number) => {
    const required = Math.max(amount, settingsRef.current.starterRoyalties, 10);
    await postAdminApi("/api/royalties/reset-user", {
      username: "vip_test",
      starter: required,
    });
  };

  const queueVisualWheelSpin = (amount: number | undefined, source: string, error?: unknown) => {
    const cost = amount ?? settingsRef.current.wheelDefaultCost;
    const validation = validateSpinAmount(amount, {
      ...settingsRef.current,
      boostedSpinsEnabled: true,
      wheelCooldownSeconds: 0,
      wheelMaxSpin: Math.max(settingsRef.current.wheelMaxSpin, cost),
    });
    if (!validation.ok) {
      setWheelFailure(validation.reason, error);
      return;
    }

    const forced = useEphemeral.getState().forcedSegmentIndex;
    const { base, reward, segmentIndex } = resolveSpin(validation.multiplier, forced);
    if (forced != null) useEphemeral.getState().setForcedSegment(null);

    const spin: WheelSpin = {
      id: `sim-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      username: "vip_test",
      profilePicture: simAvatar || undefined,
      amount: validation.amount,
      multiplier: validation.multiplier,
      base,
      reward,
      segmentIndex,
      startedAt: Date.now(),
    };

    if (error) console.warn("[admin simulate] DB-backed spin failed; using visual-only wheel", error);
    useEphemeral.getState().enqueueSpin(spin);
    broadcastWheel({ kind: "queued", spin });
    setLastSocketEventSent(source);
    setLastServerSpinEventReceived("wheel:queued");
    setLastSocketEventReceived("wheel:queued");
    setLastWheelError(error ? "DB-backed spin failed; playing visual-only wheel." : null);
    tryStartNextSpin();
  };

  const testWheelAnimationOnly = () => {
    console.info("[admin simulate] test wheel animation only");
    queueVisualWheelSpin(undefined, "admin:testWheelAnimation");
  };

  const simulateSpin = async (amount?: number, rawCommand?: string) => {
    const command = rawCommand ?? (amount ? `!spin ${amount}` : "!spin");
    const cost = amount ?? settingsRef.current.wheelDefaultCost;
    const startedAt = Date.now();
    console.info("[admin simulate] spin", { event: "admin:simulateSpin", command, cost });
    setLastSocketEventSent("admin:simulateSpin");
    setLastWheelError(null);
    try {
      await seedSpinUser(cost);
      await handleEvent(
        {
          type: "comment",
          username: "vip_test",
          nickname: "VIP Test",
          profilePicture: simAvatar || undefined,
          comment: command,
        },
        {
          settings: {
            ...settingsRef.current,
            boostedSpinsEnabled: true,
            wheelCooldownSeconds: 0,
            wheelMaxSpin: Math.max(settingsRef.current.wheelMaxSpin, cost),
          },
        },
      );
      tryStartNextSpin();
    } catch (error) {
      const state = useEphemeral.getState();
      const alreadyDispatched =
        (state.wheelCurrent?.username === "vip_test" && state.wheelCurrent.amount === cost && state.wheelCurrent.startedAt >= startedAt) ||
        state.wheelQueue.some((spin) => spin.username === "vip_test" && spin.amount === cost && spin.startedAt >= startedAt);
      if (alreadyDispatched) {
        console.warn("[admin simulate] DB write failed after wheel dispatch", error);
        setLastSocketEventReceived("wheel:dispatched-db-warning");
        tryStartNextSpin();
        return;
      }
      queueVisualWheelSpin(amount, "admin:simulateSpin", error);
    }
  };

  async function handleSimComment() {
    const parsed = parseCommand(simComment);
    if (parsed.type === "spin") {
      await simulateSpin(parsed.amount, simComment);
      return;
    }
    console.info("[admin simulate] comment", { username: simUser, comment: simComment });
    setLastSocketEventSent("admin:simulateComment");
    setLastWheelError(null);
    try {
      await handleEvent(
        {
          type: "comment",
          username: simUser,
          nickname: simNick,
          profilePicture: simAvatar || undefined,
          comment: simComment,
        },
        { settings: settingsRef.current },
      );
    } catch (error) {
      setWheelFailure("Simulated comment failed. Check Supabase service-role/RLS settings.", error);
    }
  }

  const resetTestCooldown = async () => {
    setLastSocketEventSent("admin:resetSpinCooldown");
    try {
      await postAdminApi("/api/royalties/reset-user", {
        username: "vip_test",
        cooldownOnly: true,
      });
      setLastWheelError(null);
      setSupabaseLastDbError(null);
    } catch (error) {
      setWheelFailure(error instanceof Error ? error.message : "Could not reset vip_test spin cooldown.", error);
    }
  };

  // ---------- User royalty ops ----------
  const [userSearch, setUserSearch] = useState("");
  const filteredProfiles = useMemo(
    () => profiles.filter((p) => p.username.toLowerCase().includes(userSearch.toLowerCase())),
    [profiles, userSearch],
  );
  const adjustUser = async (username: string, delta: number) => {
    setLastSocketEventSent(delta >= 0 ? "admin:giveRoyalties" : "admin:removeRoyalties");
    try {
      await postAdminApi(delta >= 0 ? "/api/royalties/give" : "/api/royalties/remove", {
        username,
        amount: Math.abs(delta),
      });
      setLastWheelError(null);
      setSupabaseLastDbError(null);
    } catch (error) {
      setWheelFailure(error instanceof Error ? error.message : "Admin Royalty update failed.", error);
    }
  };
  const giveTestMillion = async () => {
    setLastSocketEventSent("admin:giveTestUserRoyalties");
    try {
      await postAdminApi("/api/royalties/give", {
        username: "vip_test",
        nickname: "VIP Test",
        amount: 1_000_000,
      });
      setLastWheelError(null);
      setSupabaseLastDbError(null);
    } catch (error) {
      setWheelFailure(error instanceof Error ? error.message : "Could not give vip_test Royalties.", error);
    }
  };
  const resetAllUsers = async () => {
    if (!confirm("Reset every viewer balance to starter Royalties?")) return;
    setLastSocketEventSent("admin:resetAllRoyalties");
    try {
      await postAdminApi("/api/royalties/reset-all", { starter: settings.starterRoyalties });
      setLastWheelError(null);
      setSupabaseLastDbError(null);
    } catch (error) {
      setWheelFailure(error instanceof Error ? error.message : "Could not reset viewer Royalties.", error);
    }
  };

  // ---------- Settings updates ----------
  const updateSetting = async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((s) => ({ ...s, [key]: value }));
    await saveSettings({ [key]: value } as Partial<AppSettings>);
  };

  return (
    <div className="min-h-screen p-6 max-w-7xl mx-auto">
      <header className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[10px] uppercase tracking-[0.3em] text-gold">VIP Live Studio Control</div>
          <h1 className="gold-text font-display text-4xl">Admin</h1>
        </div>
        <a
          href="/overlay"
          target="_blank"
          rel="noreferrer"
          className="text-sm text-gold underline-offset-4 hover:underline"
        >
          Open /overlay in new tab →
        </a>
      </header>

      <div className="grid lg:grid-cols-3 gap-4 mb-6">
        <StatusCard
          label="TikFinity"
          status={tikfinity.status}
          detail={tikfinity.lastEvent ? `Last: ${tikfinity.lastEvent} · ${tikfinity.lastEventTime?.slice(11, 19)}` : tikfinity.lastError ?? "Not connected"}
          tone={tikfinity.status === "connected" ? "ok" : tikfinity.status === "connecting" ? "warn" : tikfinity.status === "error" ? "err" : "muted"}
        />
        <StatusCard
          label="Spotify"
          status={spotify.connected ? "connected" : spotify.hasCredentials ? "disconnected" : "no credentials"}
          detail={
            spotify.connected
              ? currentTrack
                ? `Playing: ${currentTrack.name}`
                : "Connected · no active device"
              : spotify.hasCredentials
                ? "Click Login to authorize"
                : "Mock mode active. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to enable real Spotify."
          }
          tone={spotify.connected ? "ok" : spotify.hasCredentials ? "warn" : "muted"}
          action={
            spotify.hasCredentials ? (
              <Button asChild size="sm" variant="secondary"><a href="/api/spotify/login">Login</a></Button>
            ) : null
          }
        />
        <StatusCard
          label="Overlay"
          status={overlayConnected ? "connected" : "disconnected"}
          detail={overlayConnected ? `${overlayClients} overlay client${overlayClients === 1 ? "" : "s"} live.` : "Open /overlay in another tab or in OBS."}
          tone={overlayConnected ? "ok" : "muted"}
        />
      </div>

      <Tabs defaultValue="connection" className="w-full">
        <TabsList className="bg-card/40 border border-gold/20">
          <TabsTrigger value="connection">Connection</TabsTrigger>
          <TabsTrigger value="spotify">Spotify DJ</TabsTrigger>
          <TabsTrigger value="wheel">Royalty Wheel</TabsTrigger>
          <TabsTrigger value="users">Royalties</TabsTrigger>
          <TabsTrigger value="simulator">Simulator</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="debug">Debug</TabsTrigger>
        </TabsList>

        <TabsContent value="connection">
          <Section title="TikFinity WebSocket">
            <div className="rounded-xl border border-gold/20 bg-noir/40 p-3 text-xs text-cream/80 mb-4">
              <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-2">What TikFinity needs</div>
              <ol className="list-decimal list-inside space-y-1">
                <li>Open the <strong>TikFinity Desktop</strong> app on the same computer running this dashboard.</li>
                <li>Sign in to TikFinity and connect it to your TikTok LIVE account so events start flowing.</li>
                <li>In TikFinity, open <strong>Settings → Custom Webhooks / WebSocket</strong> and make sure the local WebSocket server is <strong>enabled</strong> (it must say running on <code>ws://localhost:21213</code>).</li>
                <li>Keep TikFinity open while you stream. If it is closed or minimized to tray with the socket off, this dashboard will show <em>disconnected</em>.</li>
                <li>Click <strong>Connect</strong> below. You should see <em>connected</em> within a second and counters incrementing as comments, gifts, follows, shares, and likes arrive.</li>
              </ol>
              <p className="text-cream/60 mt-2">No TikFinity? You can still test everything from the <strong>Simulator</strong> tab — the app runs fully without it.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
              <div className="flex-1 w-full">
                <Label className="text-xs">WebSocket URL</Label>
                <Input value={tikUrl} onChange={(e) => setTikUrl(e.target.value)} />
              </div>
              <div className="flex gap-2">
                <Button onClick={connectTikFinity}>Connect</Button>
                <Button onClick={disconnectTikFinity} variant="secondary">Disconnect</Button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 text-xs">
              {Object.entries(tikfinity.counts).map(([k, v]) => (
                <div key={k} className="rounded-lg bg-noir/60 border border-gold/20 p-2 text-center">
                  <div className="text-cream/60 uppercase tracking-wider">{k}</div>
                  <div className="text-cream font-semibold">{fmt(v)}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <Button size="sm" variant="secondary" onClick={() => dispatch({ type: "comment", username: "test_user", comment: "!play Davido Feel" })}>
                Fake !play chat
              </Button>
              <Button size="sm" variant="secondary" onClick={() => dispatch({ type: "gift", username: "test_user", giftName: "Rose", diamondCount: 1, repeatCount: 1 })}>
                Fake Rose gift
              </Button>
            </div>
            {tikfinity.status === "error" && (
              <p className="mt-3 text-xs text-deep-red bg-deep-red/10 border border-deep-red/30 rounded-lg p-2">
                {tikfinity.lastError}
              </p>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="spotify">
          <Section title="Spotify DJ Control">
            {spotifyBanner?.kind === "ok" && (
              <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                ✓ Spotify connected successfully. You can now queue real songs from chat.
              </div>
            )}
            {spotifyBanner?.kind === "error" && (
              <div className="mb-4 rounded-xl border border-deep-red/50 bg-deep-red/10 p-3 text-xs">
                <div className="text-deep-red font-semibold uppercase tracking-wider mb-1">
                  Spotify login failed · {spotifyBanner.reason}
                </div>
                <div className="text-cream/80 break-words">{spotifyBanner.desc}</div>
                <div className="text-cream/60 mt-2">
                  Most common fixes: (1) add the exact redirect URI below to your Spotify app, (2) make sure the app is not in <em>Development Mode</em> restrictions for your account, (3) click <strong>Reset &amp; re-login</strong> to start fresh.
                </div>
              </div>
            )}

            {/* Token status */}
            <div className="mb-4 grid sm:grid-cols-3 gap-2 text-xs">
              <div className="rounded-lg bg-noir/60 border border-gold/20 p-3">
                <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80">Credentials</div>
                <div className="text-cream font-semibold mt-1">
                  {spotify.hasCredentials ? "Configured" : "Missing"}
                </div>
              </div>
              <div className="rounded-lg bg-noir/60 border border-gold/20 p-3">
                <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80">Token</div>
                <div className="text-cream font-semibold mt-1">
                  {!spotify.hasCredentials
                    ? "—"
                    : !spotifyDetail.expiresAt
                      ? "Not logged in"
                      : spotifyDetail.expiresAt > Date.now()
                        ? `Active · expires in ${Math.max(0, Math.round((spotifyDetail.expiresAt - Date.now()) / 60000))}m`
                        : spotifyDetail.hasRefreshToken
                          ? "Expired · auto-refresh ready"
                          : "Expired · re-login required"}
                </div>
              </div>
              <div className="rounded-lg bg-noir/60 border border-gold/20 p-3">
                <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80">Scopes</div>
                <div className="text-cream/80 mt-1 break-words text-[11px]">
                  {spotifyDetail.scope ?? "—"}
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <SettingNumber label="Song request cost" value={settings.songRequestCost} onChange={(v) => updateSetting("songRequestCost", v)} />
              <SettingNumber label="Skip cost" value={settings.skipCost} onChange={(v) => updateSetting("skipCost", v)} />
              <ToggleRow label="Song requests enabled" checked={settings.songRequestsEnabled} onChange={(v) => updateSetting("songRequestsEnabled", v)} />
            </div>

            {/* Redirect URI helper */}
            <div className="mt-4 rounded-xl border border-gold/20 bg-noir/40 p-3 text-xs">
              <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">Spotify redirect URI to register</div>
              <code className="text-cream break-all block select-all">
                {typeof window !== "undefined" ? `${window.location.origin}/api/spotify/callback` : "/api/spotify/callback"}
              </code>
              <p className="text-cream/60 mt-2">
                Add this exact URL in your Spotify Developer Dashboard → app → <strong>Redirect URIs</strong>, then click Login.
                If you set <code>SPOTIFY_REDIRECT_URI</code> as a server secret, it must match this URL.
              </p>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="sm"><a href="/api/spotify/login">Login with Spotify</a></Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  if (!confirm("Clear stored Spotify tokens and re-login?")) return;
                  try { await spotifyReset(); } catch { /* ignore */ }
                  await refreshSpotify();
                  setSpotifyBanner(null);
                  window.location.href = "/api/spotify/login";
                }}
              >
                Reset &amp; re-login
              </Button>
              <Button size="sm" variant="secondary" onClick={refreshSpotify}>Refresh status</Button>
              <Button size="sm" variant="secondary" onClick={async () => { try { const { spotifySkip } = await import("@/lib/spotify.functions"); await spotifySkip(); } catch {} }}>Skip current</Button>
              <Button size="sm" variant="secondary" onClick={async () => { const { clearSongRequestsFn } = await import("@/lib/db.functions"); await clearSongRequestsFn(); }}>
                Clear local history
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setCurrentTrack({
                id: "mock-" + Date.now(), uri: "mock:track", name: "Feel", artists: ["Davido"],
                albumArt: "https://i.scdn.co/image/ab67616d0000b273f6a48ad5b8c6e8e7d7d7d7d7", durationMs: 200000,
              } as any, { username: "vip_test", nickname: "VIP Test" })}>
                Inject mock now-playing
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setCurrentTrack(null)}>Clear now-playing</Button>
            </div>

            {currentTrack ? (
              <div className="mt-4 flex gap-3 items-center">
                {currentTrack.albumArt && <img src={currentTrack.albumArt} className="w-16 h-16 rounded-lg object-cover" alt="" />}
                <div>
                  <div className="text-cream font-medium">{currentTrack.name}</div>
                  <div className="text-cream/60 text-sm">{currentTrack.artists.join(", ")}</div>
                </div>
              </div>
            ) : (
              <p className="text-cream/60 text-sm mt-4">No active Spotify playback.</p>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="wheel">
          <Section title="Royalty Wheel Control">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <SettingNumber label="Default cost" value={settings.wheelDefaultCost} onChange={(v) => updateSetting("wheelDefaultCost", v)} />
              <SettingNumber label="Max spin" value={settings.wheelMaxSpin} onChange={(v) => updateSetting("wheelMaxSpin", v)} />
              <SettingNumber label="Cooldown (sec)" value={settings.wheelCooldownSeconds} onChange={(v) => updateSetting("wheelCooldownSeconds", v)} />
              <ToggleRow label="Boosted spins enabled" checked={settings.boostedSpinsEnabled} onChange={(v) => updateSetting("boostedSpinsEnabled", v)} />
            </div>

            <div className="mt-5">
              <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-2">Simulate Producer Spins</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[undefined, 10, 100, 1000, 1000000].map((amt) => (
                  <Button
                    key={String(amt)}
                    size="sm"
                    variant="secondary"
                    onClick={() => void simulateSpin(amt)}
                  >
                    Simulate !spin {amt ? amt.toLocaleString() : ""}
                  </Button>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-2">
                Force next winning segment (one-shot)
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => useEphemeral.getState().setForcedSegment(0)}
                >
                  Force BLANK
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => useEphemeral.getState().setForcedSegment(15)}
                >
                  Force MAX (×30)
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => useEphemeral.getState().setForcedSegment(null)}
                >
                  Clear forced
                </Button>
                <span className="text-cream/60 text-xs self-center">
                  Forced segment:{" "}
                  <span className="text-gold font-semibold">
                    {useEphemeral.getState().forcedSegmentIndex ?? "random"}
                  </span>
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="sm" onClick={testWheelAnimationOnly}>Test wheel animation only</Button>
              <Button size="sm" variant="secondary" onClick={giveTestMillion}>Give test user 1,000,000 Royalties</Button>
              <Button size="sm" variant="secondary" onClick={() => void resetTestCooldown()}>Reset spin cooldown</Button>
            </div>

            {lastWheelError && (
              <div className="mt-4 rounded-xl border border-deep-red/40 bg-deep-red/10 p-3 text-sm text-deep-red">
                {lastWheelError}
              </div>
            )}

            <div className="mt-5 text-xs text-cream/70">
              <div>Queue: <span className="text-gold font-semibold">{wheelQueue.length}</span></div>
              <div>Current spin: {wheelCurrent ? `@${wheelCurrent.username} · phase ${wheelCurrent.phase}` : "idle"}</div>
              <Button size="sm" variant="secondary" className="mt-2" onClick={() => useEphemeral.getState().clearWheel()}>
                Clear wheel queue
              </Button>
            </div>
          </Section>
        </TabsContent>


        <TabsContent value="users">
          <Section title="User Royalties">
            <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-end mb-3">
              <div className="flex-1 w-full">
                <Label className="text-xs">Search</Label>
                <Input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="username" />
              </div>
              <Button onClick={giveTestMillion}>Give vip_test 1,000,000</Button>
              <Button variant="secondary" onClick={resetAllUsers}>Reset all</Button>
            </div>
            <div className="rounded-xl border border-gold/20 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-noir/60 text-cream/60 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="text-left p-2">User</th>
                    <th className="text-right p-2">Royalties</th>
                    <th className="text-right p-2">Spins</th>
                    <th className="text-right p-2">Biggest win</th>
                    <th className="text-right p-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProfiles.length === 0 && (
                    <tr><td colSpan={5} className="text-cream/50 text-center p-4">No viewers yet. Simulate a comment to seed one.</td></tr>
                  )}
                  {filteredProfiles.slice(0, 20).map((p) => (
                    <tr key={p.username} className="border-t border-border/30">
                      <td className="p-2">
                        <div className="text-cream">@{p.username}</div>
                        <div className="text-cream/50 text-xs">{p.nickname ?? "—"}</div>
                      </td>
                      <td className="p-2 text-right gold-text font-semibold">{fmt(p.royaltyBalance)}</td>
                      <td className="p-2 text-right">{fmt(p.totalSpins)}</td>
                      <td className="p-2 text-right">{fmt(p.biggestWin)}</td>
                      <td className="p-2 text-right space-x-1">
                        <Button size="sm" variant="secondary" onClick={() => adjustUser(p.username, 100)}>+100</Button>
                        <Button size="sm" variant="secondary" onClick={() => adjustUser(p.username, -100)}>-100</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="simulator">
          <Section title="Simulator">
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Username"><Input value={simUser} onChange={(e) => setSimUser(e.target.value)} /></Field>
              <Field label="Nickname"><Input value={simNick} onChange={(e) => setSimNick(e.target.value)} /></Field>
              <Field label="Avatar URL"><Input value={simAvatar} onChange={(e) => setSimAvatar(e.target.value)} placeholder="optional" /></Field>
            </div>
            <div className="mt-4 grid gap-3">
              <Field label="Comment / command">
                <Input value={simComment} onChange={(e) => setSimComment(e.target.value)} placeholder="!play Davido Feel" />
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Gift name"><Input value={simGiftName} onChange={(e) => setSimGiftName(e.target.value)} /></Field>
                <Field label="Diamonds"><Input type="number" value={simDiamond} onChange={(e) => setSimDiamond(Number(e.target.value) || 0)} /></Field>
                <Field label="Repeat"><Input type="number" value={simRepeat} onChange={(e) => setSimRepeat(Number(e.target.value) || 1)} /></Field>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={simComm}>Send comment</Button>
              <Button variant="secondary" onClick={simGift}>Send gift</Button>
              <Button variant="secondary" onClick={simFollow}>Simulate follow</Button>
              <Button variant="secondary" onClick={simShare}>Simulate share</Button>
              <Button variant="secondary" onClick={simLike}>Simulate like</Button>
              <Button variant="secondary" onClick={() => simCommand("!skip")}>Simulate !skip</Button>
              <Button variant="secondary" onClick={() => void simulateSpin()}>Simulate !spin</Button>
              <Button variant="secondary" onClick={() => void simulateSpin(undefined, "I spin")}>Simulate I spin</Button>
              <Button variant="secondary" onClick={() => void simulateSpin(100, "I spin 100")}>Simulate I spin 100</Button>
              <Button variant="secondary" onClick={() => simCommand("!balance")}>Simulate !balance</Button>
              <Button variant="secondary" onClick={() => simCommand("!send @nova 50")}>Simulate transfer</Button>
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="activity">
          <Section title="Activity Feed">
            <div className="space-y-1 max-h-[500px] overflow-y-auto">
              {activity.length === 0 && <p className="text-cream/50 text-sm">No activity yet.</p>}
              {activity.map((a) => (
                <motion.div
                  key={a.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-start gap-3 py-1.5 border-b border-border/30"
                >
                  <Badge variant="secondary" className="text-[10px] uppercase tracking-wider">{a.kind}</Badge>
                  <div className="flex-1 text-cream text-sm">{a.message}</div>
                  <div className="text-cream/40 text-xs">{new Date(a.createdAt).toLocaleTimeString()}</div>
                </motion.div>
              ))}
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="debug">
          <Section title="Realtime Debug">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              <DebugRow label="Overlay connected" value={String(overlayConnected)} />
              <DebugRow label="Overlay clients" value={String(overlayClients)} />
              <DebugRow label="Realtime channel" value={realtimeStatus.connected ? "connected" : "connecting"} />
              <DebugRow label="Last admin event sent" value={lastSocketEventSent ?? realtimeStatus.lastSent ?? "none"} />
              <DebugRow label="Last server spin event" value={lastServerSpinEventReceived ?? realtimeStatus.lastReceived ?? "none"} />
              <DebugRow label="Current wheel visible" value={String(Boolean(wheelCurrent))} />
              <DebugRow label="Current spin username" value={wheelCurrent?.username ?? "none"} />
              <DebugRow label="Current spin amount" value={wheelCurrent ? fmt(wheelCurrent.amount) : "none"} />
              <DebugRow label="Spin queue length" value={String(wheelQueue.length)} />
              <DebugRow label="Last wheel error" value={lastWheelError ?? "none"} />
              <DebugRow label="Last wheel result" value={lastWheelResult ?? "none"} />
              <DebugRow label="Active song" value={currentTrack ? `${currentTrack.name} - ${currentTrack.artists.join(", ")}` : "none"} />
              <DebugRow label="TikFinity socket" value={tikfinity.status} />
            </div>
          </Section>
        </TabsContent>
      </Tabs>

      <p className="text-cream/40 text-[11px] mt-8 text-center max-w-2xl mx-auto">
        Royalties are virtual entertainment points only. No cash value. No withdrawal. No redemption. No real-world prize.
      </p>

      {/* Render the wheel modal here too, so a spin is visible even without /overlay open */}
      <RoyaltyWheel current={wheelCurrent} />
    </div>
  );
}

function DebugRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-gold/20 bg-noir/45 p-3">
      <div className="text-[10px] uppercase tracking-[0.22em] text-gold/75">{label}</div>
      <div className="mt-1 break-words text-cream">{value}</div>
    </div>
  );
}
function StatusCard({ label, status, detail, tone, action }: { label: string; status: string; detail: string; tone: "ok" | "warn" | "err" | "muted"; action?: React.ReactNode }) {
  const dot =
    tone === "ok" ? "bg-emerald-400"
    : tone === "warn" ? "bg-gold"
    : tone === "err" ? "bg-deep-red"
    : "bg-cream/30";
  return (
    <Card className="glass p-4 rounded-2xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${dot}`} />
          <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80">{label}</div>
        </div>
        {action}
      </div>
      <div className="text-cream mt-2 font-semibold capitalize">{status}</div>
      <div className="text-cream/60 text-xs mt-1 break-words">{detail}</div>
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="glass p-5 rounded-2xl mt-4">
      <h2 className="font-display text-xl gold-text mb-4">{title}</h2>
      {children}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-xs mb-1 block">{label}</Label>
      {children}
    </div>
  );
}

function SettingNumber({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <Field label={label}>
      <Input type="number" value={value} onChange={(e) => onChange(Number(e.target.value) || 0)} />
    </Field>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-gold/20 bg-noir/40 p-3">
      <Label className="text-sm">{label}</Label>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}


