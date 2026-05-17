# ListenBrainz Widget — Deployment

This document covers deployment with and without Docker.

Repository: https://github.com/parthadhar/listenbrainz-widget

## 1) Deploy Without Docker

### Prerequisites

- Node.js 18+
- npm 9+
- Public host (VPS, Render, Railway, Fly, etc.)

### Steps

1. Copy source to your server.
2. Install dependencies:

```bash
npm install --omit=dev
```

3. Create env file:

```bash
cp .env.example .env
```

4. Set at least these values in `.env`:

```env
PORT=3100
AUTH_REQUIRED=true
TOKEN_ADMIN_SECRET=replace-with-strong-secret
TOKENS_DB_PATH=./data/tokens.json
USER_AGENT=lb-widget/1.0 (https://github.com/parthadhar/listenbrainz-widget)
FORCE_IPV4=true
LB_TIMEOUT_MS=8000
CAA_TIMEOUT_MS=7000
COVER_FETCH_WAIT_MS=5000
MAX_ALBUM_COVER_MEMORY=2000
ACCEPT_TOKEN_HASH=true
DEFAULT_RATE_LIMIT_PER_MIN=60
DEFAULT_TOKEN_TTL_DAYS=0
```

5. Generate token(s) internally:

```bash
npm run token:generate -- --user YOUR_LB_USERNAME --note "prod token"
```

Rotate token safely:

```bash
npm run token:rotate -- --user YOUR_LB_USERNAME --old-token OLD_TOKEN_OR_HASH --note "rotation"
```

For unlimited token:

```bash
npm run token:generate -- --user YOUR_LB_USERNAME --note "prod unlimited" --unlimited
```

6. Start service:

```bash
npm start
```

Optional signed URL protection:

```env
SIGNED_URL_REQUIRED=true
SIGNED_URL_SECRET=replace-with-strong-secret
SIGNED_URL_MAX_TTL_SEC=900
```

Generate signed URLs internally:

```bash
npm run url:signed -- --route widget --user YOUR_LB_USERNAME --token YOUR_TOKEN --ttl 900
```

7. Optional: run with PM2/systemd for restart policy.

## 2) Deploy With Docker

### Build and run directly

```bash
docker build -t lb-widget:latest .

docker run -d \
  --name lb-widget \
  -p 3100:3100 \
  -e PORT=3100 \
  -e AUTH_REQUIRED=true \
  -e TOKEN_ADMIN_SECRET="replace-this" \
  -e TOKENS_DB_PATH=/app/data/tokens.json \
  -e USER_AGENT="lb-widget/1.0 (https://github.com/parthadhar/listenbrainz-widget)" \
  -v "$PWD/data:/app/data" \
  lb-widget:latest
```

Generate token from container shell:

```bash
docker exec -it lb-widget node scripts/generate-token.js --user YOUR_LB_USERNAME --note "prod token"
```

### Run with docker compose

1. Add `TOKEN_ADMIN_SECRET` to your shell env (or `.env` file used by compose).
2. Start:

```bash
docker compose up -d --build
```

3. Generate tokens:

```bash
docker exec -it lb-widget node scripts/generate-token.js --user YOUR_LB_USERNAME --note "compose token"
```

## 3) GitHub Public Repo Safety Checklist

- Keep `.env` out of git (already ignored).
- Keep `data/tokens.json` out of git (already ignored).
- Never commit generated tokens.
- Rotate `TOKEN_ADMIN_SECRET` if leaked.
- Revoke compromised user tokens with `token:revoke`.
- Configure `DEFAULT_RATE_LIMIT_PER_MIN` for normal tokens, and use `--unlimited` only for trusted integrations.

## 4) Reverse Proxy (recommended)

Place behind nginx/caddy and serve over HTTPS.

- Cache widget routes for short duration (30s-60s)
- Keep `/health` exposed for uptime checks
- Optionally monitor `/health/upstream` for upstream reachability alerts
- Restrict shell access for token generation commands
