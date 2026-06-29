import { createFileRoute } from "@tanstack/react-router";
import { errorJson, okJson, readJsonBody } from "@/lib/api-response";
import { giveRoyaltiesAdmin } from "@/lib/royalty-admin";

export const Route = createFileRoute("/api/royalties/give")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        console.info("[API] POST /api/royalties/give");
        try {
          const body = await readJsonBody(request);
          const data = await giveRoyaltiesAdmin(body.username, body.amount, body.nickname);
          return okJson({ data });
        } catch (error) {
          return errorJson("POST /api/royalties/give", "viewer_profiles", error);
        }
      },
    },
  },
});