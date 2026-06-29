# VIP Live Studio Control

A premium TikTok LIVE overlay system with two features: **Spotify DJ Song Request** and **Royalty Wheel**. TikFinity provides TikTok LIVE events via WebSocket.

## Architecture (adapted to Lovable's runtime)

Lovable runs on Cloudflare Workers (edge), so the original "custom Node server + Socket.IO + server-side WS client to ws://localhost:21213" can't run as-is. The equivalent on this stack:

- **TikFinity WS client lives in the browser** (admin tab). The admin tab connects directly to `ws://localhost:21213/` from your machine, normalizes events, runs the command parser / royalty engine / wheel engine, and writes state to Lovable Cloud.
- **Overlay tab subscribes via Supabase Realtime**, so OBS / TikTok LIVE Studio can run on the same or a different machine.
- **Spotify OAuth + API calls** run in TanStack server functions / server routes so `SPOTIFY_CLIENT_SECRET` stays server-side.
- **Persistence** via Lovable Cloud: viewer profiles, royalty balances, song history, activity feed. Ephemeral state (current spin, in-flight queue, now-playing) stays in memory + Realtime broadcast.
- **Admin must stay open** for TikFinity ingestion and Spotify queue control (it holds the TikFinity socket and the Spotify user session).

## Routes

```text
src/routes/
  index.tsx                        -> redirect to /admin
  admin.tsx                        -> control dashboard (TikFinity client lives here)
  overlay.tsx                      -> OBS browser source, 1080x1920
  api/spotify/login.ts             -> server route: start OAuth (PKCE)
  api/spotify/callback.ts          -> server route: exchange code, persist tokens
  api/health.ts                    -> server route
```

Spotify search/queue/current/skip become `createServerFn` calls (typed RPC) instead of REST routes — same behavior, cleaner. If you need raw REST endpoints I can add them as server routes too; defaulting to server functions.

## Lovable Cloud schema

```text
viewer_profiles      username (pk), nickname, user_id, profile_picture,
                     royalty_balance, comments, gifts_received, follows,
                     shares, song_requests, skips_used, total_spins,
                     total_royalties_won, total_royalties_spent,
                     biggest_win, last_spin_time, last_seen
song_requests        id, username, query, track json, status, requested_at, error
wheel_spins          id, username, amount, multiplier, base, reward, created_at
activity_items       id, kind, message, payload json, created_at
app_settings         singleton row for runtime toggles/costs
spotify_tokens       singleton: access_token, refresh_token, expires_at (server only)
```

All tables get explicit GRANTs + RLS. `spotify_tokens` is service-role-only.

## Real-time channels (Supabase Realtime)

- `state:update`, `activity:new`, `spotify:nowPlaying`, `spotify:queueUpdate`,
  `spotify:requestAdded`, `wheel:queued`, `wheel:start`, `wheel:result`,
  `wheel:complete`, `royalties:update`, `tikfinity:status`, `spotify:status`

Admin broadcasts; overlay subscribes. Admin → admin sim events are local.

## Library modules

```text
src/lib/
  types.ts                  shared types (InternalEvent, Track, SongRequest, ViewerProfile, etc.)
  tikfinity-client.ts       browser WS client: connect, reconnect, parse, normalize
  tikfinity-normalizer.ts   defensive field extraction (username/avatar/comment/gift)
  command-parser.ts         !play / !skip / !spin / !balance / !send / etc.
  event-router.ts           InternalEvent -> royalty/wheel/spotify side effects
  royalty-engine.ts         balance math, gift/follow/share rewards, transfers
  wheel-engine.ts           cost validation, cooldown, queue, spin resolution
  number-format.ts          commas
  realtime.ts               supabase channel publish/subscribe helpers
  state-store.ts            in-memory ephemeral state (zustand)
  spotify-service.functions.ts   server fns: search, queueTrack, getCurrent, skip
  spotify-token-store.server.ts  service-role token read/write/refresh
```

## Admin dashboard (`/admin`)

