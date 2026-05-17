const windowHits = new Map();

function minuteBucket(ts) {
  return Math.floor(ts / 60000);
}

function cleanupOldBuckets(activeBucket) {
  for (const [key] of windowHits) {
    const parts = key.split(':');
    const bucket = Number(parts[parts.length - 1]);
    if (bucket < activeBucket - 2) {
      windowHits.delete(key);
    }
  }
}

/**
 * Applies token-based per-minute rate limiting.
 *
 * @param {object} params
 * @param {object|null} params.tokenEntry
 * @param {string} params.ip
 * @param {number|null} params.defaultLimit
 * @returns {{allowed: boolean, retryAfterSec: number, remaining: number|null, limit: number|null}}
 */
export function checkRateLimit({ tokenEntry, ip, defaultLimit = 60 }) {
  if (!tokenEntry) {
    return { allowed: false, retryAfterSec: 60, remaining: 0, limit: defaultLimit };
  }

  if (tokenEntry.unlimited === true) {
    return { allowed: true, retryAfterSec: 0, remaining: null, limit: null };
  }

  const limit = Number.isFinite(tokenEntry.rate_limit_per_min)
    ? tokenEntry.rate_limit_per_min
    : defaultLimit;

  if (!Number.isFinite(limit) || limit <= 0) {
    return { allowed: false, retryAfterSec: 60, remaining: 0, limit: 0 };
  }

  const now = Date.now();
  const bucket = minuteBucket(now);
  cleanupOldBuckets(bucket);

  const key = `${tokenEntry.id || 'token'}:${ip || 'unknown'}:${bucket}`;
  const hits = (windowHits.get(key) ?? 0) + 1;
  windowHits.set(key, hits);

  if (hits > limit) {
    const msToNextBucket = 60000 - (now % 60000);
    return {
      allowed: false,
      retryAfterSec: Math.ceil(msToNextBucket / 1000),
      remaining: 0,
      limit,
    };
  }

  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(limit - hits, 0),
    limit,
  };
}