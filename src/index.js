/**
 * lb-widget — Express server
 * Serves dynamic SVG cards powered by the ListenBrainz API.
 */

import 'dotenv/config';
import 'node:process';
import { createHash } from 'node:crypto';
import express from 'express';
import { diagnoseUpstream, getCurrentTrack, getPlayingNow, getRecentListens } from './listenbrainz.js';
import { getCoverArtVisualData, getFallbackTileDataUri } from './coverArt.js';
import { getTokenDetails } from './auth.js';
import { checkRateLimit } from './rateLimit.js';
import { verifySignedParams } from './signedUrl.js';
import { buildSvgCard, buildErrorCard } from './svgCard.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3100);
const AUTH_REQUIRED = String(process.env.AUTH_REQUIRED ?? 'true') !== 'false';
const STALE_AFTER_HOURS = Number(process.env.STALE_AFTER_HOURS ?? 8);
const DEFAULT_RATE_LIMIT_PER_MIN = Number(process.env.DEFAULT_RATE_LIMIT_PER_MIN ?? 60);
const SIGNED_URL_REQUIRED = String(process.env.SIGNED_URL_REQUIRED ?? 'false') === 'true';
const SIGNED_URL_MAX_TTL_SEC = Number(process.env.SIGNED_URL_MAX_TTL_SEC ?? 3600);
const DIAGNOSTIC_USER = process.env.DIAGNOSTIC_USER ?? 'listenbrainz';
const COVER_FETCH_WAIT_MS = Number(process.env.COVER_FETCH_WAIT_MS ?? 5000);
const MAX_ALBUM_COVER_MEMORY = Number(process.env.MAX_ALBUM_COVER_MEMORY ?? 2000);

// Username+album scoped cover memory so repeated albums (including history rows)
// can reuse resolved covers without another upstream lookup.
const albumCoverMemory = new Map();

function albumCoverMemorySet(key, visual) {
  if (!key || !visual?.dataUri) return;
  if (albumCoverMemory.size >= MAX_ALBUM_COVER_MEMORY) {
    const firstKey = albumCoverMemory.keys().next().value;
    albumCoverMemory.delete(firstKey);
  }
  albumCoverMemory.set(key, visual);
}

function albumCoverMemoryGet(key) {
  if (!key || !albumCoverMemory.has(key)) return null;
  const value = albumCoverMemory.get(key);
  // LRU touch
  albumCoverMemory.delete(key);
  albumCoverMemory.set(key, value);
  return value;
}

function buildAlbumCoverKey(username, track) {
  if (!track) return null;

  const releaseMbid = String(track.caa_release_mbid ?? track.release_mbid ?? '').trim().toLowerCase();
  const releaseGroupMbid = String(track.release_group_mbid ?? '').trim().toLowerCase();
  const release = String(track.release_name ?? '').trim().toLowerCase();
  const artist = String(track.artist_name ?? '').trim().toLowerCase();

  const albumIdentity = releaseMbid || releaseGroupMbid || (release ? `${artist}|${release}` : '');
  if (!albumIdentity) return null;
  return `${String(username ?? '').trim().toLowerCase()}::${albumIdentity}`;
}

// ─── Security headers ────────────────────────────────────────────────────────
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Basic request logging middleware for observability.
app.use((req, res, next) => {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || 'unknown';
    console.log(`[http] ${req.method} ${req.originalUrl} ${res.statusCode} ${elapsedMs.toFixed(1)}ms ip=${ip}`);
  });
  next();
});

// CORS for API routes
app.use('/api/', (_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (_req.method === 'OPTIONS') return res.status(204).end();
  next();
});

