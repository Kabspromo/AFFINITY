import { createFileRoute } from "@tanstack/react-router";
import { errorJson, okJson, readJsonBody } from "@/lib/api-response";
import { recordSpinResultAdmin } from "@/lib/royalty-admin";

export const Route = createFileRoute("/api/royalties/spin-result")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        console.info("[API] POST /api/royalties/spin-result");
        try {
          const body = await readJsonBody(request);
          const data = await recordSpinResultAdmin({
            username: body.username,
            amount: Number(body.amount),
            multiplier: Number(body.multiplier),
            base: Number(body.base),
            reward: Number(body.reward),
          });
          return okJson({ data });
        } catch (error) {
          return errorJson("POST /api/royalties/spin-result", "viewer_profiles,wheel_spins", error);
        }
      },
    },
  },
});