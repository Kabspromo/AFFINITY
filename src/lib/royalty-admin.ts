import { getSafeSupabaseErrorMessage, getSupabaseAdmin, logSupabaseAdminError } from "./supabase-admin";

export type AdminMutationResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

type ProfileRow = Record<string, any>;

function assertUsername(username: unknown): string {
  if (typeof username !== "string" || !username.trim()) throw new Error("Username is required.");
  return username.trim().replace(/^@/, "");
}

function assertAmount(amount: unknown, label = "Amount"): number {
  const value = typeof amount === "string" ? Number(amount.replace(/,/g, "")) : Number(amount);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label} must be a positive number.`);
  return Math.floor(value);
}

function logRoute(route: string, table: string) {
  console.info("[Supabase admin] route called", {
    route,
    table,
    serviceRoleKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
  });
}

async function insertActivity(kind: string, message: string, payload?: unknown) {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("activity_items").insert({
    kind,
    message,
    payload: (payload ?? null) as any,
  });
  if (error) logSupabaseAdminError("activity:new", "activity_items", error);
}

export async function getProfileAdmin(username: string) {
  const clean = assertUsername(username);
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("viewer_profiles")
    .select("*")
    .eq("username", clean)
    .maybeSingle();
  if (error) throw error;
  return data as ProfileRow | null;
}

export async function upsertProfileAdmin(row: ProfileRow) {
  const username = assertUsername(row.username);
  logRoute("profile:upsert", "viewer_profiles");
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("viewer_profiles")
    .upsert({ ...row, username }, { onConflict: "username" });
  if (error) throw error;
  return { ok: true };
}

export async function insertProfileAdmin(row: ProfileRow) {
  const username = assertUsername(row.username);
  logRoute("profile:insert", "viewer_profiles");
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("viewer_profiles")
    .insert({ ...row, username })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function updateProfileAdmin(username: string, patch: ProfileRow) {
  const clean = assertUsername(username);
  logRoute("profile:update", "viewer_profiles");
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("viewer_profiles")
    .update(patch as any)
    .eq("username", clean);
  if (error) throw error;
  return { ok: true };
}

export async function ensureProfileAdmin({
  username,
  nickname,
  profilePicture,
  starter = 100,
  minimumBalance,
  resetCooldown = false,
}: {
  username: string;
  nickname?: string | null;
  profilePicture?: string | null;
  starter?: number;
  minimumBalance?: number;
  resetCooldown?: boolean;
}) {
  const clean = assertUsername(username);
  logRoute("profile:ensure", "viewer_profiles");
  const existing = await getProfileAdmin(clean);
  const requiredBalance = Math.max(Number(starter) || 0, Number(minimumBalance ?? 0));
  if (!existing) {
    await upsertProfileAdmin({
      username: clean,
      nickname: nickname ?? null,
      profile_picture: profilePicture ?? null,
      royalty_balance: requiredBalance,
      last_spin_time: resetCooldown ? null : undefined,
      last_seen: new Date().toISOString(),
    });
    return (await getProfileAdmin(clean))!;
  }

  await updateProfileAdmin(clean, {
    nickname: nickname ?? existing.nickname ?? null,
    profile_picture: profilePicture ?? existing.profile_picture ?? null,
    royalty_balance: Math.max(Number(existing.royalty_balance ?? 0), requiredBalance),
    ...(resetCooldown ? { last_spin_time: null } : {}),
    last_seen: new Date().toISOString(),
  });
  return (await getProfileAdmin(clean))!;
}

export async function giveRoyaltiesAdmin(username: string, amount: unknown, nickname?: string | null) {
  const clean = assertUsername(username);
  const value = assertAmount(amount);
  logRoute("POST /api/royalties/give", "viewer_profiles");
  const existing = await getProfileAdmin(clean);
  const nextBalance = Number(existing?.royalty_balance ?? 0) + value;
  await upsertProfileAdmin({
    username: clean,
    nickname: nickname ?? existing?.nickname ?? null,
    royalty_balance: nextBalance,
    total_royalties_won: Number(existing?.total_royalties_won ?? 0) + value,
    last_seen: new Date().toISOString(),
  });
  await insertActivity("royalty", `Admin gave ${clean} ${value.toLocaleString("en-US")} Royalties.`, { username: clean, amount: value });
  return { username: clean, balance: nextBalance };
}

export async function removeRoyaltiesAdmin(username: string, amount: unknown) {
  const clean = assertUsername(username);
  const value = assertAmount(amount);
  logRoute("POST /api/royalties/remove", "viewer_profiles");
  const existing = await getProfileAdmin(clean);
  const current = Number(existing?.royalty_balance ?? 0);
  const nextBalance = Math.max(0, current - value);
  await upsertProfileAdmin({
    username: clean,
    nickname: existing?.nickname ?? null,
    royalty_balance: nextBalance,
    last_seen: new Date().toISOString(),
  });
  await insertActivity("royalty", `Admin removed ${value.toLocaleString("en-US")} Royalties from ${clean}.`, { username: clean, amount: value });
  return { username: clean, balance: nextBalance };
}

export async function resetUserAdmin(username: string, starter = 100) {
  const clean = assertUsername(username);
  const balance = Math.max(0, Math.floor(Number(starter) || 0));
  logRoute("POST /api/royalties/reset-user", "viewer_profiles");
  await upsertProfileAdmin({
    username: clean,
    royalty_balance: balance,
    total_spins: 0,
    total_royalties_won: 0,
    total_royalties_spent: 0,
    biggest_win: 0,
    last_spin_time: null,
    last_seen: new Date().toISOString(),
  });
  await insertActivity("royalty", `Admin reset ${clean} to ${balance.toLocaleString("en-US")} Royalties.`, { username: clean, starter: balance });
  return { username: clean, balance };
}

export async function resetAllProfilesAdmin(starter = 100) {
  const balance = Math.max(0, Math.floor(Number(starter) || 0));
  logRoute("POST /api/royalties/reset-all", "viewer_profiles");
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("viewer_profiles")
    .update({
      royalty_balance: balance,
      total_spins: 0,
      total_royalties_won: 0,
      total_royalties_spent: 0,
      biggest_win: 0,
      last_spin_time: null,
      last_seen: new Date().toISOString(),
    })
    .neq("username", "");
  if (error) throw error;
  await insertActivity("royalty", `Admin reset all viewers to ${balance.toLocaleString("en-US")} Royalties.`, { starter: balance });
  return { starter: balance };
}

export async function transferRoyaltiesAdmin(sender: string, recipient: string, amount: unknown, starter = 100) {
  const from = assertUsername(sender);
  const to = assertUsername(recipient);
  const value = assertAmount(amount);
  if (from.toLowerCase() === to.toLowerCase()) throw new Error("You cannot send Royalties to yourself.");
  logRoute("POST /api/royalties/transfer", "viewer_profiles");
  const senderProfile = await getProfileAdmin(from);
  if (!senderProfile || Number(senderProfile.royalty_balance ?? 0) < value) {
    throw new Error(`${from} needs more Royalties to send.`);
  }
  const recipientProfile = (await getProfileAdmin(to)) ?? (await ensureProfileAdmin({ username: to, starter }));
  await updateProfileAdmin(from, {
    royalty_balance: Number(senderProfile.royalty_balance ?? 0) - value,
    total_royalties_spent: Number(senderProfile.total_royalties_spent ?? 0) + value,
    last_seen: new Date().toISOString(),
  });
  await updateProfileAdmin(to, {
    royalty_balance: Number(recipientProfile.royalty_balance ?? 0) + value,
    total_royalties_won: Number(recipientProfile.total_royalties_won ?? 0) + value,
    last_seen: new Date().toISOString(),
  });
  await insertActivity("transfer", `${from} sent ${value.toLocaleString("en-US")} Royalties to ${to}.`, { sender: from, recipient: to, amount: value });
  return { sender: from, recipient: to, amount: value };
}

export async function recordSpinResultAdmin({
  username,
  amount,
  multiplier,
  base,
  reward,
}: {
  username: string;
  amount: number;
  multiplier: number;
  base: number;
  reward: number;
}) {
  const clean = assertUsername(username);
  logRoute("POST /api/royalties/spin-result", "viewer_profiles,wheel_spins");
  const profile = await getProfileAdmin(clean);
  if (!profile) throw new Error("Profile missing");
  const supabase = getSupabaseAdmin();
  await updateProfileAdmin(clean, {
    royalty_balance: Number(profile.royalty_balance ?? 0) - amount + reward,
    total_spins: Number(profile.total_spins ?? 0) + 1,
    total_royalties_won: Number(profile.total_royalties_won ?? 0) + reward,
    total_royalties_spent: Number(profile.total_royalties_spent ?? 0) + amount,
    biggest_win: Math.max(Number(profile.biggest_win ?? 0), reward),
    last_spin_time: Date.now(),
    last_seen: new Date().toISOString(),
  });
  const { error } = await supabase.from("wheel_spins").insert({ username: clean, amount, multiplier, base, reward });
  if (error) throw error;
  return { username: clean, balance: Number(profile.royalty_balance ?? 0) - amount + reward };
}

export async function resetSpinCooldownAdmin(username: string) {
  const clean = assertUsername(username);
  logRoute("admin:resetSpinCooldown", "viewer_profiles");
  await updateProfileAdmin(clean, { last_spin_time: null, last_seen: new Date().toISOString() });
  await insertActivity("system", `Admin reset ${clean} spin cooldown.`, { username: clean });
  return { username: clean };
}

export function safeAdminMutationError(route: string, table: string, error: unknown) {
  logSupabaseAdminError(route, table, error);
  return getSafeSupabaseErrorMessage(error);
}