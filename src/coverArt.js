/**
 * Cover art fetcher.
 * Downloads album art from the MusicBrainz Cover Art Archive and
 * returns a base64 data URI so the SVG is fully self-contained.
 */

import { Agent } from 'undici';

const CAA_BASE = 'https://coverartarchive.org';
const USER_AGENT =
  process.env.USER_AGENT ?? 'lb-widget/1.0 (https://github.com/parthadhar/listenbrainz-widget)';
const FORCE_IPV4 = String(process.env.FORCE_IPV4 ?? 'true') === 'true';
const CAA_TIMEOUT_MS = Number(process.env.CAA_TIMEOUT_MS ?? 7000);
const LB_METADATA_TOKEN = process.env.LB_METADATA_AUTH_TOKEN ?? process.env.LISTENBRAINZ_AUTH_TOKEN ?? '';
const LB_METADATA_TIMEOUT_MS = Number(process.env.LB_METADATA_TIMEOUT_MS ?? 8000);

let jimpLoader = null;

// native fetch uses undici internally; the `agent` option is ignored.
// Use `dispatcher` with an undici Agent to actually enforce IPv4.
const fetchDispatcher = FORCE_IPV4
  ? new Agent({ connect: { family: 4 } })
  : undefined;

/** In-memory cache: mbid → base64 data URI (LRU, max size) */
const artCache = new Map();
const MAX_ART_CACHE_SIZE = Number(process.env.MAX_ART_CACHE_SIZE ?? 500);
const fallbackTileCache = new Map();
const paletteCache = new Map();

function artCacheSet(key, value) {
  if (artCache.size >= MAX_ART_CACHE_SIZE) {
    const firstKey = artCache.keys().next().value;
    artCache.delete(firstKey);
  }
  artCache.set(key, value);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initials(track) {
  const source = track?.artist_name || track?.track_name || 'LB';
  const parts = String(source).trim().split(/\s+/).slice(0, 2);
  const text = parts.map((part) => part.charAt(0).toUpperCase()).join('');
  return text || 'LB';
}

async function fetchImageAsDataUri(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(CAA_TIMEOUT_MS),
    redirect: 'follow',
    dispatcher: fetchDispatcher,
  });
  if (!res.ok) return null;

  const contentType = res.headers.get('content-type') ?? 'image/jpeg';
  if (!contentType.startsWith('image/')) return null;

  const buffer = await res.arrayBuffer();
  const b64 = Buffer.from(buffer).toString('base64');
  return `data:${contentType};base64,${b64}`;
}

async function fetchImageVisual(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(CAA_TIMEOUT_MS),
    redirect: 'follow',
    dispatcher: fetchDispatcher,
  });
  if (!res.ok) return null;

  const contentType = res.headers.get('content-type') ?? 'image/jpeg';
  if (!contentType.startsWith('image/')) return null;

  const buffer = Buffer.from(await res.arrayBuffer());
  const dataUri = `data:${contentType};base64,${buffer.toString('base64')}`;
  const palette = await extractPaletteFromBuffer(buffer);

  return { dataUri, palette };
}

