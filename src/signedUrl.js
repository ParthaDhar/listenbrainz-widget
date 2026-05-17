import { createHmac, timingSafeEqual } from 'node:crypto';

const SIGNED_URL_SECRET = process.env.SIGNED_URL_SECRET ?? '';

function hmac(text) {
  if (!SIGNED_URL_SECRET) {
    throw new Error('SIGNED_URL_SECRET is missing');
  }
  return createHmac('sha256', SIGNED_URL_SECRET).update(text).digest('base64url');
}

function payload(routeType, username, token, exp) {
  return `${routeType}|${username}|${token}|${exp}`;
}

export function createSignedParams({ routeType, username, token, exp }) {
  const signature = hmac(payload(routeType, username, token, exp));
  return { exp: String(exp), sig: signature };
}

export function verifySignedParams({ routeType, username, token, exp, sig }) {
  if (!exp || !sig) {
    return { ok: false, reason: 'missing-sig-or-exp' };
  }

  const expNum = Number(exp);
  if (!Number.isFinite(expNum)) {
    return { ok: false, reason: 'invalid-exp' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (expNum < nowSec) {
    return { ok: false, reason: 'expired-signature' };
  }

  let expected = '';
  try {
    expected = hmac(payload(routeType, username, token, expNum));
  } catch (err) {
    return { ok: false, reason: err.message };
  }

  const left = Buffer.from(expected);
  const right = Buffer.from(String(sig));
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return { ok: false, reason: 'bad-signature' };
  }

  return { ok: true, reason: 'ok', exp: expNum };
}
