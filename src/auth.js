import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const TOKENS_DB_PATH = process.env.TOKENS_DB_PATH ?? './data/tokens.json';
const DB_VERSION = 1;
const ACCEPT_TOKEN_HASH = String(process.env.ACCEPT_TOKEN_HASH ?? 'true') === 'true';
const DEFAULT_RATE_LIMIT_PER_MIN = Number(process.env.DEFAULT_RATE_LIMIT_PER_MIN ?? 60);
const DEFAULT_TOKEN_TTL_DAYS = Number(process.env.DEFAULT_TOKEN_TTL_DAYS ?? 0);
const DEFAULT_DISPLAY_OPTIONS = {
  show_playback_source: false,
  show_external_links: false,
  show_hover_details: false,
};

let cached = null;
let cachedMtimeMs = -1;
let writeQueue = Promise.resolve();

function hashToken(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

function emptyDb() {
  return { version: DB_VERSION, users: {} };
}

async function ensureDb() {
  try {
    await stat(TOKENS_DB_PATH);
  } catch {
    await mkdir(path.dirname(TOKENS_DB_PATH), { recursive: true });
    await writeFile(TOKENS_DB_PATH, JSON.stringify(emptyDb(), null, 2), 'utf8');
  }
}

async function readDb() {
  await ensureDb();
  const fileStat = await stat(TOKENS_DB_PATH);

  if (cached && cachedMtimeMs === fileStat.mtimeMs) {
    return cached;
  }

  const raw = await readFile(TOKENS_DB_PATH, 'utf8');
  let parsed = null;

  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = emptyDb();
  }

  if (!parsed || typeof parsed !== 'object') {
    parsed = emptyDb();
  }
  if (!parsed.users || typeof parsed.users !== 'object') {
    parsed.users = {};
  }
  if (!parsed.version) {
    parsed.version = DB_VERSION;
  }

  cached = parsed;
  cachedMtimeMs = fileStat.mtimeMs;
  return parsed;
}

