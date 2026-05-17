#!/usr/bin/env node

import 'dotenv/config';
import { readFile } from 'node:fs/promises';

const TOKENS_DB_PATH = process.env.TOKENS_DB_PATH ?? './data/tokens.json';

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

function printRows(rows) {
  for (const row of rows) {
    console.log(
      [
        `id=${row.id}`,
        `user=${row.user}`,
        `active=${row.active}`,
        `unlimited=${row.unlimited}`,
        `rate_limit=${row.rateLimit}`,
        `show_source=${row.showSource}`,
        `show_links=${row.showLinks}`,
        `show_details=${row.showDetails}`,
        `expires_at=${row.expiresAt}`,
        `created_at=${row.createdAt}`,
        `note=${row.note}`,
      ].join(' | '),
    );
  }
}

async function main() {
  const adminSecret = process.env.TOKEN_ADMIN_SECRET ?? '';
  if (!adminSecret) {
    console.error('TOKEN_ADMIN_SECRET is missing. Refusing to list tokens.');
    process.exit(1);
  }

  const usernameFilter = getArg('--user') ?? getArg('-u');

  let raw = '{}';
  try {
    raw = await readFile(TOKENS_DB_PATH, 'utf8');
  } catch {
    console.log('No token database found yet.');
    return;
  }

  let db = {};
  try {
    db = JSON.parse(raw);
  } catch {
    console.error('Invalid token database JSON.');
    process.exit(1);
  }

  const users = db?.users ?? {};
  const rows = [];

  for (const [user, entries] of Object.entries(users)) {
    if (usernameFilter && usernameFilter !== user) continue;
    if (!Array.isArray(entries)) continue;

    for (const entry of entries) {
      rows.push({
        id: entry.id ?? 'unknown',
        user,
        active: entry.active !== false ? 'yes' : 'no',
        unlimited: entry.unlimited === true ? 'yes' : 'no',
        rateLimit: entry.unlimited === true ? 'unlimited' : (entry.rate_limit_per_min ?? 'default'),
        showSource: entry.display_options?.show_playback_source === true ? 'yes' : 'no',
        showLinks: entry.display_options?.show_external_links === true ? 'yes' : 'no',
        showDetails: entry.display_options?.show_hover_details === true ? 'yes' : 'no',
        expiresAt: entry.expires_at ?? 'never',
        createdAt: entry.created_at ?? 'unknown',
        note: (entry.note ?? '').replace(/\s+/g, ' ').trim() || '-',
      });
    }
  }

  if (rows.length === 0) {
    console.log(usernameFilter ? `No tokens found for user ${usernameFilter}.` : 'No tokens found.');
    return;
  }

  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  printRows(rows);
}

await main();
