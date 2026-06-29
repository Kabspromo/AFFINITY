// Spotify server-side service - createServerFn wrappers.
// Token storage uses the service-role server-only helper, loaded lazily inside handlers.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Track } from "./types";

const SPOTIFY_API = "https://api.spotify.com/v1";

async function getValidAccessToken(): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("spotify_tokens")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (!data?.access_token) return null;
  const now = Date.now();
  if (data.expires_at && Number(data.expires_at) - 30_000 > now) {
    return data.access_token;
  }
  // refresh
  if (!data.refresh_token) return data.access_token ?? null;
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return data.access_token ?? null;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: data.refresh_token,
  });
  const resp = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(`${clientId}:${clientSecret}`),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!resp.ok) return data.access_token ?? null;
  const json = (await resp.json()) as {
    access_token: string;
    expires_in: number;
    refresh_token?: string;
  };
  const expiresAt = Date.now() + json.expires_in * 1000;
  await supabaseAdmin
    .from("spotify_tokens")
    .update({
      access_token: json.access_token,
      expires_at: expiresAt,
      refresh_token: json.refresh_token ?? data.refresh_token,
    })
    .eq("id", 1);
  return json.access_token;
}

function trackFromApi(t: any): Track {
  return {
    id: t.id,
    uri: t.uri,
    name: t.name,
    artists: (t.artists ?? []).map((a: any) => a.name),
    albumName: t.album?.name,
    albumArt: t.album?.images?.[0]?.url,
    durationMs: t.duration_ms,
  };
}

export const spotifyStatus = createServerFn({ method: "GET" }).handler(async () => {
  const hasCreds = !!(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
  if (!hasCreds) {
    return {
      connected: false,
      hasCredentials: false,
      mockMode: true,
      expiresAt: null as number | null,
      scope: null as string | null,
      hasRefreshToken: false,
    };
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("spotify_tokens")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  const token = await getValidAccessToken();
  return {
    connected: !!token,
    hasCredentials: true,
    mockMode: !token,
    expiresAt: (data?.expires_at as number | null) ?? null,
    scope: (data?.scope as string | null) ?? null,
    hasRefreshToken: !!data?.refresh_token,
  };
});

export const spotifyReset = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("spotify_tokens").delete().eq("id", 1);
  return { ok: true };
});

export const spotifySearch = createServerFn({ method: "POST" })
  .inputValidator((d: { query: string }) => z.object({ query: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const token = await getValidAccessToken();
    if (!token) return { tracks: [] as Track[], mock: true };
    const url = `${SPOTIFY_API}/search?type=track&limit=5&q=${encodeURIComponent(data.query)}`;
    const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!resp.ok) return { tracks: [] as Track[], mock: true };
    const json = await resp.json();
    return {
      tracks: (json.tracks?.items ?? []).map(trackFromApi) as Track[],
      mock: false,
    };
  });

export const spotifyQueueTrack = createServerFn({ method: "POST" })
  .inputValidator((d: { uri: string }) => z.object({ uri: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const token = await getValidAccessToken();
    if (!token) return { ok: false, mock: true, error: "Spotify not connected" };
    const resp = await fetch(
      `${SPOTIFY_API}/me/player/queue?uri=${encodeURIComponent(data.uri)}`,
      { method: "POST", headers: { Authorization: `Bearer ${token}` } },
    );
    if (!resp.ok) {
      const txt = await resp.text();
      return { ok: false, mock: false, error: txt || `HTTP ${resp.status}` };
    }
    return { ok: true, mock: false };
  });

export const spotifyCurrent = createServerFn({ method: "GET" }).handler(async () => {
  const token = await getValidAccessToken();
  if (!token) return { track: null, isPlaying: false, mock: true };
  const resp = await fetch(`${SPOTIFY_API}/me/player/currently-playing`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (resp.status === 204) return { track: null, isPlaying: false, mock: false };
  if (!resp.ok) return { track: null, isPlaying: false, mock: false };
  const json = await resp.json();
  if (!json?.item) return { track: null, isPlaying: false, mock: false };
  const t = trackFromApi(json.item);
  t.isPlaying = !!json.is_playing;
  t.progressMs = json.progress_ms;
  return { track: t, isPlaying: t.isPlaying, mock: false };
});

export const spotifySkip = createServerFn({ method: "POST" }).handler(async () => {
  const token = await getValidAccessToken();
  if (!token) return { ok: false, mock: true };
  const resp = await fetch(`${SPOTIFY_API}/me/player/next`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return { ok: resp.ok, mock: false };
});