async function writeDb(db) {
  await mkdir(path.dirname(TOKENS_DB_PATH), { recursive: true });
  await writeFile(TOKENS_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  const fileStat = await stat(TOKENS_DB_PATH);
  cached = db;
  cachedMtimeMs = fileStat.mtimeMs;
}

export function buildTokenValue() {
  return `lbw_${randomBytes(24).toString('base64url')}`;
}

function toSafeNumber(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function isExpired(entry) {
  if (!entry.expires_at) return false;
  const ts = Date.parse(entry.expires_at);
  if (!Number.isFinite(ts)) return false;
  return Date.now() > ts;
}

function normalizeLegacyEntry(entry) {
  const copy = { ...entry };
  if (typeof copy.unlimited !== 'boolean') {
    copy.unlimited = false;
  }
  if (!Number.isFinite(copy.rate_limit_per_min)) {
    copy.rate_limit_per_min = DEFAULT_RATE_LIMIT_PER_MIN;
  }
  if (copy.active === false) return copy;

  if (!copy.display_options || typeof copy.display_options !== 'object') {
    copy.display_options = { ...DEFAULT_DISPLAY_OPTIONS };
  } else {
    copy.display_options = {
      ...DEFAULT_DISPLAY_OPTIONS,
      ...copy.display_options,
    };
  }

  if (isExpired(copy)) {
    copy.active = false;
    copy.revoked_at = new Date().toISOString();
    copy.revoked_reason = 'expired';
  }
  return copy;
}

async function withDbWrite(mutator) {
  const run = writeQueue.then(async () => {
    const db = await readDb();
    const result = await mutator(db);
    await writeDb(db);
    return result;
  });

  // Keep queue alive even if a write fails.
  writeQueue = run.catch(() => {});
  return run;
}

function tokenMatches(entry, token) {
  const providedHash = hashToken(token);
  const directHash = /^[a-f0-9]{64}$/i.test(token) ? token.toLowerCase() : null;
  return entry.token_hash === providedHash || (directHash !== null && entry.token_hash === directHash);
}

export async function issueToken({
  username,
  note = '',
  unlimited = false,
  rateLimitPerMin,
  expiresInDays,
  displayOptions = DEFAULT_DISPLAY_OPTIONS,
}) {
  const user = String(username ?? '').trim();
  if (!/^[\w.\-]{1,64}$/.test(user)) {
    throw new Error('Invalid username. Use 1-64 chars: letters, numbers, dot, underscore, hyphen.');
  }

  const tokenValue = buildTokenValue();
  const tokenHash = hashToken(tokenValue);

  const resolvedUnlimited = Boolean(unlimited);
  const resolvedRateLimit = resolvedUnlimited
    ? null
    : toSafeNumber(rateLimitPerMin, DEFAULT_RATE_LIMIT_PER_MIN);
  const ttlDays = toSafeNumber(
    expiresInDays,
    DEFAULT_TOKEN_TTL_DAYS,
  );
  const expiresAt = ttlDays > 0
    ? new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  await withDbWrite(async (db) => {
    const list = Array.isArray(db.users[user]) ? db.users[user] : [];
    list.push({
      id: `tok_${Date.now().toString(36)}`,
      token_hash: tokenHash,
      created_at: new Date().toISOString(),
      note: String(note ?? ''),
      active: true,
      unlimited: resolvedUnlimited,
      rate_limit_per_min: resolvedRateLimit,
      expires_at: expiresAt,
      display_options: {
        ...DEFAULT_DISPLAY_OPTIONS,
        ...displayOptions,
      },
    });
    db.users[user] = list;
  });

  return tokenValue;
}

export async function verifyUserToken(username, token) {
  const details = await getTokenDetails(username, token);
  return details.ok;
}

export async function getTokenDetails(username, token) {
  const user = String(username ?? '').trim();
  const provided = String(token ?? '').trim();

  if (!/^[\w.\-]{1,64}$/.test(user)) {
    return { ok: false, reason: 'invalid-user', user: null, tokenEntry: null };
  }
  if (!provided) {
    return { ok: false, reason: 'missing-token', user, tokenEntry: null };
  }

  const db = await readDb();
  const rawEntries = Array.isArray(db.users[user]) ? db.users[user] : [];
  const entries = rawEntries.map(normalizeLegacyEntry);
  if (entries.length === 0) {
    return { ok: false, reason: 'no-user-tokens', user, tokenEntry: null };
  }

  const providedHash = hashToken(provided);
  let matched = entries.find((entry) => entry.active !== false && entry.token_hash === providedHash);

  // Optional compatibility mode: allow passing token hash directly.
  if (!matched && ACCEPT_TOKEN_HASH && /^[a-f0-9]{64}$/i.test(provided)) {
    const lower = provided.toLowerCase();
    matched = entries.find((entry) => entry.active !== false && entry.token_hash === lower);
  }

  if (!matched) {
    return { ok: false, reason: 'no-match', user, tokenEntry: null };
  }

  if (isExpired(matched)) {
    return { ok: false, reason: 'expired', user, tokenEntry: matched };
  }

  return { ok: true, reason: 'ok', user, tokenEntry: matched };
}

export async function revokeToken({ username, token }) {
  const user = String(username ?? '').trim();
  const provided = String(token ?? '').trim();
  if (!user || !provided) {
    throw new Error('username and token are required');
  }

  return withDbWrite(async (db) => {
    const entries = Array.isArray(db.users[user]) ? db.users[user] : [];
    let found = false;
    for (const entry of entries) {
      if (tokenMatches(entry, provided) && entry.active !== false) {
        entry.active = false;
        entry.revoked_at = new Date().toISOString();
        found = true;
      }
    }

    if (found) {
      db.users[user] = entries;
    }
    return found;
  });
}

export async function rotateToken({
  username,
  oldToken,
  note = '',
  unlimited = false,
  rateLimitPerMin,
  expiresInDays,
  displayOptions = DEFAULT_DISPLAY_OPTIONS,
}) {
  const user = String(username ?? '').trim();
  const oldProvided = String(oldToken ?? '').trim();
  if (!/^[\w.\-]{1,64}$/.test(user)) {
    throw new Error('Invalid username. Use 1-64 chars: letters, numbers, dot, underscore, hyphen.');
  }
  if (!oldProvided) {
    throw new Error('oldToken is required');
  }

  const newToken = buildTokenValue();
  const newHash = hashToken(newToken);
  const resolvedUnlimited = Boolean(unlimited);
  const resolvedRateLimit = resolvedUnlimited
    ? null
    : toSafeNumber(rateLimitPerMin, DEFAULT_RATE_LIMIT_PER_MIN);
  const ttlDays = toSafeNumber(expiresInDays, DEFAULT_TOKEN_TTL_DAYS);
  const expiresAt = ttlDays > 0
    ? new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const rotated = await withDbWrite(async (db) => {
    const entries = Array.isArray(db.users[user]) ? db.users[user] : [];
    let revoked = false;

    for (const entry of entries) {
      if (tokenMatches(entry, oldProvided) && entry.active !== false) {
        entry.active = false;
        entry.revoked_at = new Date().toISOString();
        revoked = true;
      }
    }

    if (!revoked) return false;

    entries.push({
      id: `tok_${Date.now().toString(36)}`,
      token_hash: newHash,
      created_at: new Date().toISOString(),
      note: String(note ?? ''),
      active: true,
      unlimited: resolvedUnlimited,
      rate_limit_per_min: resolvedRateLimit,
      expires_at: expiresAt,
      display_options: {
        ...DEFAULT_DISPLAY_OPTIONS,
        ...displayOptions,
      },
    });

    db.users[user] = entries;
    return true;
  });

  if (!rotated) {
    throw new Error('Old token not found; rotation aborted.');
  }

  return newToken;
}