function clampByte(value) {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function toHex(value) {
  return clampByte(value).toString(16).padStart(2, '0');
}

function rgbToHex(r, g, b) {
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixHex(a, b, ratio = 0.5) {
  const pa = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(a);
  const pb = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(b);
  if (!pa || !pb) return a;

  const t = Math.min(1, Math.max(0, ratio));
  const r = parseInt(pa[1], 16) * (1 - t) + parseInt(pb[1], 16) * t;
  const g = parseInt(pa[2], 16) * (1 - t) + parseInt(pb[2], 16) * t;
  const bVal = parseInt(pa[3], 16) * (1 - t) + parseInt(pb[3], 16) * t;
  return rgbToHex(r, g, bVal);
}

function colorSaturation(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min;
}

function colorBrightness(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function extractPaletteFromBuffer(buffer) {
  const Jimp = await getJimpConstructor();
  if (!Jimp) return null;

  const key = createHashKey(buffer);
  if (paletteCache.has(key)) return paletteCache.get(key);

  let image;
  try {
    image = await Jimp.read(buffer);
  } catch {
    return null;
  }

  image.resize(48, 48);
  const bytes = image.bitmap.data;
  const buckets = new Map();

  for (let i = 0; i < bytes.length; i += 4) {
    const r = bytes[i];
    const g = bytes[i + 1];
    const b = bytes[i + 2];
    const a = bytes[i + 3];
    if (a < 120) continue;

    const brightness = colorBrightness(r, g, b);
    if (brightness < 18 || brightness > 245) continue;

    const qr = Math.round(r / 24) * 24;
    const qg = Math.round(g / 24) * 24;
    const qb = Math.round(b / 24) * 24;
    const id = `${qr},${qg},${qb}`;
    buckets.set(id, (buckets.get(id) ?? 0) + 1);
  }

  if (buckets.size === 0) return null;

  const ranked = [...buckets.entries()]
    .map(([id, count]) => {
      const [r, g, b] = id.split(',').map(Number);
      return {
        id,
        count,
        r,
        g,
        b,
        sat: colorSaturation(r, g, b),
        bright: colorBrightness(r, g, b),
      };
    })
    .sort((a, b) => b.count - a.count);

  const dominant = ranked[0];

  const vibrant = [...ranked]
    .sort((a, b) => ((b.sat * 1.2 + b.count * 0.6) - (a.sat * 1.2 + a.count * 0.6)))[0]
    ?? dominant;

  const muted = [...ranked]
    .sort((a, b) => (
      (Math.abs(a.bright - 118) + Math.abs(a.sat - 30))
      - (Math.abs(b.bright - 118) + Math.abs(b.sat - 30))
    ))[0]
    ?? dominant;

  const palette = {
    dominant: rgbToHex(dominant.r, dominant.g, dominant.b),
    vibrant: rgbToHex(vibrant.r, vibrant.g, vibrant.b),
    muted: rgbToHex(muted.r, muted.g, muted.b),
    bgStart: mixHex(rgbToHex(dominant.r, dominant.g, dominant.b), '#0b1020', 0.35),
    bgEnd: mixHex(rgbToHex(muted.r, muted.g, muted.b), '#03050a', 0.5),
  };

  paletteCache.set(key, palette);
  return palette;
}

async function getJimpConstructor() {
  if (jimpLoader !== null) return jimpLoader;

  try {
    const mod = await import('jimp');
    jimpLoader = mod?.Jimp ?? mod?.default ?? null;
  } catch {
    jimpLoader = null;
  }

  return jimpLoader;
}

function createHashKey(buffer) {
  // Lightweight stable hash for palette memoization.
  let hash = 2166136261;
  const step = Math.max(Math.floor(buffer.length / 256), 1);
  for (let i = 0; i < buffer.length; i += step) {
    hash ^= buffer[i];
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return String(hash >>> 0);
}

function extractUrlsAndMbids(value, out) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) extractUrlsAndMbids(item, out);
    return;
  }

  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') {
      if (/^https?:\/\//i.test(item) && /(art|image|thumbnail|cover|front)/i.test(key)) {
        out.urls.add(item);
      }
      if (key === 'release_mbid' || key === 'caa_release_mbid') {
        out.releaseMbids.add(item);
      }
      if (key === 'release_group_mbid') {
        out.releaseGroupMbids.add(item);
      }
    } else if (item && typeof item === 'object') {
      extractUrlsAndMbids(item, out);
    }
  }
}

async function getMetadataLookupCoverHints(track) {
  if (!LB_METADATA_TOKEN || !track?.track_name || !track?.artist_name) {
    return [];
  }

  const params = new URLSearchParams({
    recording_name: String(track.track_name),
    artist_name: String(track.artist_name),
    metadata: 'true',
    inc: 'artist tag release',
  });

  let res;
  const authValue = LB_METADATA_TOKEN.toLowerCase().startsWith('token ')
    ? LB_METADATA_TOKEN
    : `Token ${LB_METADATA_TOKEN}`;

  try {
    res = await fetch(`https://api.listenbrainz.org/1/metadata/lookup/?${params.toString()}`, {
      headers: {
        'User-Agent': USER_AGENT,
        Authorization: authValue,
      },
      signal: AbortSignal.timeout(LB_METADATA_TIMEOUT_MS),
      dispatcher: fetchDispatcher,
    });
  } catch {
    return [];
  }

  if (!res.ok) return [];

  let json = null;
  try {
    json = await res.json();
  } catch {
    return [];
  }

  const collector = {
    urls: new Set(),
    releaseMbids: new Set(),
    releaseGroupMbids: new Set(),
  };
  extractUrlsAndMbids(json, collector);

  for (const releaseMbid of collector.releaseMbids) {
    collector.urls.add(`${CAA_BASE}/release/${encodeURIComponent(releaseMbid)}/front-250`);
  }
  for (const releaseGroupMbid of collector.releaseGroupMbids) {
    collector.urls.add(`${CAA_BASE}/release-group/${encodeURIComponent(releaseGroupMbid)}/front-250`);
  }

  return [...collector.urls];
}

