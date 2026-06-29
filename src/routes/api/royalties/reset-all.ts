import { createFileRoute } from "@tanstack/react-router";
import { errorJson, okJson, readJsonBody } from "@/lib/api-response";
import { resetAllProfilesAdmin } from "@/lib/royalty-admin";

export const Route = createFileRoute("/api/royalties/reset-all")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        console.info("[API] POST /api/royalties/reset-all");
        try {
          const body = await readJsonBody(request);
          const data = await resetAllProfilesAdmin(body.starter ?? 100);
          return okJson({ data });
        } catch (error) {
          return errorJson("POST /api/royalties/reset-all", "viewer_profiles", error);
        }
      },
    },
  },
});