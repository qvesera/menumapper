#!/usr/bin/env node
// T-045 acceptance: dish families, variant identity and the draft clone.
//
//   node scripts/check-dish-families.mjs
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/check-dish-families.mjs   # also sweeps leftovers
//
// Needs seeded test users (npm run seed:test-users): owner@dishlog.test / diner@dishlog.test.
// Apply supabase/migrations/20261231000016_dish_families.sql first.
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
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `, ${detail}` : ''}`);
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

// --- 1. tables and grants exist --------------------------------------------
const anonFamilies = await rest('/rest/v1/dish_families?select=id&limit=1');
const anonAddons = await rest('/rest/v1/dish_family_addons?select=id&limit=1');
check('dish_families readable by anon', anonFamilies.ok, `status=${anonFamilies.status}`);
check('dish_family_addons readable by anon', anonAddons.ok, `status=${anonAddons.status}`);
if (!anonFamilies.ok || !anonAddons.ok) process.exit(1);

// --- 2. draft, family, then the RLS denial ---------------------------------
const venue = (await rest('/rest/v1/venues?slug=eq.kora-bistro&select=id,name', { token: owner.token })).body?.[0];
check('owner sees venue', Boolean(venue), venue?.name);
if (!venue) process.exit(1);

const draft = (await rpc(owner.token, 'ensure_menu_draft', { p_venue_id: venue.id })).body;
check('ensure_menu_draft returns a draft id', typeof draft === 'string', String(draft).slice(0, 8));

const tag = String(Date.now());
const familyName = `Check Family ${tag}`;
const variantName = `Check Variant ${tag}`;
const category = (await rest(`/rest/v1/categories?menu_version_id=eq.${draft}&select=id&limit=1`, {
  token: owner.token,
})).body?.[0];

const family = (await rest('/rest/v1/dish_families', {
  method: 'POST',
  token: owner.token,
  body: {
    menu_version_id: draft,
    name: familyName,
    description: 'families acceptance row',
    category_id: category?.id ?? null,
    position: 999,
  },
  prefer: 'return=representation',
})).body?.[0];
check('owner creates a family in the draft', Boolean(family?.id));

const dinerFamily = await rest('/rest/v1/dish_families', {
  method: 'POST',
  token: diner.token,
  body: { menu_version_id: draft, name: `Diner Family ${tag}` },
  prefer: 'return=representation',
});
check('diner cannot create a family (RLS)', (dinerFamily.body?.length ?? 0) === 0, `status=${dinerFamily.status}`);

// --- 3. two variants, each its own identity, plus an add-on ----------------
const variantBase = {
  menu_version_id: draft,
  family_id: family?.id ?? null,
  name: variantName,
  description: 'variant row',
  dietary: 'veg',
  available: true,
  category_id: category?.id ?? null,
  position: 999,
};
const halfIns = await rest('/rest/v1/dishes', {
  method: 'POST',
  token: owner.token,
  body: { ...variantBase, variant_label: 'Half', price_minor: 18000 },
  prefer: 'return=representation',
});
const fullIns = await rest('/rest/v1/dishes', {
  method: 'POST',
  token: owner.token,
  body: { ...variantBase, variant_label: 'Full', price_minor: 32000 },
  prefer: 'return=representation',
});
const half = halfIns.body?.[0];
const full = fullIns.body?.[0];
check('owner creates both variants', Boolean(half?.id && full?.id), `statuses=${halfIns.status}/${fullIns.status}`);

check(
  'variants get distinct venue_dishes identities',
  Boolean(half?.venue_dish_id && full?.venue_dish_id) && half.venue_dish_id !== full.venue_dish_id
);
const ids = [half?.venue_dish_id, full?.venue_dish_id].filter(Boolean);
const identities = (await rest(`/rest/v1/venue_dishes?select=id,name&id=in.(${ids.join(',')})`)).body ?? [];
const names = identities.map((r) => r.name).sort();
check(
  'identity name composes Name (Label)',
  names[0] === `${variantName} (Full)` && names[1] === `${variantName} (Half)`,
  JSON.stringify(names)
);

const addonIns = await rest('/rest/v1/dish_family_addons', {
  method: 'POST',
  token: owner.token,
  body: { family_id: family?.id, label: 'Extra cheese', price_delta_minor: 4000, position: 1 },
  prefer: 'return=representation',
});
check('owner adds an add-on', addonIns.body?.[0]?.price_delta_minor === 4000, `status=${addonIns.status}`);

const dinerAddon = await rest('/rest/v1/dish_family_addons', {
  method: 'POST',
  token: diner.token,
  body: { family_id: family?.id, label: 'Free everything', price_delta_minor: 0 },
  prefer: 'return=representation',
});
check('diner cannot add an add-on (RLS)', (dinerAddon.body?.length ?? 0) === 0, `status=${dinerAddon.status}`);

// --- 4. clone: family, variants and add-ons survive a new draft -------------
const published = await rpc(owner.token, 'publish_menu_version', { p_menu_version_id: draft });
check('publish the draft', published.ok, `status=${published.status}`);

const draft2 = (await rpc(owner.token, 'ensure_menu_draft', { p_venue_id: venue.id })).body;
check('a second draft is created', typeof draft2 === 'string' && draft2 !== draft);

const clonedFamily = ((await rest(
  `/rest/v1/dish_families?menu_version_id=eq.${draft2}&name=eq.${encodeURIComponent(familyName)}&select=id,name`,
  { token: owner.token }
)).body ?? [])[0];
check('family cloned into the new draft', Boolean(clonedFamily?.id) && clonedFamily.id !== family?.id);

const clonedDishes = (await rest(
  `/rest/v1/dishes?menu_version_id=eq.${draft2}&name=eq.${encodeURIComponent(variantName)}` +
    '&select=id,variant_label,family_id,venue_dish_id,price_minor&order=variant_label.asc',
  { token: owner.token }
)).body ?? [];
check('both variants cloned', clonedDishes.length === 2, `n=${clonedDishes.length}`);
check(
  'cloned variants keep label, price and identity',
  clonedDishes.length === 2 &&
    clonedDishes[0].variant_label === 'Full' &&
    clonedDishes[0].price_minor === 32000 &&
    clonedDishes[1].variant_label === 'Half' &&
    clonedDishes[1].price_minor === 18000 &&
    clonedDishes.every((d) => [half?.venue_dish_id, full?.venue_dish_id].includes(d.venue_dish_id))
);
check(
  'cloned variants point at the cloned family',
  clonedDishes.length === 2 && clonedDishes.every((d) => d.family_id === clonedFamily?.id)
);

const clonedAddons = clonedFamily
  ? (await rest(`/rest/v1/dish_family_addons?family_id=eq.${clonedFamily.id}&select=label,price_delta_minor`, {
      token: owner.token,
    })).body ?? []
  : [];
check(
  'add-ons cloned with the family',
  clonedAddons.some((a) => a.label === 'Extra cheese' && a.price_delta_minor === 4000),
  JSON.stringify(clonedAddons)
);


// --- 5. cleanup: drop the test rows from the draft and the published version -
async function sweep(versionId) {
  const dishRes = await rest(
    `/rest/v1/dishes?menu_version_id=eq.${versionId}&name=eq.${encodeURIComponent(variantName)}&select=id`,
    { token: owner.token }
  );
  for (const r of Array.isArray(dishRes.body) ? dishRes.body : []) {
    await rest(`/rest/v1/dishes?id=eq.${r.id}`, { method: 'DELETE', token: owner.token });
  }
  const famRes = await rest(
    `/rest/v1/dish_families?menu_version_id=eq.${versionId}&name=eq.${encodeURIComponent(familyName)}&select=id`,
    { token: owner.token }
  );
  for (const f of Array.isArray(famRes.body) ? famRes.body : []) {
    await rest(`/rest/v1/dish_families?id=eq.${f.id}`, { method: 'DELETE', token: owner.token });
  }
}
await sweep(draft2);
await sweep(draft);
const republish = await rpc(owner.token, 'publish_menu_version', { p_menu_version_id: draft2 });
check('clean draft republished', republish.ok, `status=${republish.status}`);

const live = (await rest('/rest/v1/menu_versions?status=eq.published&select=id')).body ?? [];
const liveLeft = (await rest(
  `/rest/v1/dishes?menu_version_id=eq.${draft2}&name=eq.${encodeURIComponent(variantName)}&select=id`
)).body ?? [];
check(
  'no test variant left on the published menu',
  liveLeft.length === 0 && live.length === 1,
  `leftover=${liveLeft.length}`
);

if (SERVICE) {
  const H = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
  for (const path of [
    `/rest/v1/dish_families?name=like.${encodeURIComponent('Check Family %')}`,
    `/rest/v1/dishes?name=like.${encodeURIComponent('Check Variant %')}`,
    `/rest/v1/venue_dishes?name=like.${encodeURIComponent('Check Variant %')}`,
  ]) {
    await fetch(`${BASE}${path}`, { method: 'DELETE', headers: H });
  }
  console.log('swept test families, variants and identities with the service key');
}

console.log(fails === 0 ? '\nAll dish-family checks passed.' : `\n${fails} check(s) failed.`);
process.exit(fails === 0 ? 0 : 1);

