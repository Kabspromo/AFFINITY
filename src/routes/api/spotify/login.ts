import { createFileRoute } from "@tanstack/react-router";

const SCOPES = "user-read-playback-state user-read-currently-playing user-modify-playback-state";

export const Route = createFileRoute("/api/spotify/login")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const clientId = process.env.SPOTIFY_CLIENT_ID;
        const redirectUri =
          process.env.SPOTIFY_REDIRECT_URI ||
          `${new URL(request.url).origin}/api/spotify/callback`;
        if (!clientId) {
          const qs = new URLSearchParams({
            spotify: "error",
            reason: "missing_credentials",
            desc: "SPOTIFY_CLIENT_ID is not configured on the server. Add Spotify credentials in your project settings.",
          });
          return Response.redirect(`${new URL(request.url).origin}/admin?${qs.toString()}`, 302);
        }
        const params = new URLSearchParams({
          response_type: "code",
          client_id: clientId,
          redirect_uri: redirectUri,
          scope: SCOPES,
        });
        return Response.redirect(`https://accounts.spotify.com/authorize?${params.toString()}`, 302);
      },
    },
  },
});
