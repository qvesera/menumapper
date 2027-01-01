#!/usr/bin/env node
// Local smoke test: boots the production build with `next start` and checks the
// real routes. Run `npm run verify` (or at least `next build`) first.
//
//   node scripts/smoke-local.mjs
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/smoke-local.mjs   # also exercises /auth/confirm
//
// Needs .env.local (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY).
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PORT = Number(process.env.SMOKE_PORT ?? 3311);
const BASE = `http://127.0.0.1:${PORT}`;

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

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
};

const server = spawn('npx', ['next', 'start', '-p', String(PORT)], {
  cwd: new URL('..', import.meta.url),
  stdio: ['ignore', 'pipe', 'pipe'],
});

async function waitForServer(timeoutMs = 45_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function stopServer() {
  if (!server.killed) server.kill('SIGTERM');
}

try {
  const up = await waitForServer();
  check('server starts', up);
  if (!up) throw new Error('next start did not become ready');

  const health = await (await fetch(`${BASE}/api/health`)).json();
  check('health: supabase configured', health.features?.supabase === true, JSON.stringify(health.features));

  const root = await fetch(`${BASE}/`, { redirect: 'manual' });
  check('GET / redirects to /venues', root.status === 307 && (root.headers.get('location') ?? '').endsWith('/venues'), `status=${root.status}`);

  const venues = await fetch(`${BASE}/venues`);
  const venuesHtml = await venues.text();
  check('GET /venues 200', venues.status === 200);
  check('/venues renders venue data', /Kora Bistro|No venues available/.test(venuesHtml));
  check('/venues is not the setup notice', !venuesHtml.includes('Backend not configured'));
  check('no inline sw script in layout', !venuesHtml.includes('id="sw-register"'));

  const venue = await fetch(`${BASE}/venue/kora-bistro`);
  const venueHtml = await venue.text();
  check('GET /venue/kora-bistro 200', venue.status === 200);
  check('/venue renders menu', /Paneer Tikka|Menu not loaded/.test(venueHtml));

  const login = await fetch(`${BASE}/login`);
  const loginHtml = await login.text();
  check('GET /login 200', login.status === 200);
  check('/login renders form', /Email me a magic link/.test(loginHtml));
  check('/login offers password sign-in', /role="tab"[^>]*>Password</.test(loginHtml));
  check('/login offers Google', /Continue with Google/.test(loginHtml));

  const loginErr = await fetch(`${BASE}/login?error=auth&reason=code_verifier`);
  const loginErrHtml = await loginErr.text();
  check('login shows cross-browser hint', loginErrHtml.includes('different browser'));

  const table = await fetch(`${BASE}/table/ABCDEF`);
  const tableHtml = await table.text();
  check('GET /table/ABCDEF 200', table.status === 200);
  check('/table renders join form', /Shared table/.test(tableHtml));

  const confirm = await fetch(`${BASE}/auth/confirm`, { redirect: 'manual' });
  check(
    'GET /auth/confirm (no token) -> login error',
    confirm.status === 307 && (confirm.headers.get('location') ?? '').includes('reason=missing_token'),
    confirm.headers.get('location') ?? ''
  );

  const ownerHome = await fetch(`${BASE}/owner`, { redirect: 'manual' });
  check(
    'GET /owner requires sign-in',
    ownerHome.status === 307 && (ownerHome.headers.get('location') ?? '').includes('/login'),
    `status=${ownerHome.status}`
  );

  const ownerVenue = await fetch(`${BASE}/owner/kora-bistro`, { redirect: 'manual' });
  check(
    'GET /owner/[slug] requires sign-in',
    ownerVenue.status === 307 && (ownerVenue.headers.get('location') ?? '').includes('/login'),
    `status=${ownerVenue.status}`
  );

  const scanBad = await fetch(`${BASE}/api/scan/process`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scanJobId: 'nope' }),
  });
  check('POST /api/scan/process validates the id', scanBad.status === 400, `status=${scanBad.status}`);

  const scanAnon = await fetch(`${BASE}/api/scan/process`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scanJobId: '00000000-0000-4000-8000-000000000000' }),
  });
  check('POST /api/scan/process requires auth', scanAnon.status === 401, `status=${scanAnon.status}`);

  for (const path of ['/feed', '/settings', '/u/someone', '/u/someone/connections']) {
    const res = await fetch(`${BASE}${path}`, { redirect: 'manual' });
    check(
      `GET ${path} requires sign-in`,
      res.status === 307 && (res.headers.get('location') ?? '').includes('/login'),
      `status=${res.status}`
    );
  }

  // Optional: full token_hash round trip against Supabase (needs the service role key).
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceKey && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const H = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
    const email = `smoke-${Date.now()}@dishlog.test`;
    const link = await (
      await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/generate_link`, {
        method: 'POST',
        headers: H,
        body: JSON.stringify({ type: 'magiclink', email }),
      })
    ).json();
    check('generated magic-link token', Boolean(link.hashed_token));

    const res = await fetch(
      `${BASE}/auth/confirm?token_hash=${link.hashed_token}&type=${link.verification_type}`,
      { redirect: 'manual' }
    );
    const cookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    check('confirm token_hash -> /venues', res.status === 307 && (res.headers.get('location') ?? '').includes('/venues'), `status=${res.status}`);
    check('session cookie set', cookies.some((c) => c.includes('sb-') && c.includes('auth-token')));

    const cookieHeader = cookies.map((c) => c.split(';')[0]).join('; ');
    const authed = await fetch(`${BASE}/login`, { headers: { cookie: cookieHeader }, redirect: 'manual' });
    check('session cookie accepted by server', authed.status === 307, `status=${authed.status}`);

    await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users/${link.id}`, {
      method: 'DELETE',
      headers: H,
    });
  } else {
    console.log('SKIP  auth round trip (set SUPABASE_SERVICE_ROLE_KEY to enable)');
  }
} catch (err) {
  failures += 1;
  console.error('SMOKE ERROR:', err instanceof Error ? err.message : err);
} finally {
  stopServer();
}

console.log(failures === 0 ? '\nLocal smoke passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
