#!/usr/bin/env node
// Phase 4 acceptance — owner console flow against the linked Supabase project.
//
//   node scripts/check-owner-console.mjs
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/check-owner-console.mjs   # also cleans up test rows
//
// Needs the seeded test users (npm run seed:test-users): owner@dishlog.test / diner@dishlog.test.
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

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!BASE || !ANON) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY');
  process.exit(1);
}

let fails = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails += 1;
};

async function signIn(email, password) {
  const res = await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${res.status} ${await res.text()}`);
  const j = await res.json();
  return { token: j.access_token, uid: j.user.id };
}

async function rest(path, { method = 'GET', token = ANON, body, prefer } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { ok: res.ok, status: res.status, body: parsed };
}

const rpc = (token, fn, args) => rest(`/rest/v1/rpc/${fn}`, { method: 'POST', token, body: args });

const owner = await signIn('owner@dishlog.test', 'TestOwner123!');
const diner = await signIn('diner@dishlog.test', 'TestDiner123!');

// --- venue + baseline stats -------------------------------------------------
const venueRes = await rest('/rest/v1/venues?slug=eq.kora-bistro&select=id,name', { token: owner.token });
const venue = venueRes.body?.[0];
check('owner sees venue', Boolean(venue), venue?.name);
if (!venue) process.exit(1);

const stats0 = await rpc(owner.token, 'owner_venue_stats', { p_venue_id: venue.id });
check(
  'owner_venue_stats works for owner',
  stats0.ok && typeof stats0.body.published_dishes === 'number',
  `published=${stats0.body?.published_dishes}`
);

const dinerStats = await rpc(diner.token, 'owner_venue_stats', { p_venue_id: venue.id });
check(
  'diner cannot read owner stats',
  !dinerStats.ok || /not_venue_member|permission denied/i.test(JSON.stringify(dinerStats.body))
);

// --- draft flow -------------------------------------------------------------
const draftRes = await rpc(owner.token, 'ensure_menu_draft', { p_venue_id: venue.id });
check(
  'ensure_menu_draft returns an id',
  draftRes.ok && typeof draftRes.body === 'string',
  String(draftRes.body).slice(0, 8)
);
const draftId = draftRes.body;

const draftDishes = await rest(
  `/rest/v1/dishes?menu_version_id=eq.${draftId}&select=id,name,price_minor`,
  { token: owner.token }
);
check('draft cloned the published dishes', draftDishes.body?.length === 9, `${draftDishes.body?.length}`);

const paneer = draftDishes.body?.find((d) => d.name === 'Paneer Tikka');
const originalPrice = paneer?.price_minor;
check('paneer in draft at 32000', originalPrice === 32000, String(originalPrice));

// diner cannot touch draft dishes (RLS)
const dinerPatch = await rest(`/rest/v1/dishes?id=eq.${paneer.id}`, {
  method: 'PATCH',
  token: diner.token,
  body: { price_minor: 1 },
  prefer: 'return=representation',
});
check('diner cannot edit a dish', (dinerPatch.body?.length ?? 0) === 0, `updated=${dinerPatch.body?.length ?? 0}`);

// owner edits the draft price
const ownerPatch = await rest(`/rest/v1/dishes?id=eq.${paneer.id}`, {
  method: 'PATCH',
  token: owner.token,
  body: { price_minor: 32500 },
  prefer: 'return=representation',
});
check(
  'owner edits draft price',
  ownerPatch.body?.[0]?.price_minor === 32500,
  String(ownerPatch.body?.[0]?.price_minor)
);

// owner adds then removes a temporary dish
const addedDish = await rest('/rest/v1/dishes', {
  method: 'POST',
  token: owner.token,
  body: {
    menu_version_id: draftId,
    name: 'Owner Console Test Dish',
    description: 'temp',
    price_minor: 9900,
    dietary: 'veg',
    available: true,
    position: 99,
    source: 'venue',
  },
  prefer: 'return=representation',
});
check('owner adds a draft dish', addedDish.body?.[0]?.id != null, addedDish.body?.[0]?.name);
const tempDishId = addedDish.body?.[0]?.id;
if (tempDishId) {
  const delDish = await rest(`/rest/v1/dishes?id=eq.${tempDishId}`, { method: 'DELETE', token: owner.token });
  check('owner deletes a draft dish', delDish.ok, `status=${delDish.status}`);
}

// --- publish ----------------------------------------------------------------
const publish = await rpc(owner.token, 'publish_menu_version', { p_menu_version_id: draftId });
check('publish_menu_version', publish.ok && publish.body?.status === 'published', JSON.stringify(publish.body));

const versions = await rest('/rest/v1/menu_versions?select=id,status,version&order=version.desc&limit=5', {
  token: owner.token,
});
const publishedNow = versions.body?.find((v) => v.status === 'published');
check('exactly one published version', versions.body?.filter((v) => v.status === 'published').length === 1);
check('new draft became the published one', publishedNow?.id === draftId, `v${publishedNow?.version}`);

const anonDishes = await rest(`/rest/v1/dishes?menu_version_id=eq.${publishedNow.id}&select=name,price_minor`);
const anonPaneer = anonDishes.body?.find((d) => d.name === 'Paneer Tikka');
check('anon sees the new price', anonPaneer?.price_minor === 32500, String(anonPaneer?.price_minor));

const dinerPublish = await rpc(diner.token, 'publish_menu_version', { p_menu_version_id: draftId });
check(
  'diner cannot publish',
  !dinerPublish.ok || /not_venue_member|not_a_draft|permission denied/i.test(JSON.stringify(dinerPublish.body))
);

// --- report queue -----------------------------------------------------------
const reportRes = await rest('/rest/v1/reports', {
  method: 'POST',
  token: diner.token,
  body: {
    venue_id: venue.id,
    dish_id: anonPaneer ? undefined : null,
    reporter_id: diner.uid,
    type: 'price',
    note: 'Owner console acceptance test',
  },
  prefer: 'return=representation',
});
check('diner files a report', reportRes.body?.[0]?.id != null, reportRes.status === 201 ? 'created' : String(reportRes.status));
const reportId = reportRes.body?.[0]?.id;

const resolved = await rpc(owner.token, 'resolve_report', {
  p_report_id: reportId,
  p_status: 'resolved',
  p_note: 'Checked — fixed in the new menu version',
});
check('owner resolves the report', resolved.ok && resolved.body?.status === 'resolved', JSON.stringify(resolved.body));

const dinerResolve = await rpc(diner.token, 'resolve_report', { p_report_id: reportId, p_status: 'dismissed' });
check('diner cannot resolve reports', !dinerResolve.ok || /not_venue_member|permission denied/i.test(JSON.stringify(dinerResolve.body)));

// --- scan intake + stats ----------------------------------------------------
const scansBefore = (await rpc(owner.token, 'owner_venue_stats', { p_venue_id: venue.id })).body?.pending_scans ?? 0;
const scanId = await rpc(owner.token, 'request_owner_scan', { p_venue_id: venue.id, p_note: 'acceptance test' });
check('owner queues a scan request', scanId.ok && typeof scanId.body === 'string');
const scansAfter = (await rpc(owner.token, 'owner_venue_stats', { p_venue_id: venue.id })).body?.pending_scans ?? 0;
check('pending_scans incremented', scansAfter === scansBefore + 1, `${scansBefore} -> ${scansAfter}`);

const dinerScan = await rpc(diner.token, 'request_owner_scan', { p_venue_id: venue.id, p_note: 'nope' });
check('diner cannot queue scans', !dinerScan.ok || /not_venue_member|permission denied/i.test(JSON.stringify(dinerScan.body)));

// --- cleanup: revert the price via a new draft + publish --------------------
const revertDraft = await rpc(owner.token, 'ensure_menu_draft', { p_venue_id: venue.id });
const revertId = revertDraft.body;
const revertDishes = await rest(`/rest/v1/dishes?menu_version_id=eq.${revertId}&select=id,name`, {
  token: owner.token,
});
const revertPaneer = revertDishes.body?.find((d) => d.name === 'Paneer Tikka');
if (revertPaneer) {
  await rest(`/rest/v1/dishes?id=eq.${revertPaneer.id}`, {
    method: 'PATCH',
    token: owner.token,
    body: { price_minor: originalPrice },
  });
  await rpc(owner.token, 'publish_menu_version', { p_menu_version_id: revertId });
}
const finalDishes = await rest('/rest/v1/dishes?select=name,price_minor,menu_version_id');
const publishedFinal = (await rest('/rest/v1/menu_versions?select=id&status=eq.published')).body?.[0]?.id;
const finalPaneer = finalDishes.body?.find(
  (d) => d.name === 'Paneer Tikka' && d.menu_version_id === publishedFinal
);
check('price reverted after test', finalPaneer?.price_minor === originalPrice, String(finalPaneer?.price_minor));

if (SERVICE && reportId) {
  const H = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
  await fetch(`${BASE}/rest/v1/reports?id=eq.${reportId}`, { method: 'DELETE', headers: H });
  if (scanId.body) await fetch(`${BASE}/rest/v1/scan_jobs?id=eq.${scanId.body}`, { method: 'DELETE', headers: H });
  console.log('cleaned up test report + scan job');
}

console.log(fails === 0 ? '\nAll owner-console checks passed.' : `\n${fails} check(s) failed.`);
process.exit(fails === 0 ? 0 : 1);


