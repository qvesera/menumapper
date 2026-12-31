#!/usr/bin/env node
// Acceptance — manual dish requests + user-added places.
//
//   node scripts/check-manual-additions.mjs
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/check-manual-additions.mjs   # cleans up test rows
import { readFileSync } from 'node:fs';

function loadEnvLocal() {
  try {
    for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  } catch {
    // rely on env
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
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${res.status}`);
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

const venue = (await rest('/rest/v1/venues?slug=eq.kora-bistro&select=id', { token: diner.token })).body?.[0];
check('sample venue resolved', Boolean(venue));
if (!venue) process.exit(1);

// --- A. manual dish request -------------------------------------------------
const bad1 = await rpc(diner.token, 'create_dish_request', {
  p_venue_id: venue.id,
  p_name: '   ',
});
check('blank dish name rejected', !bad1.ok && /invalid_name/.test(JSON.stringify(bad1.body)));

const bad2 = await rpc(diner.token, 'create_dish_request', {
  p_venue_id: venue.id,
  p_name: 'Too Expensive',
  p_price_minor: -5,
});
check('negative price rejected', !bad2.ok && /invalid_price/.test(JSON.stringify(bad2.body)));

const bad3 = await rpc(diner.token, 'create_dish_request', {
  p_venue_id: venue.id,
  p_name: 'Weird Type',
  p_dietary: 'vegan-ish',
});
check('bad dietary rejected', !bad3.ok && /invalid_dietary/.test(JSON.stringify(bad3.body)));

const req = await rpc(diner.token, 'create_dish_request', {
  p_venue_id: venue.id,
  p_name: 'Kulcha Manual',
  p_price_minor: 6000,
  p_dietary: 'nonveg',
  p_note: 'seen on the specials board',
});
check('diner creates a manual dish request', req.ok && typeof req.body === 'string', String(req.body).slice(0, 8));
const jobId = req.body;

const job = await rest(`/rest/v1/scan_jobs?select=id,status,kind,extracted&id=eq.${jobId}`, { token: diner.token });
const jobRow = job.body?.[0];
check('request is needs_review immediately', jobRow?.status === 'needs_review', jobRow?.status);
const item = jobRow?.extracted?.items?.[0];
check('extracted item carries manual fields', item?.name === 'Kulcha Manual' && item?.price_minor === 6000 && item?.dietary === 'nonveg', JSON.stringify(item));

const approved = await rpc(owner.token, 'resolve_scan_job', { p_scan_job_id: jobId, p_status: 'approved' });
check('owner approves into draft', approved.ok && approved.body?.added_to_draft === 1, JSON.stringify(approved.body));

const stats = await rpc(owner.token, 'owner_venue_stats', { p_venue_id: venue.id });
const draftId = stats.body?.draft_version_id;
const draftDishes = await rest(`/rest/v1/dishes?select=id,name,price_minor,dietary&menu_version_id=eq.${draftId}`, { token: owner.token });
const manualDish = draftDishes.body?.find((d) => d.name === 'Kulcha Manual');
check('manual dish is in the draft with typed values', manualDish?.price_minor === 6000 && manualDish?.dietary === 'nonveg', JSON.stringify(manualDish));

// --- B. user adds a place ---------------------------------------------------
const placeName = `Acceptance Place ${Date.now()}`;
const created = await rpc(diner.token, 'create_venue', {
  p_name: placeName,
  p_area: 'Test Area',
  p_cuisine: 'Indian',
});
check('diner adds a place', created.ok && typeof created.body?.slug === 'string', JSON.stringify(created.body));
const newVenue = created.body;

const anonVenue = await rest(`/rest/v1/venues?select=id,name,slug,is_sample&slug=eq.${newVenue.slug}`);
check('new place is discoverable by anon', anonVenue.body?.[0]?.name === placeName && anonVenue.body?.[0]?.is_sample === false, JSON.stringify(anonVenue.body?.[0]));

const memberships = await rest(`/rest/v1/venue_members?select=venue_id,role,status&venue_id=eq.${newVenue.id}`, { token: diner.token });
check('creator became owner member', memberships.body?.[0]?.role === 'owner' && memberships.body?.[0]?.status === 'active', JSON.stringify(memberships.body?.[0]));

const dup = await rpc(diner.token, 'create_venue', { p_name: placeName, p_area: 'Test Area' });
check('duplicate name gets a unique slug', dup.ok && dup.body?.slug !== newVenue.slug, dup.body?.slug);

// creator can build and publish the new venue's menu
const draft = await rpc(diner.token, 'ensure_menu_draft', { p_venue_id: newVenue.id });
check('creator can start a draft for the new venue', draft.ok && typeof draft.body === 'string');
const cat = await rest('/rest/v1/categories', {
  method: 'POST',
  token: diner.token,
  body: { menu_version_id: draft.body, name: 'Specials', position: 1 },
  prefer: 'return=representation',
});
check('creator adds a category', cat.body?.[0]?.id != null);
await rest('/rest/v1/dishes', {
  method: 'POST',
  token: diner.token,
  body: {
    menu_version_id: draft.body,
    category_id: cat.body?.[0]?.id ?? null,
    name: 'House Chai',
    description: 'Added by the place creator',
    price_minor: 3000,
    dietary: 'veg',
    available: true,
    position: 1,
    source: 'venue',
  },
});
const pub = await rpc(diner.token, 'publish_menu_version', { p_menu_version_id: draft.body });
check('creator publishes the new venue menu', pub.ok && pub.body?.status === 'published', JSON.stringify(pub.body));

const anonDish = await rest(`/rest/v1/dishes?select=name&menu_version_id=eq.${draft.body}`);
check('anon sees the published dish', anonDish.body?.some((d) => d.name === 'House Chai'));

// another account cannot manage this venue
const foreign = await rpc(owner.token, 'ensure_menu_draft', { p_venue_id: newVenue.id });
check('non-member owner cannot edit the new venue', !foreign.ok && /not_venue_member/.test(JSON.stringify(foreign.body)));

// --- cleanup ----------------------------------------------------------------
if (manualDish?.id) {
  await rest(`/rest/v1/dishes?id=eq.${manualDish.id}`, { method: 'DELETE', token: owner.token });
}
if (SERVICE) {
  const H = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
  await fetch(`${BASE}/rest/v1/scan_jobs?id=eq.${jobId}`, { method: 'DELETE', headers: H });
  await fetch(`${BASE}/rest/v1/venues?id=eq.${newVenue.id}`, { method: 'DELETE', headers: H });
  if (dup.body?.id) await fetch(`${BASE}/rest/v1/venues?id=eq.${dup.body.id}`, { method: 'DELETE', headers: H });
  console.log('cleaned up test job + places');
}

console.log(fails === 0 ? '\nAll manual-additions checks passed.' : `\n${fails} check(s) failed.`);
process.exit(fails === 0 ? 0 : 1);

