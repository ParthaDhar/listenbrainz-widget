/**
 * ListenBrainz API client
 * Handles playing-now and recent listens with in-memory caching.
 */

import { Agent } from 'undici';

const LB_BASE = 'https://api.listenbrainz.org';

const USER_AGENT =
  process.env.USER_AGENT ?? 'lb-widget/1.0 (https://github.com/parthadhar/listenbrainz-widget)';
const FORCE_IPV4 = String(process.env.FORCE_IPV4 ?? 'true') === 'true';
const LB_TIMEOUT_MS = Number(process.env.LB_TIMEOUT_MS ?? 8000);

const CACHE_NOW_MS = Number(process.env.CACHE_NOW_SEC ?? 30) * 1000;
const CACHE_RECENT_MS = Number(process.env.CACHE_RECENT_SEC ?? 300) * 1000;

// native fetch uses undici internally; the `agent` option is ignored.
// Use `dispatcher` with an undici Agent to actually enforce IPv4.
const fetchDispatcher = FORCE_IPV4
  ? new Agent({ connect: { family: 4 } })
  : undefined;

/** Simple in-memory cache: key → { value, expiresAt } */
const cache = new Map();

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  // Move to end for LRU ordering
  cache.delete(key);
  cache.set(key, entry);
  return entry.value;
}

const MAX_LB_CACHE_SIZE = Number(process.env.MAX_LB_CACHE_SIZE ?? 500);

function cacheSet(key, value, ttlMs) {
  if (cache.size >= MAX_LB_CACHE_SIZE) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

/**
 * Fetch JSON from ListenBrainz, with caching.
 * @param {string} path   - API path (e.g. "/1/user/foo/playing-now")
 * @param {number} ttlMs  - Cache TTL in milliseconds
 */
async function lb(path, ttlMs) {
  const cached = cacheGet(path);
  if (cached !== null) return cached;

  let res;
  try {
    res = await fetch(`${LB_BASE}${path}`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(LB_TIMEOUT_MS),
      dispatcher: fetchDispatcher,
    });
  } catch (err) {
    const code = err?.code || err?.cause?.code || 'UNKNOWN';
    throw new Error(`ListenBrainz transport error (${code}) for ${path}`);
  }

  if (!res.ok) {
    throw new Error(`ListenBrainz API ${res.status}: ${path}`);
  }

  const json = await res.json();
  cacheSet(path, json, ttlMs);
  return json;
}

/**
 * Normalise a raw listen object into a consistent shape.
 * @param {object} raw - A single listen from the API payload
 */
function normaliseListen(raw) {
  const meta = raw.track_metadata ?? {};
  const mapping = meta.mbid_mapping ?? {};
  const additional = meta.additional_info ?? {};

  return {
    track_name: mapping.recording_name ?? meta.track_name ?? 'Unknown track',
    artist_name: meta.artist_name ?? 'Unknown artist',
    release_name: meta.release_name ?? null,
    caa_release_mbid: mapping.caa_release_mbid ?? null,
    release_mbid: mapping.release_mbid ?? null,
    release_group_mbid: mapping.release_group_mbid ?? null,
    recording_mbid: mapping.recording_mbid ?? null,
    thumbnail_url:
      additional.release_artwork_url
      ?? additional.artwork_url
      ?? additional.thumbnail
      ?? null,
    caa_id: mapping.caa_id ?? null,
    duration_ms: additional.duration_ms ?? (additional.duration ? additional.duration * 1000 : null),
    origin_url: additional.origin_url ?? null,
    music_service_name: additional.music_service_name ?? additional.music_service ?? null,
    media_player: additional.media_player ?? null,
    submission_client: additional.submission_client ?? null,
    listened_at: raw.listened_at ?? null,
  };
}

/**
 * Get the currently playing track for a user.
 * Returns { is_playing: true, track: {...} } or { is_playing: false, track: null }.
 *
 * @param {string} username
 */
export async function getPlayingNow(username) {
  const data = await lb(
    `/1/user/${encodeURIComponent(username)}/playing-now`,
    CACHE_NOW_MS,
  );

  const listens = data?.payload?.listens ?? [];
  if (listens.length === 0) {
    return { is_playing: false, track: null };
  }

  return { is_playing: true, track: normaliseListen(listens[0]) };
}

/**
 * Get the N most recent listens for a user.
 * Returns an array of normalised listen objects (may be empty).
 *
 * @param {string} username
 * @param {number} count   - 1–100
 */
export async function getRecentListens(username, count = 5) {
  const safeCount = Math.min(Math.max(Number(count) || 5, 1), 100);
  const data = await lb(
    `/1/user/${encodeURIComponent(username)}/listens?count=${safeCount}`,
    CACHE_RECENT_MS,
  );

  const listens = data?.payload?.listens ?? [];
  return listens.map(normaliseListen);
}

/**
 * Convenience: return playing-now if active, otherwise the most recent listen.
 * Also returns the is_playing flag.
 *
 * @param {string} username
 * @returns {{ is_playing: boolean, track: object|null }}
 */
export async function getCurrentTrack(username) {
  try {
    const now = await getPlayingNow(username);
    if (now.is_playing) return now;
  } catch {
    // Fall through to recent-listens fallback when playing-now is unreachable.
  }

  const recent = await getRecentListens(username, 1);
  return { is_playing: false, track: recent[0] ?? null };
}

/**
 * Basic upstream diagnostic for ListenBrainz connectivity.
 * A 200/404 response means upstream is reachable.
 *
 * @param {string} username
 * @returns {Promise<{ok:boolean,status:number|null,error:string|null}>}
 */
export async function diagnoseUpstream(username = 'listenbrainz') {
  const path = `/1/user/${encodeURIComponent(username)}/playing-now`;

  try {
    const res = await fetch(`${LB_BASE}${path}`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(LB_TIMEOUT_MS),
      dispatcher: fetchDispatcher,
    });

    if (res.status === 200 || res.status === 404) {
      return { ok: true, status: res.status, error: null };
    }

    return { ok: false, status: res.status, error: `Unexpected status ${res.status}` };
  } catch (err) {
    const code = err?.code || err?.cause?.code || 'UNKNOWN';
    return { ok: false, status: null, error: `Transport error ${code}` };
  }
}
