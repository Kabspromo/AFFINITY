import { createFileRoute } from "@tanstack/react-router";

function back(origin: string, params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  return Response.redirect(`${origin}/admin?${qs}`, 302);
}

export const Route = createFileRoute("/api/spotify/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const origin = url.origin;
        const code = url.searchParams.get("code");
        const error = url.searchParams.get("error");
        const errorDesc = url.searchParams.get("error_description");
        if (error) {
          return back(origin, { spotify: "error", reason: error, desc: errorDesc ?? "" });
        }
        if (!code) {
          return back(origin, { spotify: "error", reason: "missing_code", desc: "No authorization code returned." });
        }
        const clientId = process.env.SPOTIFY_CLIENT_ID;
        const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
        const redirectUri =
          process.env.SPOTIFY_REDIRECT_URI || `${origin}/api/spotify/callback`;
        if (!clientId || !clientSecret) {
          return back(origin, {
            spotify: "error",
            reason: "missing_credentials",
            desc: "SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET is not configured on the server.",
          });
        }
        const body = new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
        });
        const resp = await fetch("https://accounts.spotify.com/api/token", {
          method: "POST",
          headers: {
            Authorization: "Basic " + btoa(`${clientId}:${clientSecret}`),
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body,
        });
        if (!resp.ok) {
          const txt = await resp.text();
          let desc = txt;
          try {
            const j = JSON.parse(txt);
            desc = j.error_description || j.error || txt;
          } catch {
            // keep raw text
          }
          return back(origin, {
            spotify: "error",
            reason: `token_exchange_${resp.status}`,
            desc: desc.slice(0, 400),
            redirect_uri: redirectUri,
          });
        }
        const json = (await resp.json()) as {
          access_token: string;
          refresh_token: string;
          expires_in: number;
          scope: string;
          token_type: string;
        };
        const expiresAt = Date.now() + json.expires_in * 1000;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error: upsertErr } = await supabaseAdmin
          .from("spotify_tokens")
          .upsert(
            {
              id: 1,
              access_token: json.access_token,
              refresh_token: json.refresh_token,
              expires_at: expiresAt,
              scope: json.scope,
              token_type: json.token_type,
            },
            { onConflict: "id" },
          );
        if (upsertErr) {
          return back(origin, {
            spotify: "error",
            reason: "persist_failed",
            desc: upsertErr.message,
          });
        }
        return back(origin, { spotify: "connected" });
      },
    },
  },
});
