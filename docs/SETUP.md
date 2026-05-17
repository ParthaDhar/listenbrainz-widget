# ListenBrainz Widget — Setup Guide

## Prerequisites

- Node.js ≥ 18
- npm ≥ 9

## Local Development

```bash
# 1. Install dependencies
cd lb-widget
npm install

# 2. Copy and edit env
cp .env.example .env

# 3. Set TOKEN_ADMIN_SECRET in .env, then generate token internally
npm run token:generate -- --user YOUR_USERNAME --note "dev token"

# 4. Start dev server (auto-reloads with --watch)
npm run dev

# 5. Open with username + token
open http://localhost:3100/widget/YOUR_USERNAME/YOUR_TOKEN?theme=dark&layout=default&palette=classic
```

Using the unified ops script:

```bash
./scripts/lb-widget.sh setup
./scripts/lb-widget.sh token-generate YOUR_USERNAME "dev token" --unlimited
./scripts/lb-widget.sh dev
```

## Environment Variables

Copy `.env.example` to `.env` and adjust as needed:

| Variable       | Default | Description |
|----------------|---------|-------------|
| `PORT`         | `3100`  | HTTP port to listen on |
| `CACHE_NOW_SEC`| `30`    | Seconds to cache playing-now responses |
| `CACHE_RECENT_SEC` | `300` | Seconds to cache recent-listens responses |
| `USER_AGENT`   | `lb-widget/1.0 (https://github.com/parthadhar/listenbrainz-widget)` | Sent to ListenBrainz & CAA |
| `FORCE_IPV4` | `true` | Prefer IPv4 for upstream calls on hosts with unstable IPv6 |
| `LB_TIMEOUT_MS` | `8000` | ListenBrainz request timeout |
| `CAA_TIMEOUT_MS` | `7000` | Cover Art request timeout |
| `COVER_FETCH_WAIT_MS` | `5000` | Max wait before first render falls back to initials art |
| `MAX_ALBUM_COVER_MEMORY` | `2000` | Max entries in user+album scoped in-memory cover cache |
| `AUTH_REQUIRED` | `true` | Require token in widget/API URL |
| `TOKENS_DB_PATH` | `./data/tokens.json` | Local JSON database for hashed user tokens |
| `ACCEPT_TOKEN_HASH` | `true` | Allow either raw token or token hash in URL |
| `DEFAULT_RATE_LIMIT_PER_MIN` | `60` | Default per-token request limit |
| `DEFAULT_TOKEN_TTL_DAYS` | `0` | Default expiry in days for new tokens |
| `TOKEN_ADMIN_SECRET` | _(required for token scripts)_ | Internal secret gate for token generation/revocation scripts |
| `STALE_AFTER_HOURS` | `8` | Show stale badge when profile inactivity exceeds threshold |
| `SIGNED_URL_REQUIRED` | `false` | Require `exp` + `sig` signed URL query params |
| `SIGNED_URL_SECRET` | _(set strong secret)_ | HMAC secret for signed URL validation |
| `SIGNED_URL_MAX_TTL_SEC` | `3600` | Max accepted signed URL TTL |
| `DIAGNOSTIC_USER` | `listenbrainz` | Probe user used by `/health/upstream` |

## Embedding in a GitHub README

1. Deploy the server somewhere publicly accessible (Railway, Render, Fly.io, VPS).
2. Add to your `README.md` using the tokenized route:

```markdown
## What I'm listening to

![ListenBrainz Widget](https://YOUR_HOST/widget/YOUR_LB_USERNAME/YOUR_TOKEN?theme=dark&layout=default&palette=classic)
```

GitHub refreshes `<img>` tags via its own caching proxy, so the widget will
update roughly every few minutes.

## Deployment

See full instructions in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Cover art missing | Fallback chain runs automatically (metadata thumbnail → CAA release → release-group → generated tile) |
| "User not found" card | Check the username spelling (case-sensitive) |
| Unauthorized error | Verify token matches that username in your internal token DB |
| Signed URL invalid | Ensure `SIGNED_URL_SECRET` is identical where URL is generated and where server validates |
| Widget not updating | GitHub caches images — add `?v=` with a timestamp to force refresh during testing |
