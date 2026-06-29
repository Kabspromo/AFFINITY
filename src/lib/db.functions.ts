import { createServerFn } from "@tanstack/react-start";

// All public-schema write paths go through server functions using the service-role admin client.
// The service role is never read in browser components and there is no anon fallback for writes.

async function adminError(route: string, table: string, error: unknown): Promise<never> {
  const { safeAdminMutationError } = await import("@/lib/royalty-admin");
  throw new Error(safeAdminMutationError(route, table, error));
}

export const insertActivityFn = createServerFn({ method: "POST" })
  .inputValidator((d: { kind: string; message: string; payload?: unknown }) => d)
  .handler(async ({ data }) => {
    try {
      console.info("[Supabase admin] route called", { route: "activity:new", table: "activity_items", serviceRoleKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) });
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.from("activity_items").insert({
        kind: data.kind,
        message: data.message,
        payload: (data.payload ?? null) as any,
      });
      if (error) throw error;
      return { ok: true };
    } catch (error) {
      return adminError("activity:new", "activity_items", error);
    }
  });

export const saveSettingsFn = createServerFn({ method: "POST" })
  .inputValidator((d: { patch: Record<string, any> }) => d)
  .handler(async ({ data }) => {
    try {
      console.info("[Supabase admin] route called", { route: "settings:save", table: "app_settings", serviceRoleKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) });
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin
        .from("app_settings")
        .update(data.patch as any)
        .eq("id", 1);
      if (error) throw error;
      return { ok: true };
    } catch (error) {
      return adminError("settings:save", "app_settings", error);
    }
  });

export const insertSongRequestFn = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      username: string;
      nickname?: string | null;
      profile_picture?: string | null;
      query: string;
      track?: any;
      status?: string;
      error?: string | null;
    }) => d,
  )
  .handler(async ({ data }) => {
    try {
      console.info("[Supabase admin] route called", { route: "song-request:insert", table: "song_requests", serviceRoleKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) });
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: row, error } = await supabaseAdmin
        .from("song_requests")
        .insert({
          username: data.username,
          nickname: data.nickname ?? null,
          profile_picture: data.profile_picture ?? null,
          query: data.query,
          track: (data.track ?? null) as any,
          status: (data.status ?? "pending") as any,
          error: data.error ?? null,
        })
        .select("*")
        .single();
      if (error) throw error;
      return row;
    } catch (error) {
      return adminError("song-request:insert", "song_requests", error);
    }
  });

export const clearSongRequestsFn = createServerFn({ method: "POST" }).handler(async () => {
  try {
    console.info("[Supabase admin] route called", { route: "song-request:clear", table: "song_requests", serviceRoleKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("song_requests")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");
    if (error) throw error;
    return { ok: true };
  } catch (error) {
    return adminError("song-request:clear", "song_requests", error);
  }
});

export const upsertProfileFn = createServerFn({ method: "POST" })
  .inputValidator((d: { row: Record<string, any> }) => d)
  .handler(async ({ data }) => {
    try {
      const { upsertProfileAdmin } = await import("@/lib/royalty-admin");
      return upsertProfileAdmin(data.row);
    } catch (error) {
      return adminError("profile:upsert", "viewer_profiles", error);
    }
  });

export const updateProfileFn = createServerFn({ method: "POST" })
  .inputValidator((d: { username: string; patch: Record<string, any> }) => d)
  .handler(async ({ data }) => {
    try {
      const { updateProfileAdmin } = await import("@/lib/royalty-admin");
      return updateProfileAdmin(data.username, data.patch);
    } catch (error) {
      return adminError("profile:update", "viewer_profiles", error);
    }
  });

export const insertProfileFn = createServerFn({ method: "POST" })
  .inputValidator((d: { row: Record<string, any> }) => d)
  .handler(async ({ data }) => {
    try {
      const { insertProfileAdmin } = await import("@/lib/royalty-admin");
      return insertProfileAdmin(data.row);
    } catch (error) {
      return adminError("profile:insert", "viewer_profiles", error);
    }
  });

export const resetAllProfilesFn = createServerFn({ method: "POST" })
  .inputValidator((d: { starter: number }) => d)
  .handler(async ({ data }) => {
    try {
      const { resetAllProfilesAdmin } = await import("@/lib/royalty-admin");
      await resetAllProfilesAdmin(data.starter);
      return { ok: true };
    } catch (error) {
      return adminError("profile:reset-all", "viewer_profiles", error);
    }
  });

export const insertWheelSpinFn = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      username: string;
      amount: number;
      multiplier: number;
      base: number;
      reward: number;
    }) => d,
  )
  .handler(async ({ data }) => {
    try {
      console.info("[Supabase admin] route called", { route: "spin-result:insert", table: "wheel_spins", serviceRoleKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) });
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.from("wheel_spins").insert(data);
      if (error) throw error;
      return { ok: true };
    } catch (error) {
      return adminError("spin-result:insert", "wheel_spins", error);
    }
  });