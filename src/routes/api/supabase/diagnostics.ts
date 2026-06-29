import { createFileRoute } from "@tanstack/react-router";
import { getSafeSupabaseErrorMessage, getSupabaseAdmin, getSupabaseAdminStatus, logSupabaseAdminError } from "@/lib/supabase-admin";

export const Route = createFileRoute("/api/supabase/diagnostics")({
  server: {
    handlers: {
      GET: async () => {
        console.info("[API] GET /api/supabase/diagnostics");
        const status = getSupabaseAdminStatus();
        let databaseConnection = false;
        let canReadRoyaltyUsers = false;
        let canWriteTestUser = false;
        let lastSafeError: string | null = null;

        if (status.urlConfigured && status.serviceRoleKeyConfigured) {
          try {
            const supabase = getSupabaseAdmin();
            const read = await supabase.from("viewer_profiles").select("username").limit(1);
            if (read.error) throw read.error;
            databaseConnection = true;
            canReadRoyaltyUsers = true;
          } catch (error) {
            logSupabaseAdminError("GET /api/supabase/diagnostics", "viewer_profiles", error);
            lastSafeError = getSafeSupabaseErrorMessage(error);
          }

          try {
            const supabase = getSupabaseAdmin();
            const write = await supabase.from("viewer_profiles").upsert(
              {
                username: "__diagnostics__",
                nickname: "Supabase Diagnostics",
                royalty_balance: 0,
                last_spin_time: null,
                last_seen: new Date().toISOString(),
              },
              { onConflict: "username" },
            );
            if (write.error) throw write.error;
            canWriteTestUser = true;
          } catch (error) {
            logSupabaseAdminError("GET /api/supabase/diagnostics", "viewer_profiles", error);
            lastSafeError = getSafeSupabaseErrorMessage(error);
          }
        } else if (!status.serviceRoleKeyConfigured) {
          lastSafeError = "Supabase service-role key is missing. Add SUPABASE_SERVICE_ROLE_KEY to your environment variables and restart.";
        } else if (!status.urlConfigured) {
          lastSafeError = "Supabase credentials are invalid. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.";
        }

        return Response.json({
          ok: true,
          supabaseUrlConfigured: status.urlConfigured,
          anonKeyConfigured: status.anonKeyConfigured,
          serviceRoleKeyConfigured: status.serviceRoleKeyConfigured,
          databaseConnection,
          canReadRoyaltyUsers,
          canWriteTestUser,
          lastSafeError,
        });
      },
    },
  },
});