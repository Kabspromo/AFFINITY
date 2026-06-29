import { supabase } from "@/integrations/supabase/client";
import { saveSettingsFn } from "./db.functions";
import { DEFAULT_SETTINGS, type AppSettings } from "./types";

function rowToSettings(row: any): AppSettings {
  return {
    songRequestsEnabled: row.song_requests_enabled ?? true,
    songRequestCost: row.song_request_cost ?? 20,
    skipCost: row.skip_cost ?? 50,
    starterRoyalties: row.starter_royalties ?? 100,
    followReward: row.follow_reward ?? 20,
    shareReward: row.share_reward ?? 25,
    likeRewardEnabled: row.like_reward_enabled ?? false,
    likeReward: row.like_reward ?? 1,
    wheelDefaultCost: row.wheel_default_cost ?? 10,
    wheelMaxSpin: Number(row.wheel_max_spin ?? 1_000_000),
    wheelCooldownSeconds: row.wheel_cooldown_seconds ?? 15,
    boostedSpinsEnabled: row.boosted_spins_enabled ?? true,
  };
}

export async function loadSettings(): Promise<AppSettings> {
  const { data } = await supabase.from("app_settings").select("*").eq("id", 1).maybeSingle();
  return data ? rowToSettings(data) : DEFAULT_SETTINGS;
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<void> {
  const dbPatch: Record<string, any> = {};
  if (patch.songRequestsEnabled !== undefined) dbPatch.song_requests_enabled = patch.songRequestsEnabled;
  if (patch.songRequestCost !== undefined) dbPatch.song_request_cost = patch.songRequestCost;
  if (patch.skipCost !== undefined) dbPatch.skip_cost = patch.skipCost;
  if (patch.starterRoyalties !== undefined) dbPatch.starter_royalties = patch.starterRoyalties;
  if (patch.followReward !== undefined) dbPatch.follow_reward = patch.followReward;
  if (patch.shareReward !== undefined) dbPatch.share_reward = patch.shareReward;
  if (patch.likeRewardEnabled !== undefined) dbPatch.like_reward_enabled = patch.likeRewardEnabled;
  if (patch.likeReward !== undefined) dbPatch.like_reward = patch.likeReward;
  if (patch.wheelDefaultCost !== undefined) dbPatch.wheel_default_cost = patch.wheelDefaultCost;
  if (patch.wheelMaxSpin !== undefined) dbPatch.wheel_max_spin = patch.wheelMaxSpin;
  if (patch.wheelCooldownSeconds !== undefined) dbPatch.wheel_cooldown_seconds = patch.wheelCooldownSeconds;
  if (patch.boostedSpinsEnabled !== undefined) dbPatch.boosted_spins_enabled = patch.boostedSpinsEnabled;
  await saveSettingsFn({ data: { patch: dbPatch } });
}
