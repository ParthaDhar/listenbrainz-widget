#!/usr/bin/env node

import 'dotenv/config';
import { rotateToken } from '../src/auth.js';

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

async function main() {
  const adminSecret = process.env.TOKEN_ADMIN_SECRET ?? '';
  if (!adminSecret) {
    console.error('TOKEN_ADMIN_SECRET is missing. Refusing to rotate token.');
    process.exit(1);
  }

  const username = getArg('--user') ?? getArg('-u');
  const oldToken = getArg('--old-token') ?? getArg('-t');
  const note = getArg('--note') ?? 'rotated token';
  const unlimited = hasFlag('--unlimited') || hasFlag('-U');
  const limitArg = getArg('--limit') ?? getArg('-l');
  const expiresDaysArg = getArg('--expires-days') ?? getArg('-e');
  const showPlaybackSource = hasFlag('--show-source');
  const showExternalLinks = hasFlag('--show-links');
  const showHoverDetails = hasFlag('--show-details');

  if (!username || !oldToken) {
    console.error('Usage: npm run token:rotate -- --user <ListenBrainzUsername> --old-token <token_or_hash> [--note "text"] [--unlimited] [--limit N] [--expires-days D] [--show-source] [--show-links] [--show-details]');
    process.exit(1);
  }

  const rateLimitPerMin = limitArg !== null ? Number(limitArg) : undefined;
  const expiresInDays = expiresDaysArg !== null ? Number(expiresDaysArg) : undefined;

  try {
    const newToken = await rotateToken({
      username,
      oldToken,
      note,
      unlimited,
      rateLimitPerMin,
      expiresInDays,
      displayOptions: {
        show_playback_source: showPlaybackSource,
        show_external_links: showExternalLinks,
        show_hover_details: showHoverDetails,
      },
    });

    console.log('Token rotated successfully. Store this value securely; it will not be shown again.');
    console.log(`username: ${username}`);
    console.log(`new_token: ${newToken}`);
    console.log(`unlimited: ${unlimited ? 'yes' : 'no'}`);
    console.log(`show_playback_source: ${showPlaybackSource ? 'yes' : 'no'}`);
    console.log(`show_external_links: ${showExternalLinks ? 'yes' : 'no'}`);
    console.log(`show_hover_details: ${showHoverDetails ? 'yes' : 'no'}`);
  } catch (err) {
    console.error(`Failed to rotate token: ${err.message}`);
    process.exit(1);
  }
}

await main();