async function authenticateAndRateLimit(req, res, username, token, theme = 'dark', palette = 'classic') {
  if (!AUTH_REQUIRED) {
    return { ok: true, tokenEntry: null };
  }

  const details = await getTokenDetails(username, token);
  if (!details.ok) {
    return {
      ok: false,
      response: svgOrJsonUnauthorized(req, res, req.path.startsWith('/widget/'), theme, palette, details.reason),
    };
  }

  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || 'unknown';
  const limitResult = checkRateLimit({
    tokenEntry: details.tokenEntry,
    ip,
    defaultLimit: DEFAULT_RATE_LIMIT_PER_MIN,
  });

  if (limitResult.limit !== null) {
    res.setHeader('X-RateLimit-Limit', String(limitResult.limit));
    res.setHeader('X-RateLimit-Remaining', String(limitResult.remaining));
  } else {
    res.setHeader('X-RateLimit-Limit', 'unlimited');
    res.setHeader('X-RateLimit-Remaining', 'unlimited');
  }

  if (!limitResult.allowed) {
    res.setHeader('Retry-After', String(limitResult.retryAfterSec));
    return {
      ok: false,
      response: svgOrJsonRateLimited(req, res, req.path.startsWith('/widget/'), theme, palette),
    };
  }

  return { ok: true, tokenEntry: details.tokenEntry };
}

function resolvePlaybackSource(track) {
  if (!track) return null;

  const normalizeService = (raw) => {
    const value = String(raw ?? '').trim();
    if (!value) return null;
    const v = value.toLowerCase();

    if (v.includes('music.youtube.com') || v.includes('youtube music')) return 'YouTube Music';
    if (v.includes('open.spotify.com') || v.includes('spotify.com') || v.includes('spotify')) return 'Spotify';
    if (v.includes('soundcloud')) return 'SoundCloud';
    if (v.includes('apple music') || v.includes('music.apple.com') || v === 'apple') return 'Apple Music';

    if (value.endsWith('.com')) {
      const base = value.replace(/\.com$/i, '');
      return base.charAt(0).toUpperCase() + base.slice(1);
    }

    return value;
  };

  const fromPlayer = normalizeService(track.media_player);
  if (fromPlayer) return fromPlayer;

  const fromService = normalizeService(track.music_service_name);
  if (fromService) return fromService;

  const submission = String(track.submission_client ?? '').trim();
  if (!submission) return null;
  const normalized = submission.toLowerCase();
  if (normalized.includes('web scrobbler')) return 'Web';
  if (normalized.includes('android')) return 'Android';
  if (normalized.includes('strawberry')) return 'Ubuntu';
  return submission;
}

function resolveTheme(theme, req) {
  if (theme !== 'auto') {
    return theme === 'light' ? 'light' : 'dark';
  }

  const hinted = String(
    req.headers['sec-ch-prefers-color-scheme']
      || req.headers['prefer-color-scheme']
      || req.headers['x-color-scheme']
      || '',
  ).toLowerCase();

  return hinted.includes('light') ? 'light' : 'dark';
}

async function resolveCoverEntry(track, { albumKey = null, waitMs = COVER_FETCH_WAIT_MS } = {}) {
  const remembered = albumCoverMemoryGet(albumKey);
  if (remembered?.dataUri) {
    return remembered;
  }

  const fallback = {
    dataUri: getFallbackTileDataUri(track),
    palette: null,
  };

  const coverPromise = getCoverArtVisualData(track);
  const timeoutPromise = new Promise((resolve) => {
    setTimeout(() => resolve(null), waitMs);
  });

  const fastResult = await Promise.race([coverPromise, timeoutPromise]);
  if (fastResult?.dataUri) {
    albumCoverMemorySet(albumKey, fastResult);
    return {
      dataUri: fastResult.dataUri,
      palette: fastResult.palette ?? null,
    };
  }

  // Warm both the cover resolver cache and album memory cache in background.
  coverPromise
    .then((visual) => {
      if (visual?.dataUri) {
        albumCoverMemorySet(albumKey, visual);
      }
    })
    .catch(() => {});

  return fallback;
}

function svgOrJsonUnauthorized(req, res, isWidget, theme, palette, reason = 'no-match') {
  if (isWidget) {
    return svgResponse(
      req,
      res,
      buildErrorCard(`Unauthorized token (${reason})`, theme, palette),
      20,
    );
  }
  return res.status(401).json({ error: `Unauthorized: invalid or missing token (${reason})` });
}

