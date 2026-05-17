#!/usr/bin/env node

import 'dotenv/config';
import { revokeToken } from '../src/auth.js';

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

async function main() {
  const adminSecret = process.env.TOKEN_ADMIN_SECRET ?? '';
  if (!adminSecret) {
    console.error('TOKEN_ADMIN_SECRET is missing. Refusing to revoke token.');
    process.exit(1);
  }

  const username = getArg('--user') ?? getArg('-u');
  const token = getArg('--token') ?? getArg('-t');

  if (!username || !token) {
    console.error('Usage: npm run token:revoke -- --user <ListenBrainzUsername> --token <token>');
    process.exit(1);
  }

  try {
    const ok = await revokeToken({ username, token });
    if (!ok) {
      console.error('Token not found or already revoked.');
      process.exit(2);
    }
    console.log('Token revoked successfully.');
  } catch (err) {
    console.error(`Failed to revoke token: ${err.message}`);
    process.exit(1);
  }
}

await main();
