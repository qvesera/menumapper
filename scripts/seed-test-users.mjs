#!/usr/bin/env node
// Seeds confirmed test accounts in Supabase and prints ready-to-open sign-in links,
// so nobody has to burn the magic-link email rate limit while testing.
//
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed-test-users.mjs
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed-test-users.mjs --base https://menumapper.netlify.app
//
// Dev/staging only — it uses the service role key and creates rows in the project
// that .env.local points at. Never run it against a project with real users.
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
const baseIdx = args.indexOf('--base');
const BASE = (baseIdx >= 0 ? args[baseIdx + 1] : 'http://localhost:3000').replace(/\/$/, '');

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !SERVICE) {
  console.error('Need NEXT_PUBLIC_SUPABASE_URL (.env.local) and SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const VENUE_SLUG = 'kora-bistro';

const admin = {
  apikey: SERVICE,
  Authorization: `Bearer ${SERVICE}`,
  'Content-Type': 'application/json',
};
const rest = { ...admin, Prefer: 'resolution=merge-duplicates,return=representation' };

async function api(path, init = {}) {
  const res = await fetch(`${URL_BASE}${path}`, { ...init, headers: { ...admin, ...(init.headers ?? {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function findUser(email) {
  const list = await api(`/auth/v1/admin/users?per_page=200`);
  return (list.users ?? list).find((u) => u.email?.toLowerCase() === email.toLowerCase()) ?? null;
}

async function upsertUser({ email, password, displayName }) {
  const existing = await findUser(email);
  if (existing) {
    await api(`/auth/v1/admin/users/${existing.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        password,
        email_confirm: true,
        user_metadata: { full_name: displayName },
      }),
    });
    return { id: existing.id, created: false };
  }
  const created = await api(`/auth/v1/admin/users`, {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: displayName },
    }),
  });
  return { id: created.id, created: true };
}

async function upsertProfile(id, displayName) {
  // handle is NOT NULL and checked on the proposed row even for upserts —
  // mirror the trigger's deterministic default.
  const handle = `u${id.replace(/-/g, '').slice(0, 10)}`;
  await api(`/rest/v1/profiles`, {
    method: 'POST',
    headers: rest,
    body: JSON.stringify([{ id, display_name: displayName, handle }]),
  });
}

async function venueBySlug(slug) {
  const rows = await api(`/rest/v1/venues?slug=eq.${slug}&select=id,name`);
  if (!rows?.length) throw new Error(`venue ${slug} not found — push migrations first`);
  return rows[0];
}

async function upsertMembership(venueId, userId, role) {
  await api(`/rest/v1/venue_members`, {
    method: 'POST',
    headers: rest,
    body: JSON.stringify([{ venue_id: venueId, user_id: userId, role, status: 'active' }]),
  });
}

async function upsertLogs(userId, venueId) {
  // Logs reference dish ids of a specific menu version; pick the currently
  // published one so the "tried" marks line up with what diners see.
  const menuRows = await api(`/rest/v1/menus?select=id&venue_id=eq.${venueId}`);
  const menuId = menuRows?.[0]?.id;
  if (!menuId) return;
  const versions = await api(
    `/rest/v1/menu_versions?select=id&status=eq.published&menu_id=eq.${menuId}&limit=1`
  );
  const versionId = versions?.[0]?.id;
  if (!versionId) {
    console.warn('  (no published menu version — skipping seeded logs)');
    return;
  }

  const dishes = await api(
    `/rest/v1/dishes?select=id,name,venue_dish_id&menu_version_id=eq.${versionId}&order=position.asc`
  );
  const byName = new Map(dishes.map((d) => [d.name, d]));
  const rows = ['Paneer Tikka', 'Dal Makhani'].length
    ? [
        {
          user_id: userId,
          venue_id: venueId,
          dish_id: byName.get('Paneer Tikka')?.id ?? null,
          venue_dish_id: byName.get('Paneer Tikka')?.venue_dish_id ?? null,
          rating: 5,
          tags: ['Must Reorder'],
          note: 'Smoky and soft — best starter here.',
          source: 'manual',
        },
        {
          user_id: userId,
          venue_id: venueId,
          dish_id: byName.get('Dal Makhani')?.id ?? null,
          venue_dish_id: byName.get('Dal Makhani')?.venue_dish_id ?? null,
          rating: 4,
          tags: ['Great Value'],
          note: 'Rich but a touch heavy.',
          source: 'manual',
        },
      ].filter((r) => r.venue_dish_id)
    : [];
  if (rows.length === 0) return;

  // Logs key on the stable venue_dish id; drop anything not on the current menu.
  const validVd = new Set(dishes.map((d) => d.venue_dish_id).filter(Boolean));
  const existing = await api(`/rest/v1/user_dish_logs?select=id,venue_dish_id&user_id=eq.${userId}`);
  const stale = existing.filter((l) => !validVd.has(l.venue_dish_id));
  for (const row of stale) {
    await api(`/rest/v1/user_dish_logs?id=eq.${row.id}`, { method: 'DELETE' });
  }

  await api(`/rest/v1/user_dish_logs?on_conflict=user_id,venue_dish_id`, {
    method: 'POST',
    headers: { ...rest, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  });
}

async function loginLink(email) {
  const link = await api(`/auth/v1/admin/generate_link`, {
    method: 'POST',
    body: JSON.stringify({ type: 'magiclink', email }),
  });
  return `${BASE}/auth/confirm?token_hash=${link.hashed_token}&type=${link.verification_type}`;
}

const SPEC = [
  { email: 'diner@dishlog.test', password: 'TestDiner123!', displayName: 'Test Diner', role: null, logs: true },
  { email: 'diner2@dishlog.test', password: 'TestDiner2!', displayName: 'Test Diner Two', role: null, logs: false },
  { email: 'owner@dishlog.test', password: 'TestOwner123!', displayName: 'Test Owner', role: 'owner', logs: false },
  { email: 'manager@dishlog.test', password: 'TestManager123!', displayName: 'Test Manager', role: 'manager', logs: false },
];

const venue = await venueBySlug(VENUE_SLUG);
const summary = [];

for (const spec of SPEC) {
  const { id, created } = await upsertUser(spec);
  await upsertProfile(id, spec.displayName);
  if (spec.role) await upsertMembership(venue.id, id, spec.role);
  if (spec.logs) await upsertLogs(id, venue.id);
  summary.push({
    email: spec.email,
    password: spec.password,
    role: spec.role ?? 'diner',
    created,
    link: await loginLink(spec.email),
  });
}

console.log(`\nSeeded ${summary.length} test users at ${venue.name} (${BASE}):\n`);
for (const u of summary) {
  console.log(`${u.email}  [${u.role}]${u.created ? '  (new)' : ''}`);
  console.log(`  password: ${u.password}`);
  console.log(`  sign in : ${u.link}`);
  console.log('');
}
console.log('Links are single-use and expire in 1 hour. Re-run the script for fresh ones.\n');
