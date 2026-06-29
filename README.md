# VIP Live Studio Control

A premium TikTok LIVE studio overlay. Two features, polished:

1. **Spotify DJ Song Request** — viewers comment `!play song name artist` and the track is added to your Spotify queue.
2. **Royalty Wheel** — viewers spin a cinematic wheel for virtual Royalties they earn from gifts, follows, and shares.

Built on TanStack Start + Tailwind v4 + shadcn/ui + Framer Motion, with a Lovable Cloud (Supabase) backend for persistence and Realtime fan-out between the admin tab and the overlay.

---

## What "TikFinity bridge" means here

TikTok LIVE events come from TikFinity Desktop's local WebSocket at `ws://localhost:21213/`. In this app, **the admin browser tab opens that WebSocket directly**. The admin tab:

- normalizes incoming events,
- runs the command parser, royalty engine, and wheel engine,
- writes to the database and broadcasts wheel/balance events via Supabase Realtime.

The `/overlay` tab subscribes to those broadcasts, so it can run on the same PC (OBS browser source) or a different machine (TikTok LIVE Studio on another laptop).

> **Important:** the admin tab must stay open whenever you're live. Closing it stops TikFinity ingestion and Spotify queue control.

---

## Run it

```bash
bun install
bun run dev
```

Then open:

- `/admin` — control dashboard
- `/overlay` — the browser source for OBS / TikTok LIVE Studio

The overlay is designed for a **1080 × 1920** vertical browser source.

### Add the overlay to OBS or TikTok LIVE Studio

1. Add a new **Browser Source**.
2. URL: `http://localhost:8080/overlay` (or your published URL).
3. Width **1080**, height **1920**.
4. Custom CSS (optional): leave blank.
5. Check **Shutdown source when not visible** off so the overlay keeps its state.

---

## TikFinity setup

1. Open **TikFinity Desktop**.
2. Enable the WebSocket integration (default port `21213`).
3. In `/admin → Connection`, click **Connect**.
4. The counters tick as events arrive.

If TikFinity is closed or the port is wrong, you'll see:

> TikFinity WebSocket disconnected. Open TikFinity Desktop and make sure WebSocket is enabled at ws://localhost:21213/.

The app keeps working in simulation mode regardless.

---

## Spotify setup

1. Create a Spotify app at https://developer.spotify.com/dashboard.
2. Add redirect URI: `http://localhost:8080/api/spotify/callback` (and your published URL's `/api/spotify/callback`).
3. Set the project secrets `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, and `SPOTIFY_REDIRECT_URI`.
4. In `/admin → Spotify DJ`, click **Login** and authorize the requested scopes:
   `user-read-playback-state`, `user-read-currently-playing`, `user-modify-playback-state`.
5. Spotify needs an **active playback device** (open the Spotify desktop or mobile app and start any track once) to accept queue / skip commands.

If credentials are missing or no device is active, the app runs in **mock mode**: requests appear on the overlay and feed without crashing.

---

## Viewer commands

```
!play song name artist
!song song name artist
!request song name artist
play song name artist
request song name artist
I play song name artist
!skip                (alias: skip)
!queue
!nowplaying
!spin
!spin <amount>       (10 ≤ amount ≤ 1,000,000, multiple of 10)
!balance             (alias: !royalties)
!send @user <amount> (alias: !transfer)
```

---

## How Royalties work

Royalties are **virtual entertainment points only. No cash value, no withdrawal, no redemption, no real-world prize.**

| Event | Reward |
| --- | --- |
| New viewer | 100 starter Royalties |
| Gift | `max(10, diamondCount × repeatCount)` |
| Follow | 20 |
| Share | 25 |
| Like | off by default (`LIKE_REWARD_ENABLED`) |

Spend:

| Action | Cost |
| --- | --- |
| Song request | 20 (default) |
| Skip | 50 (default) |
| Wheel spin | 10 default, or your boosted amount |
| Transfer | 5–500 per send, no self-transfer |

All costs and rewards are editable from `/admin`.

---

## How the Royalty Wheel works

- **Default spin** (`!spin`): cost 10, base result 0–30, multiplier ×1.
- **Boosted spin** (`!spin <amount>`): cost = amount; multiplier = amount / 10; reward = base × multiplier.
- 15-second per-viewer cooldown.
- Only one wheel animation plays at a time. Overflow goes into a queue.
- After landing, the result lingers ~4s, then fades. The Spotify DJ card stays visible behind the wheel.
- All numbers display with commas.

The UI uses policy-safe language only: **Royalty Wheel, Royalties, Producer Spin, VIP Reward, Spin Result**. No gambling/cashout language anywhere.

---

## Mock mode

You can fully test without TikFinity or Spotify:

- `/admin → Simulator` sends synthetic comments, gifts, follows, shares, likes.
- `/admin → Royalty Wheel → Simulate !spin / !spin 100 / …` triggers the wheel.
- `/admin → Royalties → Give vip_test 1,000,000` seeds a big balance.

---

## Limitations

- The admin tab holds the TikFinity WebSocket. Close it and ingestion stops.
- Spotify does not provide song video. The overlay shows album art with an animated equalizer and glowing visualizer instead.
- Database access policies are intentionally open (this app is meant to run on a private studio machine). If you want to publish it publicly, tighten the RLS policies in `viewer_profiles`, `song_requests`, `wheel_spins`, `activity_items`, and `app_settings` first.

---

## Music & policy notes

- Spotify playback control requires a Spotify account, OAuth setup, and an active playback device. Use music responsibly and comply with platform and music licensing rules.
- Royalties are **virtual entertainment points only**. They have no cash value, no withdrawal, no redemption, and no real-world prize. Do not present TikTok gifts as a way to win real-world money or prizes.