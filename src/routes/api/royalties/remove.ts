import { createFileRoute } from "@tanstack/react-router";
import { errorJson, okJson, readJsonBody } from "@/lib/api-response";
import { removeRoyaltiesAdmin } from "@/lib/royalty-admin";

export const Route = createFileRoute("/api/royalties/remove")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        console.info("[API] POST /api/royalties/remove");
        try {
          const body = await readJsonBody(request);
          const data = await removeRoyaltiesAdmin(body.username, body.amount);
          return okJson({ data });
        } catch (error) {
          return errorJson("POST /api/royalties/remove", "viewer_profiles", error);
        }
      },
    },
  },
});