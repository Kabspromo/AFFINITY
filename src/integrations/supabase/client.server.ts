// Server-side Supabase admin client. Do not import this from React components.
// Kept as a compatibility wrapper for existing server functions/routes.
import { getSupabaseAdmin } from "@/lib/supabase-admin";

let _supabaseAdmin: ReturnType<typeof getSupabaseAdmin> | undefined;

export const supabaseAdmin = new Proxy({} as ReturnType<typeof getSupabaseAdmin>, {
  get(_, prop, receiver) {
    if (!_supabaseAdmin) _supabaseAdmin = getSupabaseAdmin();
    return Reflect.get(_supabaseAdmin, prop, receiver);
  },
});