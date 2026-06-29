import { createFileRoute } from "@tanstack/react-router";
import { errorJson, okJson, readJsonBody } from "@/lib/api-response";
import { resetSpinCooldownAdmin, resetUserAdmin } from "@/lib/royalty-admin";

export const Route = createFileRoute("/api/royalties/reset-user")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        console.info("[API] POST /api/royalties/reset-user");
        try {
          const body = await readJsonBody(request);
          const data = body.cooldownOnly
            ? await resetSpinCooldownAdmin(body.username)
            : await resetUserAdmin(body.username, body.starter ?? 100);
          return okJson({ data });
        } catch (error) {
          return errorJson("POST /api/royalties/reset-user", "viewer_profiles", error);
        }
      },
    },
  },
});