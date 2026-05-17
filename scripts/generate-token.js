#!/usr/bin/env node

import 'dotenv/config';
import { issueToken } from '../src/auth.js';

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
    console.error('TOKEN_ADMIN_SECRET is missing. Refusing to generate token.');
    process.exit(1);
  }

  const username = getArg('--user') ?? getArg('-u');
  const note = getArg('--note') ?? '';
  const unlimited = hasFlag('--unlimited') || hasFlag('-U');
  const limitArg = getArg('--limit') ?? getArg('-l');
  const expiresDaysArg = getArg('--expires-days') ?? getArg('-e');
  const showPlaybackSource = hasFlag('--show-source');
  const showExternalLinks = hasFlag('--show-links');
  const showHoverDetails = hasFlag('--show-details');

  if (!username) {
    console.error('Usage: npm run token:generate -- --user <ListenBrainzUsername> [--note "text"] [--unlimited] [--limit 120] [--expires-days 30] [--show-source] [--show-links] [--show-details]');
    process.exit(1);
  }

  const rateLimitPerMin = limitArg !== null ? Number(limitArg) : undefined;
  const expiresInDays = expiresDaysArg !== null ? Number(expiresDaysArg) : undefined;

  try {
    const token = await issueToken({
      username,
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
    console.log('Token created successfully. Store this value securely; it will not be shown again.');
    console.log(`username: ${username}`);
    console.log(`token: ${token}`);
    console.log(`unlimited: ${unlimited ? 'yes' : 'no'}`);
    if (!unlimited && Number.isFinite(rateLimitPerMin)) {
      console.log(`rate_limit_per_min: ${rateLimitPerMin}`);
    }
    if (Number.isFinite(expiresInDays) && expiresInDays > 0) {
      console.log(`expires_in_days: ${expiresInDays}`);
    }
    console.log(`show_playback_source: ${showPlaybackSource ? 'yes' : 'no'}`);
    console.log(`show_external_links: ${showExternalLinks ? 'yes' : 'no'}`);
    console.log(`show_hover_details: ${showHoverDetails ? 'yes' : 'no'}`);
    console.log('widget URL pattern:');
    console.log(`/widget/<username>/<token>?theme=dark&layout=default&palette=classic`);
  } catch (err) {
    console.error(`Failed to generate token: ${err.message}`);
    process.exit(1);
  }
}

await main();