Sections: Connection Status, Spotify DJ Control, Royalty Wheel Control, User Royalties, Simulator, Activity Feed. Buttons for connect/disconnect TikFinity, simulate chat/gift/follow/share/like/spin/transfer, manual Spotify search+add, skip, clear queue, set costs, add/remove/reset royalties, give test user 1,000,000.

## Overlay (`/overlay`)

1080×1920 OBS browser source. Luxury black/gold/deep-red/royal-blue glassmorphism. Framer Motion. Components:

- `NowPlayingCard` — album art + animated equalizer + track + artist + requester DJ avatar
- `QueuePreview` — next 3 songs
- `RoyaltyWheel` — modal, 4s spin, gold/black/cream/deep-red, gradient pointer, glow on land, large-win celebration, soft zero message, 4s lingering result then fade
- `ActivityFeed` — ticker
- `RoyaltyBalanceToast`
- `ConnectionStatusDot`
- Empty state: "Waiting for the next DJ" + "Comment !play song name to request"

DJ avatar: TikFinity profile pic if present, otherwise initials + DJ icon fallback.

## Spotify integration

- OAuth scopes: `user-read-playback-state user-read-currently-playing user-modify-playback-state`
- Tokens stored in `spotify_tokens` table, read/refreshed only by server fns using service role
- If credentials missing or no active device: mock mode — request still appears on overlay with "mock queued" badge, admin shows "Spotify mock mode active"
- Now-playing poll: admin polls server fn every ~5s, broadcasts via Realtime
- Album art only (no video). Animated equalizer overlay for "DJ" feel.

## Royalty Wheel rules (as specified)

- `!spin`: cost 10, base 0–30, ×1
- `!spin N`: N must be multiple of 10, 10 ≤ N ≤ 1,000,000; multiplier = N/10; reward = (0–30) × multiplier
- 15s per-viewer cooldown, single animation at a time, queue overflow
- All numbers formatted with commas
- Policy-safe wording: "Royalty Wheel / Royalties / Producer Spin / VIP Reward / Spin Result". No gambling words anywhere in UI.

## Royalties

- Starter 100. Gift = max(10, diamondCount × repeatCount). Follow 20. Share 25. Like rewards off by default, throttled.
- `!balance`, `!royalties`, `!send @user N`, `!transfer @user N` (5–500, no self-transfer)

## Env vars

`.env.example` covers all of the originals plus:
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (auto by Lovable Cloud)
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server)
- `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`
- All cost / reward knobs from your spec

Spotify secrets go through `add_secret`. Cost/reward defaults seeded into `app_settings`.

## Deliverables / acceptance

- `/admin` loads, can simulate every event without TikFinity or Spotify
- `/overlay` looks premium empty AND active
- TikFinity off → app does not crash, admin shows disconnect message
- Spotify off → mock mode, no crash
- `!play Davido Feel`, `!song …`, `I play …` all parse
- Skip, spin, spin N, balance, transfer all behave per spec
- Wheel never overlaps; queue works; cooldown enforced
- Numbers comma-formatted
- No gambling-style language in UI

## README

Covers install, run, opening `/admin` and `/overlay` (1080×1920 OBS source), enabling TikFinity WS, Spotify OAuth setup, mock mode, viewer commands, royalty/wheel rules, transfers, limitations (admin must stay open; edge runtime can't hold the TikFinity socket itself), music-responsibility note, virtual-Royalties policy note.

## Things intentionally NOT built (per your scope cap)

Teams, vault rooms, mansion rooms, battles, tournaments, VIP wall, full game-show logic.

## What I'll do first when you approve

1. Enable Lovable Cloud
2. Create schema + GRANTs + RLS + seed `app_settings`
3. Add Spotify secrets via `add_secret`
4. Scaffold lib modules + types + parser + engines (pure, unit-friendly)
5. Build `/admin` with simulator working end-to-end (no TikFinity, no Spotify needed)
6. Build `/overlay` + Realtime wiring
7. Add TikFinity browser client + connection UI
8. Add Spotify OAuth + server fns + now-playing poll + mock fallback
9. README + `.env.example`