function svgOrJsonRateLimited(req, res, isWidget, theme, palette) {
  if (isWidget) {
    return svgResponse(req, res, buildErrorCard('Rate limit exceeded', theme, palette), 10);
  }
  return res.status(429).json({ error: 'Rate limit exceeded' });
}

function svgOrJsonSignedUrlError(req, res, isWidget, theme, palette, reason = 'bad-signature') {
  if (isWidget) {
    return svgResponse(req, res, buildErrorCard(`Signed URL invalid (${reason})`, theme, palette), 20);
  }
  return res.status(401).json({ error: `Signed URL invalid (${reason})` });
}

function verifySignedRequest(req, res, { routeType, username, token, theme = 'dark', palette = 'classic' }) {
  const exp = req.query.exp;
  const sig = req.query.sig;
  const hasSignatureParams = typeof exp !== 'undefined' || typeof sig !== 'undefined';

  if (!SIGNED_URL_REQUIRED && !hasSignatureParams) {
    return { ok: true };
  }

  const verified = verifySignedParams({
    routeType,
    username,
    token,
    exp,
    sig,
  });
  if (!verified.ok) {
    return {
      ok: false,
      response: svgOrJsonSignedUrlError(req, res, req.path.startsWith('/widget/'), theme, palette, verified.reason),
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Number.isFinite(SIGNED_URL_MAX_TTL_SEC) && SIGNED_URL_MAX_TTL_SEC > 0) {
    const ttl = verified.exp - nowSec;
    if (ttl > SIGNED_URL_MAX_TTL_SEC) {
      return {
        ok: false,
        response: svgOrJsonSignedUrlError(req, res, req.path.startsWith('/widget/'), theme, palette, 'ttl-too-long'),
      };
    }
  }

  return { ok: true };
}

// ─── Routes ──────────────────────────────────────────────────────────────────

/**
 * GET /widget/:username/:token
 * Returns a dynamic SVG card.
 *
 * Query params:
 *   theme   — "dark" (default) | "light" | "transparent" | "auto"
 *   count  — 1-5 number of recent tracks (default 1)
 *   layout  — "default" | "compact" | "wide"
 *   palette — "classic" | "neon" | "minimal" | "glass"
 */
app.get('/widget/:username/:token?', async (req, res) => {
  const { username } = req.params;
  const token = req.params.token ?? req.query.token ?? '';
  const allowedThemes = new Set(['dark', 'light', 'transparent', 'auto']);
  const requestedTheme = allowedThemes.has(req.query.theme) ? req.query.theme : 'dark';
  const theme = requestedTheme === 'transparent' ? 'transparent' : resolveTheme(requestedTheme, req);
  const allowedLayouts = new Set(['default', 'compact', 'wide']);
  const layout = allowedLayouts.has(req.query.layout) ? req.query.layout : 'default';
  const allowedPalettes = new Set(['classic', 'neon', 'minimal', 'glass']);
  const palette = allowedPalettes.has(req.query.palette) ? req.query.palette : 'classic';
  const count = Math.min(Math.max(Number(req.query.count) || 1, 1), 5);
  const refreshMode = String(req.query.refresh ?? '').toLowerCase();

  // Validate username: alphanumeric, hyphen, underscore, dot — max 64 chars
  if (!/^[\w.\-]{1,64}$/.test(username)) {
    return svgResponse(req, res, buildErrorCard('Invalid username', theme, palette));
  }

  const signed = verifySignedRequest(req, res, {
    routeType: 'widget',
    username,
    token,
    theme,
    palette,
  });
  if (!signed.ok) {
    return signed.response;
  }

  const authz = await authenticateAndRateLimit(req, res, username, token, theme, palette);
  if (!authz.ok) {
    return authz.response;
  }

  const displayOptions = {
    show_playback_source: authz.tokenEntry?.display_options?.show_playback_source === true,
    show_external_links: authz.tokenEntry?.display_options?.show_external_links === true,
    show_hover_details: authz.tokenEntry?.display_options?.show_hover_details === true,
  };

  try {
    let isPlaying = false;
    let tracks = [];

    if (count === 1) {
      // Optimised path: playing-now → fallback to most recent
      const result = await getCurrentTrack(username);
      isPlaying = result.is_playing;
      if (result.track) tracks = [result.track];
    } else {
      // Multi-track: check playing-now first, then fill with recent listens
      try {
        const nowResult = await getPlayingNow(username);
        if (nowResult.is_playing && nowResult.track) {
          isPlaying = true;
          tracks = [nowResult.track];
        }
      } catch { /* fall through to recent listens */ }
      const recent = await getRecentListens(username, count);
      tracks = [...tracks, ...recent].slice(0, count);
    }

    if (tracks.length === 0) {
      return svgResponse(
        req,
        res,
        buildErrorCard(`No listens found for ${username}`, theme, palette),
      );
    }

    // Resolve covers sequentially so same-album entries can reuse already fetched art.
    const entries = [];
    const perRequestAlbumCache = new Map();

    for (let idx = 0; idx < tracks.length; idx += 1) {
      const track = tracks[idx];
      const enrichedTrack = {
        ...track,
        playback_source: resolvePlaybackSource(track),
      };

      const albumKey = buildAlbumCoverKey(username, enrichedTrack);
      const reusedCover = perRequestAlbumCache.get(albumKey) ?? albumCoverMemoryGet(albumKey);

      const coverVisual = reusedCover?.dataUri
        ? reusedCover
        : await resolveCoverEntry(enrichedTrack, {
          albumKey,
          waitMs: idx === 0 ? COVER_FETCH_WAIT_MS : Math.max(1200, Math.floor(COVER_FETCH_WAIT_MS * 0.7)),
        });

      if (albumKey && coverVisual?.dataUri) {
        perRequestAlbumCache.set(albumKey, coverVisual);
        albumCoverMemorySet(albumKey, coverVisual);
      }

      entries.push({
        track: enrichedTrack,
        coverDataUri: coverVisual?.dataUri ?? getFallbackTileDataUri(enrichedTrack),
        coverPalette: coverVisual?.palette ?? null,
      });
    }

    const stale = !isPlaying
      && tracks[0]?.listened_at
      && (Date.now() / 1000 - tracks[0].listened_at) > (STALE_AFTER_HOURS * 3600);

    const svg = buildSvgCard({
      username,
      isPlaying,
      entries,
      theme,
      layout,
      palette,
      playerStyle: 'auto',
      stale,
      showPlaybackSource: displayOptions.show_playback_source,
      showExternalLinks: displayOptions.show_external_links,
      showHoverDetails: displayOptions.show_hover_details,
    });

    const firstCoverIsFallback = String(entries[0]?.coverDataUri ?? '').startsWith('data:image/svg+xml;');
    const softRefresh = refreshMode === 'soft';
    const maxAge = softRefresh && firstCoverIsFallback
      ? 2
      : (isPlaying ? (firstCoverIsFallback ? 8 : 30) : (firstCoverIsFallback ? 30 : 300));

    if (softRefresh) {
      res.setHeader('X-Widget-Refresh-Mode', 'soft');
    }

    return svgResponse(req, res, svg, maxAge);
  } catch (err) {
    console.error('[widget] Error for', username, err.message);
    const msg =
      err.message.includes('404') || err.message.includes('not found')
        ? `User "${username}" not found`
        : 'ListenBrainz unavailable';
    return svgResponse(req, res, buildErrorCard(msg, theme, palette), 10);
  }
});

/**
 * GET /api/:username/now-playing/:token
 * Returns raw JSON — useful for building custom frontends.
 */
app.get('/api/:username/now-playing/:token?', async (req, res) => {
  const { username } = req.params;
  const token = req.params.token ?? req.query.token ?? '';

  if (!/^[\w.\-]{1,64}$/.test(username)) {
    return res.status(400).json({ error: 'Invalid username' });
  }

  const signed = verifySignedRequest(req, res, {
    routeType: 'api',
    username,
    token,
    theme: 'dark',
  });
  if (!signed.ok) {
    return signed.response;
  }

  const authz = await authenticateAndRateLimit(req, res, username, token, 'dark');
  if (!authz.ok) {
    return authz.response;
  }

  try {
    const result = await getCurrentTrack(username);
    const track = result.track;
    let coverArtUrl = null;

    if (track?.thumbnail_url) {
      coverArtUrl = track.thumbnail_url;
    } else if (track?.caa_release_mbid) {
      coverArtUrl = `https://coverartarchive.org/release/${track.caa_release_mbid}/front-250`;
    } else if (track?.release_mbid) {
      coverArtUrl = `https://coverartarchive.org/release/${track.release_mbid}/front-250`;
    } else if (track?.release_group_mbid) {
      coverArtUrl = `https://coverartarchive.org/release-group/${track.release_group_mbid}/front-250`;
    }

    return res.json({
      is_playing: result.is_playing,
      track: track ? { ...track, cover_art_url: coverArtUrl } : null,
    });
  } catch (err) {
    console.error('[api] Error for', username, err.message);
    return res.status(502).json({ error: 'Failed to fetch from ListenBrainz' });
  }
});

/** Preview UI for building widget URLs interactively */
app.get('/preview', (req, res) => {
  const defaults = {
    host: req.headers.host ?? `localhost:${PORT}`,
    username: '',
    token: '',
    theme: 'dark',
    layout: 'default',
    palette: 'classic',
    count: 1,
  };

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>lb-widget preview</title>
  <style>
    :root { --bg:#0f1117; --panel:#171b26; --border:#2b3444; --text:#e9eef8; --muted:#9fb0cd; --acc:#5fd3bc; }
    * { box-sizing:border-box; }
    body { margin:0; font:14px/1.5 system-ui,sans-serif; background:radial-gradient(circle at 20% 0%, #1b2340, var(--bg) 45%); color:var(--text); }
    .wrap { max-width:1040px; margin:24px auto; padding:0 16px; display:grid; grid-template-columns: 340px 1fr; gap:16px; }
    .card { background:var(--panel); border:1px solid var(--border); border-radius:12px; padding:14px; }
    h1 { font-size:18px; margin:0 0 12px; }
    label { display:block; margin:8px 0 4px; color:var(--muted); }
    input, select { width:100%; padding:8px 9px; border-radius:8px; border:1px solid var(--border); background:#0f1420; color:var(--text); }
    button { margin-top:12px; width:100%; border:0; border-radius:9px; padding:10px; font-weight:700; color:#10202a; background:linear-gradient(90deg,var(--acc),#6fd2ff); cursor:pointer; }
    .preview { min-height:360px; display:grid; place-items:center; background:#0a0d14; border:1px dashed var(--border); border-radius:10px; overflow:auto; padding:12px; }
    .code { margin-top:12px; background:#0c1220; border:1px solid var(--border); border-radius:8px; padding:10px; color:#c8d4ea; white-space:pre-wrap; word-break:break-all; }
    .hint { color:var(--muted); font-size:12px; margin-top:8px; }
    @media (max-width: 900px) { .wrap { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Widget Preview</h1>
      <label>Host</label><input id="host" value="${defaults.host}" />
      <label>Username</label><input id="username" placeholder="your_lb_username" value="${defaults.username}" />
      <label>Token</label><input id="token" placeholder="lbw_xxx" value="${defaults.token}" />
      <label>Theme</label>
      <select id="theme"><option>dark</option><option>light</option><option>transparent</option><option>auto</option></select>
      <label>Layout</label>
      <select id="layout"><option>default</option><option>compact</option><option>wide</option></select>
      <label>Palette</label>
      <select id="palette"><option>classic</option><option>neon</option><option>minimal</option><option>glass</option></select>
      <label>Count</label>
      <select id="count"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select>
      <button id="gen">Generate</button>
      <div class="hint">Privacy options are token-bound. Cosmetic options are URL-bound.</div>
    </div>
    <div class="card">
      <div class="preview"><img id="img" alt="Widget preview" /></div>
      <div id="url" class="code"></div>
      <div id="embed" class="code"></div>
    </div>
  </div>
  <script>
    const $ = (id) => document.getElementById(id);
    const fields = ['host','username','token','theme','layout','palette','count'];
    const defaults = ${JSON.stringify(defaults)};
    for (const f of fields) if ($(f) && defaults[f] != null) $(f).value = defaults[f];

    function makeUrl() {
      const host = $('host').value.trim() || defaults.host;
      const user = encodeURIComponent($('username').value.trim());
      const token = encodeURIComponent($('token').value.trim());
      const theme = encodeURIComponent($('theme').value);
      const layout = encodeURIComponent($('layout').value);
      const palette = encodeURIComponent($('palette').value);
      const count = encodeURIComponent($('count').value);
      if (!user || !token) return '';
      return 'http://' + host + '/widget/' + user + '/' + token + '?theme=' + theme + '&layout=' + layout + '&palette=' + palette + '&count=' + count;
    }

    function render() {
      const url = makeUrl();
      $('url').textContent = url || 'Fill username + token to preview';
      $('embed').textContent = url ? '![' + 'Now Listening' + '](' + url + ')' : '';
      $('img').src = url || '';
    }

    $('gen').addEventListener('click', render);
    fields.forEach((f) => $(f).addEventListener('change', render));
    render();
  </script>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.send(html);
});

/** Health check */
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

/** Upstream diagnostics */
app.get('/health/upstream', async (_req, res) => {
  const upstream = await diagnoseUpstream(DIAGNOSTIC_USER);
  const payload = {
    status: upstream.ok ? 'ok' : 'degraded',
    upstream: {
      service: 'listenbrainz',
      user_probe: DIAGNOSTIC_USER,
      reachable: upstream.ok,
      http_status: upstream.status,
      error: upstream.error,
    },
  };

  if (!upstream.ok) {
    return res.status(503).json(payload);
  }
  return res.json(payload);
});

/** 404 catch-all */
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// ─── Helper ───────────────────────────────────────────────────────────────────

function svgResponse(req, res, svg, maxAge = 60) {
  const etag = `W/"${createHash('sha1').update(svg).digest('base64url')}"`;
  const ifNoneMatch = String(req.headers['if-none-match'] ?? '');
  const etagMatched = ifNoneMatch === '*'
    || ifNoneMatch.split(',').map((v) => v.trim()).includes(etag);

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', `public, max-age=${maxAge}, s-maxage=${maxAge}`);
  res.setHeader('ETag', etag);
  // Prevent browser from caching a stale image when the URL doesn't change
  res.setHeader('Vary', 'Accept-Encoding, Sec-CH-Prefers-Color-Scheme');

  if (etagMatched) {
    return res.status(304).end();
  }

  res.send(svg);
}

// ─── Start ────────────────────────────────────────────────────────────────────

const server = app.listen(PORT, () => {
  console.log(`lb-widget running on http://localhost:${PORT}`);
  console.log(`  Widget:   http://localhost:${PORT}/widget/<username>/<token>`);
  console.log(`  API:      http://localhost:${PORT}/api/<username>/now-playing/<token>`);
  console.log(`  Health:   http://localhost:${PORT}/health`);
  console.log(`  Upstream: http://localhost:${PORT}/health/upstream`);
});

// ─── Graceful shutdown ────────────────────────────────────────────────────────
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${signal} received — shutting down gracefully...`);
  server.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
  setTimeout(() => {
    console.error('Forceful shutdown after timeout');
    process.exit(1);
  }, 10000).unref();
}

const SIGNAL_HANDLER_KEY = '__LBW_SIGNAL_HANDLERS__';
if (!globalThis[SIGNAL_HANDLER_KEY]) {
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  globalThis[SIGNAL_HANDLER_KEY] = true;
}
