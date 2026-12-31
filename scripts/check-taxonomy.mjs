#!/usr/bin/env node
// Acceptance — taxonomy (place kinds, cuisines, price bands, dish categories).
//
//   node scripts/check-taxonomy.mjs
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/check-taxonomy.mjs   # cleans up test rows
//
// Needs seeded users (npm run seed:test-users) and the linked project.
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
  return (await res.json()).access_token;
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

// --- 1. TS lists match DB seeds ---------------------------------------------
const tsSource = readFileSync(new URL('../lib/taxonomy.ts', import.meta.url), 'utf8');
const tsSlugs = (name) => {
  const block = tsSource.match(new RegExp(`export const ${name}:[\\s\\S]*?= \\[([\\s\\S]*?)\\];`));
  return block ? [...block[1].matchAll(/slug: '([^']+)'/g)].map((m) => m[1]) : [];
};
const dbSlugs = async (table) =>
  ((await rest(`/rest/v1/${table}?select=slug&order=position.asc`)).body ?? []).map((r) => r.slug);

for (const [name, table] of [
  ['VENUE_KINDS', 'venue_kinds'],
  ['CUISINES', 'cuisines'],
  ['DISH_CATEGORIES', 'dish_categories'],
  ['PRICE_BANDS', 'price_bands'],
]) {
  if (table === 'price_bands') {
    check('PRICE_BANDS list present in TS', tsSlugs(name).length === 3, tsSlugs(name).join(','));
    continue;
  }
  const fromDb = await dbSlugs(table);
  const fromTs = tsSlugs(name);
  check(
    `${name} matches DB seed`,
    fromDb.length > 0 && fromDb.length === fromTs.length && fromDb.every((s, i) => s === fromTs[i]),
    `db=${fromDb.length} ts=${fromTs.length}`
  );
}

const lookupWrite = await rest('/rest/v1/venue_kinds', {
  method: 'POST',
  token: await signIn('diner@dishlog.test', 'TestDiner123!'),
  body: { slug: 'hacked', label: 'Hacked' },
});
check('lookup tables are read-only for users', lookupWrite.status === 401 || lookupWrite.status === 403, `status=${lookupWrite.status}`);

const venue = (await rest('/rest/v1/venues?slug=eq.kora-bistro&select=id,kind_slug,city')).body?.[0];
check('sample venue backfilled', venue?.kind_slug === 'restaurant' && venue?.city === 'Pune', JSON.stringify(venue));
const koraCuisines = await rest(`/rest/v1/venue_cuisines?venue_id=eq.${venue.id}&select=cuisine_slug`);
check('sample venue cuisine backfilled', (koraCuisines.body ?? []).some((c) => c.cuisine_slug === 'indian'));

const diner = await signIn('diner@dishlog.test', 'TestDiner123!');
const owner = await signIn('owner@dishlog.test', 'TestOwner123!');

// --- 2. create_venue taxonomy validation ------------------------------------
const badKind = await rpc(diner, 'create_venue', { p_name: 'Tax Bad Kind', p_kind: 'spaceship' });
check('invalid kind rejected', !badKind.ok && /invalid_kind/.test(JSON.stringify(badKind.body)));
const badCuisine = await rpc(diner, 'create_venue', {
  p_name: 'Tax Bad Cuisine',
  p_cuisines: ['martian'],
});
check('invalid cuisine rejected', !badCuisine.ok && /invalid_cuisine/.test(JSON.stringify(badCuisine.body)));
const tooMany = await rpc(diner, 'create_venue', {
  p_name: 'Tax Too Many',
  p_cuisines: ['indian', 'chinese', 'italian', 'mexican'],
});
check('more than 3 cuisines rejected', !tooMany.ok && /too_many_cuisines/.test(JSON.stringify(tooMany.body)));
const badBand = await rpc(diner, 'create_venue', { p_name: 'Tax Bad Band', p_price_band: 'luxury' });
check('invalid price band rejected', !badBand.ok && /invalid_price_band/.test(JSON.stringify(badBand.body)));

const place = await rpc(diner, 'create_venue', {
  p_name: `Taxonomy Place ${Date.now()}`,
  p_area: 'Bandra',
  p_city: 'Mumbai',
  p_kind: 'cafe',
  p_cuisines: ['italian', 'continental'],
  p_price_band: 'mid',
});
check('place created with taxonomy', place.ok && place.body?.id, JSON.stringify(place.body));
const newVenue = place.body;

