#!/usr/bin/env node
// Local dev sign-in WITHOUT sending email.
// Asks Supabase for a magic-link token (admin API) and prints a /auth/confirm URL
// you can just open in the browser. Works on any device/browser, no rate limit.
//
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/dev-login.mjs you@example.com
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/dev-login.mjs you@example.com --base https://menumapper.netlify.app
//
// Requires the service role key. Never ship that key to the browser or commit it.
import { readFileSync } from 'node:fs';

function loadEnvLocal() {
  try {
    for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  } catch {
    // rely on the environment
  }
}
loadEnvLocal();

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith('--'));
const baseIdx = args.indexOf('--base');
const base = baseIdx >= 0 ? args[baseIdx + 1] : 'http://localhost:3000';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!email) {
  console.error('Usage: SUPABASE_SERVICE_ROLE_KEY=... node scripts/dev-login.mjs <email> [--base <url>]');
  process.exit(1);
}
if (!url || !serviceKey) {
  console.error('Need NEXT_PUBLIC_SUPABASE_URL (env or .env.local) and SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const res = await fetch(`${url}/auth/v1/admin/generate_link`, {
  method: 'POST',
  headers: {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ type: 'magiclink', email }),
});

if (!res.ok) {
  console.error('generate_link failed:', res.status, await res.text());
  process.exit(1);
}

const link = await res.json();
const confirmUrl = `${base.replace(/\/$/, '')}/auth/confirm?token_hash=${link.hashed_token}&type=${link.verification_type}`;
console.log(`\nSign in as ${email}:\n\n  ${confirmUrl}\n`);
console.log('Single use, expires in 1 hour. Open it in any browser.\n');
