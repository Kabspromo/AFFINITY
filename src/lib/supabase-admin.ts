import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type SupabaseAdminStatus = {
  urlConfigured: boolean;
  anonKeyConfigured: boolean;
  serviceRoleKeyConfigured: boolean;
};

let cachedAdmin: ReturnType<typeof createAdminClient> | undefined;

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );

    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }

    // Supabase's new sb_secret_* keys are opaque API keys, not bearer JWTs.
    if (isNewSupabaseApiKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }

    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  console.info("[Supabase admin] create client", {
    urlConfigured: Boolean(url),
    serviceRoleKeyConfigured: Boolean(serviceRoleKey),
  });

  if (!url || !serviceRoleKey) {
    throw new Error("Supabase service-role key is missing. Add SUPABASE_SERVICE_ROLE_KEY to your environment variables and restart.");
  }

  return createClient<Database>(url, serviceRoleKey, {
    global: {
      fetch: createSupabaseFetch(serviceRoleKey),
    },
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function getSupabaseAdmin() {
  if (!cachedAdmin) cachedAdmin = createAdminClient();
  return cachedAdmin;
}

export function getSupabaseAdminStatus(): SupabaseAdminStatus {
  return {
    urlConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    anonKeyConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    serviceRoleKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
  };
}

export function getSafeSupabaseErrorMessage(error: unknown): string {
  const code = typeof error === "object" && error && "code" in error ? String((error as any).code) : "";
  const message = typeof error === "object" && error && "message" in error ? String((error as any).message) : String(error);
  const lower = message.toLowerCase();

  if (message.includes("SUPABASE_SERVICE_ROLE_KEY") || lower.includes("service-role key is missing")) {
    return "Supabase service-role key is missing. Add SUPABASE_SERVICE_ROLE_KEY to your environment variables and restart.";
  }
  if (code === "42P01" || lower.includes("does not exist") || lower.includes("relation")) {
    return "Royalty table is missing. Run the Supabase SQL setup.";
  }
  if (code === "42501" || lower.includes("permission denied") || lower.includes("row-level security") || lower.includes("rls")) {
    return "Write blocked by RLS. Make sure this action uses the server-side service-role client, not the browser anon client.";
  }
  if (lower.includes("invalid api key") || lower.includes("invalid jwt") || lower.includes("jwt") || lower.includes("unauthorized") || lower.includes("401")) {
    return "Supabase credentials are invalid. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.";
  }
  if (lower.includes("failed to fetch") || lower.includes("fetch failed") || lower.includes("enotfound") || lower.includes("network")) {
    return "Supabase credentials are invalid. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.";
  }
  return message || "Supabase admin write failed.";
}

export function logSupabaseAdminError(route: string, table: string, error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? (error as any).code : undefined;
  const message = typeof error === "object" && error && "message" in error ? (error as any).message : String(error);
  console.error("[Supabase admin] error", {
    route,
    table,
    serviceRoleKeyConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    code,
    message,
  });
}