const venueRow = (
  await rest(`/rest/v1/venues?id=eq.${newVenue.id}&select=kind_slug,city,price_band,created_by`)
).body?.[0];
check(
  'venue stores kind, city, price band',
  venueRow?.kind_slug === 'cafe' && venueRow?.city === 'Mumbai' && venueRow?.price_band === 'mid',
  JSON.stringify(venueRow)
);
const cuisines = (
  await rest(`/rest/v1/venue_cuisines?venue_id=eq.${newVenue.id}&select=cuisine_slug`)
).body ?? [];
check('venue cuisines stored', cuisines.length === 2, cuisines.map((c) => c.cuisine_slug).join(','));
const anonVenue = (
  await rest(`/rest/v1/venues?slug=eq.${newVenue.slug}&select=name,kind_slug,venue_cuisines(cuisine_slug)`)
).body?.[0];
check(
  'anon sees kind + cuisines via embed',
  anonVenue?.kind_slug === 'cafe' && (anonVenue?.venue_cuisines ?? []).length === 2
);

// --- 3. propose_dish category ------------------------------------------------
const badCat = await rpc(diner, 'propose_dish', {
  p_venue_id: newVenue.id,
  p_name: 'Bad Cat Dish',
  p_category: 'space_food',
});
check('invalid dish category rejected', !badCat.ok && /invalid_category/.test(JSON.stringify(badCat.body)));

const proposal = await rpc(diner, 'propose_dish', {
  p_venue_id: newVenue.id,
  p_name: 'Tiramisu',
  p_price_minor: 25000,
  p_dietary: 'veg',
  p_category: 'desserts',
});
check('proposal stores category', proposal.ok && proposal.body?.id, JSON.stringify(proposal.body));
const proposalRow = (
  await rest(`/rest/v1/dish_proposals?id=eq.${proposal.body.id}&select=category_slug,status`)
).body?.[0];
check('proposal category persisted', proposalRow?.category_slug === 'desserts', JSON.stringify(proposalRow));

// --- 4. draft clone carries category slugs ---------------------------------
const draftId = (await rpc(owner, 'ensure_menu_draft', { p_venue_id: venue.id })).body;
check('draft created for sample venue', typeof draftId === 'string');
const draftCats = (
  await rest(`/rest/v1/categories?menu_version_id=eq.${draftId}&select=id,name,category_slug`, {
    token: owner,
  })
).body ?? [];
check(
  'draft categories keep canonical slugs',
  draftCats.length >= 3 && draftCats.every((c) => typeof c.category_slug === 'string'),
  draftCats.map((c) => `${c.name}:${c.category_slug}`).join(',')
);
const draftDishes = (
  await rest(`/rest/v1/dishes?menu_version_id=eq.${draftId}&select=id,name,category_id,category_slug`, {
    token: owner,
  })
).body ?? [];
check(
  'draft dishes keep canonical slugs',
  draftDishes.length > 0 && draftDishes.every((d) => typeof d.category_slug === 'string')
);

// move a dish between categories
const paneer = draftDishes.find((d) => d.name === 'Paneer Tikka');
const mainsCat = draftCats.find((c) => c.category_slug === 'mains');
if (paneer && mainsCat) {
  const originalCat = draftCats.find((c) => c.id === paneer.category_id);
  await rest(`/rest/v1/dishes?id=eq.${paneer.id}`, {
    method: 'PATCH',
    token: owner,
    body: { category_id: mainsCat.id, category_slug: 'mains' },
  });
  const moved = (
    await rest(`/rest/v1/dishes?id=eq.${paneer.id}&select=category_id,category_slug`, { token: owner })
  ).body?.[0];
  check('dish moves to another category', moved?.category_slug === 'mains' && moved?.category_id === mainsCat.id);
  if (originalCat) {
    await rest(`/rest/v1/dishes?id=eq.${paneer.id}`, {
      method: 'PATCH',
      token: owner,
      body: { category_id: originalCat.id, category_slug: originalCat.category_slug },
    });
  }
}

// --- cleanup ----------------------------------------------------------------
if (SERVICE) {
  const H = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
  await fetch(`${BASE}/rest/v1/venues?id=eq.${newVenue.id}`, { method: 'DELETE', headers: H });
  if (typeof draftId === 'string') {
    await fetch(`${BASE}/rest/v1/menu_versions?id=eq.${draftId}`, { method: 'DELETE', headers: H });
  }
  console.log('cleaned up test place + draft');
}

console.log(fails === 0 ? '\nAll taxonomy checks passed.' : `\n${fails} check(s) failed.`);
process.exit(fails === 0 ? 0 : 1);

