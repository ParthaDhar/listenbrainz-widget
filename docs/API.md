# ListenBrainz Widget — API Reference

## Widget Endpoint

### `GET /widget/:username/:token`

Returns a dynamic SVG card for the given ListenBrainz username.

#### Path Parameters

| Parameter  | Required | Description                        |
|------------|----------|------------------------------------|
| `username` | Yes      | ListenBrainz username (case-sensitive) |
| `token`    | Yes (default) | Per-user access token (raw token or token hash if `ACCEPT_TOKEN_HASH=true`) |

#### Query Parameters

| Parameter | Default | Description |
|-----------|---------|-------------|
| `theme`   | `dark`  | Card theme: `dark`, `light`, `transparent`, or `auto` |
| `layout`  | `default` | Card layout: `compact`, `default`, `wide` |
| `palette` | `classic` | Visual palette: `classic`, `neon`, `minimal`, `glass` |
| `count`   | `1`     | Number of recent tracks to show (`1`–`5`) |
| `refresh` | optional | `soft` for aggressive revalidation when first cover is fallback |
| `exp`     | optional/required* | Signature expiry epoch seconds |
| `sig`     | optional/required* | HMAC signature for short-lived URL |

`*` Required when `SIGNED_URL_REQUIRED=true`.

Display/privacy options are token-bound and cannot be toggled via query params:

- `show_playback_source`
- `show_external_links`
- `show_hover_details`

For single-track hero cards (`count=1`, `layout=default`), the widget keeps a responsive 320:445 aspect ratio.
Hero header text is state-aware: `Now playing in ...` when active, `Recently played on ...` when inactive.

#### Response

- **Content-Type:** `image/svg+xml`
- **Cache-Control:** `public, max-age=30, s-maxage=30`
- HTTP 200 always (errors render a fallback SVG)

#### Examples

Embed in a GitHub README:

```markdown
![My ListenBrainz](https://your-host/widget/YOUR_USERNAME/YOUR_TOKEN)
![My ListenBrainz (light)](https://your-host/widget/YOUR_USERNAME/YOUR_TOKEN?theme=light)
![Top 3 recent](https://your-host/widget/YOUR_USERNAME/YOUR_TOKEN?count=3&layout=wide&palette=neon)
```

Embed in HTML:

```html
<img src="https://your-host/widget/YOUR_USERNAME/YOUR_TOKEN" alt="Now playing" />
```

---

### `GET /api/:username/now-playing/:token`

Returns raw JSON for the currently playing track (or most recent listen).

#### Response

```json
{
  "is_playing": false,
  "track": {
    "track_name": "Kahin Aag Lage",
    "artist_name": "Asha Bhosle , Richa Sharma & Aditya Narayan",
    "release_name": "Taal",
    "cover_art_url": "https://coverartarchive.org/release/6e24af00-.../front-250",
    "listened_at": 1778585542,
    "duration_ms": 429040
  }
}
```

When nothing has been played yet:

```json
{ "is_playing": false, "track": null }
```

If the token is missing or invalid (when `AUTH_REQUIRED=true`):

```json
{ "error": "Unauthorized: invalid or missing token" }
```

Rate-limited tokens may receive:

```json
{ "error": "Rate limit exceeded" }
```

And response headers such as `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After`.

Invalid signed URL may return:

```json
{ "error": "Signed URL invalid (bad-signature)" }
```

---

### `GET /health/upstream`

Returns upstream connectivity diagnostics for ListenBrainz.

Example response:

```json
{
  "status": "ok",
  "upstream": {
    "service": "listenbrainz",
    "user_probe": "listenbrainz",
    "reachable": true,
    "http_status": 200,
    "error": null
  }
}
```

---

## Upstream APIs Used

### ListenBrainz

Base URL: `https://api.listenbrainz.org`

| Endpoint | Docs |
|----------|------|
| `GET /1/user/:user/playing-now` | https://listenbrainz.readthedocs.io/en/latest/users/api/core.html |
| `GET /1/user/:user/listens?count=N` | Same reference |

No authentication required for public user data.

### Cover Art Archive

Base URL: `https://coverartarchive.org`

| Pattern | Description |
|---------|-------------|
| `/release/:mbid/front-250` | Front cover, 250 px |
| `/release/:mbid/front-500` | Front cover, 500 px |

Requires a `User-Agent` header per archive.org policy.
