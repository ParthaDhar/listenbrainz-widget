#!/usr/bin/env node

import 'dotenv/config';
import { createSignedParams } from '../src/signedUrl.js';

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

async function main() {
  const username = getArg('--user') ?? getArg('-u');
  const token = getArg('--token') ?? getArg('-t');
  const route = getArg('--route') ?? 'widget';
  const ttlSec = Number(getArg('--ttl') ?? 900);
  const host = getArg('--host') ?? 'http://localhost:3000';
  const query = getArg('--query') ?? 'theme=dark&layout=default&palette=classic';

  if (!username || !token) {
    console.error('Usage: npm run url:signed -- --user <user> --token <token_or_hash> [--route widget|api] [--ttl 900] [--host https://host] [--query "k=v&..."]');
    process.exit(1);
  }
  if (!['widget', 'api'].includes(route)) {
    console.error('--route must be widget or api');
    process.exit(1);
  }
  if (!Number.isFinite(ttlSec) || ttlSec <= 0) {
    console.error('--ttl must be a positive number');
    process.exit(1);
  }

  const exp = Math.floor(Date.now() / 1000) + Math.floor(ttlSec);
  const routeType = route === 'widget' ? 'widget' : 'api';
  const signed = createSignedParams({ routeType, username, token, exp });

  const path = route === 'widget'
    ? `/widget/${encodeURIComponent(username)}/${encodeURIComponent(token)}`
    : `/api/${encodeURIComponent(username)}/now-playing/${encodeURIComponent(token)}`;

  const qs = [query, `exp=${signed.exp}`, `sig=${encodeURIComponent(signed.sig)}`]
    .filter(Boolean)
    .join('&');

  console.log(`${host}${path}?${qs}`);
}

await main();
