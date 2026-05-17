# ListenBrainz Widget — Architecture

## Overview

A self-hosted Node.js service that generates a dynamic SVG card showing what a
ListenBrainz user is **currently playing** (or their most recent listen).
The SVG is served as an image and can be embedded anywhere an `<img>` tag or
Markdown image reference is accepted (GitHub README, personal site, etc.).

```
Browser / GitHub README
        │
       │  GET /widget/:username/:token
        ▼
┌──────────────────────┐
│   Express Server     │  src/index.js
│   (lb-widget)        │
└──────┬───────────────┘
       │  0a. verify signed URL (optional)
       │  0b. verify token + rate-limit
       ▼
┌──────────────────────┐
│ Signature + Limits   │  src/signedUrl.js
│ src/rateLimit.js     │
└──────┬───────────────┘
       │
       ▼
┌──────────────────────┐
│ Auth Module          │  src/auth.js
│ token hash verify    │  data/tokens.json
└──────┬───────────────┘
       │
       ▼
┌──────────────────────┐
│ ListenBrainz Client  │  src/listenbrainz.js
│ + upstream probe     │
└──────┬───────────────┘
       │
       ▼
┌──────────────────────┐
│ /health/upstream     │  diagnostics endpoint
└──────────────────────┘
       │  1. fetch playing-now
       │  2. fallback → recent listens
       ▼
┌──────────────────────┐        ┌─────────────────────────────┐
│  ListenBrainz Client │──────▶│  api.listenbrainz.org        │
│  src/listenbrainz.js │        │  /1/user/:user/playing-now   │
└──────┬───────────────┘        │  /1/user/:user/listens       │
       │                        └─────────────────────────────┘
       │  3. resolve cover art
       ▼
┌──────────────────────┐        ┌─────────────────────────────┐
│  Cover Art Fetcher   │──────▶│  coverartarchive.org         │
│  src/coverArt.js     │        │  /release/:mbid/front-250    │
└──────┬───────────────┘        └─────────────────────────────┘
       │  4. fallback chain + cached generated tile
       │  5. render SVG
       ▼
┌──────────────────────┐
│  SVG Card Generator  │  src/svgCard.js
│  Returns image/svg+xml│
└──────────────────────┘
```

## Data Source Decision: API vs RSS vs Scraping

| Method   | Pros                                      | Cons                            |
|----------|-------------------------------------------|---------------------------------|
| **REST API** ✅ | Official, structured JSON, stable, no auth for public data, `playing-now` endpoint | Rate limits (generous) |
| RSS Feed | Simple XML                                | Only recent listens, no playing-now, less metadata |
| Scraping | No API dependency                         | Fragile, ToS risk, no structured data |

**Decision: ListenBrainz REST API** — `api.listenbrainz.org`

## Key Service Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /widget/:username/:token` | Render SVG widget |
| `GET /api/:username/now-playing/:token` | JSON endpoint for current track |

## Upstream API Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /1/user/:user/playing-now` | Currently scrobbling track (real-time) |
| `GET /1/user/:user/listens?count=1` | Most recent listen (fallback) |

## Token Security Model

- Tokens are generated internally via CLI scripts (`scripts/generate-token.js`).
- Only SHA-256 token hashes are stored in `data/tokens.json`.
- Token generation/revocation requires `TOKEN_ADMIN_SECRET` in environment.
- Widget/API requests are authorized per user, per token.
- Token rotation is supported (`scripts/rotate-token.js`).
- Per token/IP rate limiting is applied (unless token is marked unlimited).

## Signed URL Mode (Optional)

- Enable with `SIGNED_URL_REQUIRED=true`.
- URLs must include `exp` and `sig` query params.
- Signature is HMAC-SHA256 over route, user, token, and expiry using `SIGNED_URL_SECRET`.
- `SIGNED_URL_MAX_TTL_SEC` limits maximum allowed expiry window.

## Cover Art

- Source: **MusicBrainz Cover Art Archive** (`coverartarchive.org`)
- Fallback order:
       1. Metadata thumbnail URL from listen payload
       2. `https://coverartarchive.org/release/{caa_release_mbid}/front-250`
       3. `https://coverartarchive.org/release/{release_mbid}/front-250`
       4. `https://coverartarchive.org/release-group/{release_group_mbid}/front-250`
       5. Generated initials tile (cached)

## SVG Card Design

```
┌────────────────────────────────────────┐
│  🎵  Recently played on ListenBrainz   │  ← header (or "Now playing in …")
│                                        │
│  ┌────────┐  Track Name                │
│  │  album │  Artist Name               │
│  │  art   │  Album Name                │
│  │  120px │                            │
│  └────────┘  ▌▌▌▌ (animated EQ bars   │
│               only when playing-now)   │
└────────────────────────────────────────┘
```

Supports:

- Layout variants: compact/default/wide
- Theme variants: dark/light
- Palette variants: classic/neon/minimal
- Transparent theme with album-art-influenced backdrop
- Adaptive typography
- Stale-data badge for inactive playback

Single-track hero behavior (`count=1`, `layout=default`):

- Responsive base ratio is 320:445 (scales with width)
- Header is state-aware: `Now playing in ...` (active) or `Recently played on ...` (inactive), with player logo
- Source resolution order: `media_player` → `music_service_name` → mapped `submission_client` fallback (`Web`, `Android`, `Ubuntu`)
- Album art occupies full widget width in the lower section
- EQ and seek/progress bars render in a dedicated control band between metadata and cover art

## Caching

Responses are cached in-memory for **30 seconds** (playing-now) and
**5 minutes** (recent listens) to avoid hammering the API.

Cover art and generated fallback tiles are cached in-memory as data URIs.

Additional cover behavior:

- User+album scoped memory cache to reuse resolved art for same album/history entries
- Per-request same-album reuse to avoid repeated upstream calls
- Optional `refresh=soft` query mode to shorten fallback cache time and pick up background-loaded covers faster

## Deployment

Can run locally or be deployed to any Node.js host (Railway, Render, Fly.io,
a VPS). No database required.
