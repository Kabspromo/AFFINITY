import { supabase } from "@/integrations/supabase/client";
import { insertSongRequestFn, clearSongRequestsFn } from "./db.functions";
import type { Track } from "./types";

export type SongRow = {
  id: string;
  username: string;
  nickname: string | null;
  profile_picture: string | null;
  query: string;
  track: Track | null;
  status: "pending" | "queued" | "playing" | "skipped" | "failed";
  requested_at: string;
  error: string | null;
};

export async function insertSongRequest(input: {
  username: string;
  nickname?: string;
  profilePicture?: string;
  query: string;
  track?: Track;
  status?: SongRow["status"];
  error?: string;
}): Promise<SongRow> {
  const row = await insertSongRequestFn({
    data: {
      username: input.username,
      nickname: input.nickname ?? null,
      profile_picture: input.profilePicture ?? null,
      query: input.query,
      track: input.track ?? null,
      status: input.status ?? "pending",
      error: input.error ?? null,
    },
  });
  return row as unknown as SongRow;
}

export async function listRecentSongs(limit = 25): Promise<SongRow[]> {
  const { data } = await supabase
    .from("song_requests")
    .select("*")
    .order("requested_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as unknown as SongRow[];
}

export async function clearSongHistory() {
  await clearSongRequestsFn();
}