/**
 * Fetch cover art with a fallback chain and return a base64 data URI.
 *
 * Fallback order:
 * 1) Explicit thumbnail URL in listen metadata
 * 2) CAA release endpoint with caa_release_mbid
 * 3) CAA release endpoint with release_mbid
 * 4) CAA release-group endpoint with release_group_mbid
 *
 * @param {object} track
 * @param {'250'|'500'} size
 * @returns {Promise<string|null>}
 */
export async function getCoverArtDataUri(track, size = '250') {
  const visual = await getCoverArtVisualData(track, size);
  return visual?.dataUri ?? null;
}

/**
 * Fetch cover art along with extracted color palette for visual theming.
 *
 * @param {object} track
 * @param {'250'|'500'} size
 * @returns {Promise<{dataUri:string|null, palette:object|null}>}
 */
export async function getCoverArtVisualData(track, size = '250') {
  if (!track) return null;

  const trackIdentity = [
    String(track.recording_mbid ?? '').trim().toLowerCase(),
    String(track.track_name ?? '').trim().toLowerCase(),
    String(track.artist_name ?? '').trim().toLowerCase(),
    String(track.release_name ?? '').trim().toLowerCase(),
  ].join('|');

  const cacheKey = [
    track.thumbnail_url ?? '',
    track.caa_release_mbid ?? '',
    track.release_mbid ?? '',
    track.release_group_mbid ?? '',
    trackIdentity,
    size,
  ].join(':');
  if (artCache.has(cacheKey)) return artCache.get(cacheKey);

  const urls = [];

  if (track.thumbnail_url) {
    urls.push(track.thumbnail_url);
  }

  const metadataUrls = await getMetadataLookupCoverHints(track);
  urls.push(...metadataUrls);

  if (track.caa_release_mbid) {
    urls.push(`${CAA_BASE}/release/${encodeURIComponent(track.caa_release_mbid)}/front-${size}`);
  }
  if (track.release_mbid && track.release_mbid !== track.caa_release_mbid) {
    urls.push(`${CAA_BASE}/release/${encodeURIComponent(track.release_mbid)}/front-${size}`);
  }
  if (track.release_group_mbid) {
    urls.push(`${CAA_BASE}/release-group/${encodeURIComponent(track.release_group_mbid)}/front-${size}`);
  }

  for (const url of urls) {
    try {
      const visual = await fetchImageVisual(url);
      if (visual?.dataUri) {
        artCacheSet(cacheKey, visual);
        return visual;
      }
    } catch {
      // Try next fallback URL.
    }
  }

  // Do not cache misses: metadata may appear later and should be retried.
  return { dataUri: null, palette: null };
}

/**
 * Build a deterministic cached fallback tile image as data URI.
 * This acts as the final fallback when all remote cover sources fail.
 *
 * @param {object} track
 * @returns {string}
 */
export function getFallbackTileDataUri(track) {
  const text = initials(track);
  if (fallbackTileCache.has(text)) return fallbackTileCache.get(text);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250" viewBox="0 0 250 250">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1d2836"/>
      <stop offset="100%" stop-color="#2a3f5b"/>
    </linearGradient>
  </defs>
  <rect width="250" height="250" rx="16" fill="url(#bg)"/>
  <circle cx="188" cy="62" r="30" fill="#f26d3d33"/>
  <path d="M 28 192 C 68 140, 120 220, 188 158" fill="none" stroke="#7d94b8" stroke-opacity="0.58" stroke-width="4"/>
  <text x="125" y="142" text-anchor="middle" font-family="system-ui,sans-serif" font-size="76" font-weight="700" fill="#d8e5ff">${esc(text)}</text>
</svg>`;

  const dataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  fallbackTileCache.set(text, dataUri);
  return dataUri;
}
