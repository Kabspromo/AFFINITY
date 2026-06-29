import { createFileRoute } from "@tanstack/react-router";
import { errorJson, okJson, readJsonBody } from "@/lib/api-response";
import { transferRoyaltiesAdmin } from "@/lib/royalty-admin";

export const Route = createFileRoute("/api/royalties/transfer")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        console.info("[API] POST /api/royalties/transfer");
        try {
          const body = await readJsonBody(request);
          const data = await transferRoyaltiesAdmin(body.sender, body.recipient, body.amount, body.starter ?? 100);
          return okJson({ data });
        } catch (error) {
          return errorJson("POST /api/royalties/transfer", "viewer_profiles", error);
        }
      },
    },
  },
});