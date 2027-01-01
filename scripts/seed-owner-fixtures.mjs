#!/usr/bin/env node
// Seeds owner-console fixtures on the sample venue so the Reports and Scans
// tabs show real cards in local tests and screenshots.
//
//   node scripts/seed-owner-fixtures.mjs
//
// Dev/staging only: uses SUPABASE_SERVICE_ROLE_KEY from .env.local. Idempotent:
// every row it creates is tagged and skipped when it already exists.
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

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !SERVICE) {
  console.error('Need NEXT_PUBLIC_SUPABASE_URL (.env.local) and SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const VENUE_SLUG = 'kora-bistro';
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' };
const write = { ...admin, Prefer: 'return=representation' };

async function api(path, init = {}) {
  const res = await fetch(`${URL_BASE}${path}`, { ...init, headers: { ...admin, ...(init.headers ?? {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function userByHandleOrEmail(email) {
  const list = await api('/auth/v1/admin/users?per_page=200');
  const user = (list.users ?? list).find((u) => u.email?.toLowerCase() === email);
  if (!user) throw new Error(`missing account ${email}: run npm run seed:test-users first`);
  return user;
}

const venues = await api(`/rest/v1/venues?slug=eq.${VENUE_SLUG}&select=id,name`);
if (!venues?.length) throw new Error('venue kora-bistro not found');
const venue = venues[0];
const owner = await userByHandleOrEmail('owner@dishlog.test');
const diner = await userByHandleOrEmail('diner@dishlog.test');

// A dish on the current published menu, for the report to reference.
const menus = await api(`/rest/v1/menus?venue_id=eq.${venue.id}&select=id`);
let dishId = null;
if (menus?.length) {
  const versions = await api(
    `/rest/v1/menu_versions?menu_id=eq.${menus[0].id}&status=eq.published&select=id&limit=1`
  );
  if (versions?.length) {
    const dishes = await api(
      `/rest/v1/dishes?menu_version_id=eq.${versions[0].id}&select=id,name&order=position.asc`
    );
    dishId = dishes.find((d) => d.name === 'Paneer Tikka')?.id ?? dishes[0]?.id ?? null;
  }
}

const DEMO_MARK = '(demo report)';
const OPEN_NOTE = `Paneer Tikka shows ₹380 on the new printed card. ${DEMO_MARK}`;
const CLOSED_NOTE = `The dessert was not on the counter at breakfast. ${DEMO_MARK}`;
const existingReports = await api(
  `/rest/v1/reports?venue_id=eq.${venue.id}&select=id,note,status,type&order=created_at.desc`
);

// Normalise notes written by the first version of this script (tagged '[seed]').
for (const report of existingReports) {
  const note = report.note ?? '';
  const wasOpen = note.startsWith('[seed] open');
  const wasClosed = note.startsWith('[seed] closed');
  if (!wasOpen && !wasClosed) continue;
  const nextNote = wasOpen ? OPEN_NOTE : CLOSED_NOTE;
  await api(`/rest/v1/reports?id=eq.${report.id}`, {
    method: 'PATCH',
    headers: admin,
    body: JSON.stringify({ note: nextNote }),
  });
  report.note = nextNote;
}

const hasReport = (type) =>
  existingReports.some((r) => (r.note ?? '').includes(DEMO_MARK) && r.type === type);
const created = [];

if (!hasReport('price')) {
  await api('/rest/v1/reports', {
    method: 'POST',
    headers: write,
    body: JSON.stringify([
      {
        venue_id: venue.id,
        dish_id: dishId,
        reporter_id: diner.id,
        type: 'price',
        note: OPEN_NOTE,
      },
    ]),
  });
  created.push('open report');
}

if (!hasReport('discontinued')) {
  await api('/rest/v1/reports', {
    method: 'POST',
    headers: write,
    body: JSON.stringify([
      {
        venue_id: venue.id,
        dish_id: null,
        reporter_id: diner.id,
        type: 'discontinued',
        note: CLOSED_NOTE,
        status: 'resolved',
        resolved_at: new Date().toISOString(),
        resolution_note: 'Confirmed with the kitchen and updated the menu.',
      },
    ]),
  });
  created.push('resolved report');
}

const existingScans = await api(`/rest/v1/scan_jobs?venue_id=eq.${venue.id}&select=id,extracted`);
if (!existingScans.some((job) => job.extracted?.provider === 'seed')) {
  await api('/rest/v1/scan_jobs', {
    method: 'POST',
    headers: write,
    body: JSON.stringify([
      {
        venue_id: venue.id,
        requested_by: owner.id,
        kind: 'owner_menu',
        status: 'needs_review',
        extracted: {
          provider: 'seed',
          items: [
            { name: 'Burnt Garlic Edamame', description: 'Sea salt, toasted garlic and lime zest.', price_minor: 31000, dietary: 'veg' },
            { name: 'Orange Espresso Tonic', description: 'Chilled tonic, double espresso, orange peel.', price_minor: 26000, dietary: 'veg' },
            { name: 'Chicken Karaage Bowl', description: 'Crispy chicken, sesame rice and mayo.', price_minor: 49000, dietary: 'nonveg' },
          ],
        },
        confidence: 0.86,
      },
    ]),
  });
  created.push('needs_review scan');
}

console.log(
  created.length ? `Seeded: ${created.join(', ')}` : 'Owner fixtures already present: nothing to do.'
);
