#!/usr/bin/env node
// Phase 5 acceptance — scan pipeline (storage upload, scan jobs, review).
//
//   node scripts/check-scan-pipeline.mjs
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/check-scan-pipeline.mjs   # cleans up rows/files
//
// Needs seeded users (npm run seed:test-users): owner@dishlog.test / diner@dishlog.test.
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

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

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

async function uploadImage(token, path) {
  const res = await fetch(`${BASE}/storage/v1/object/scan-images/${path}`, {
    method: 'POST',
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'image/png',
    },
    body: PNG_1X1,
  });
  return res.status;
}

const owner = await signIn('owner@dishlog.test', 'TestOwner123!');
const diner = await signIn('diner@dishlog.test', 'TestDiner123!');

const venue = (await rest('/rest/v1/venues?slug=eq.kora-bistro&select=id,name', { token: owner.token })).body?.[0];
check('venue resolved', Boolean(venue), venue?.name);
if (!venue) process.exit(1);

// --- storage: diner uploads into own folder, cannot into someone else's -----
const dinerPath = `${diner.uid}/acceptance-${Date.now()}.png`;
const ownerPath = `${owner.uid}/acceptance-${Date.now()}.png`;
const up = await uploadImage(diner.token, dinerPath);
check('diner uploads scan image to own folder', up === 200 || up === 201, `status=${up}`);
const upForeign = await uploadImage(diner.token, ownerPath);
check('diner cannot upload into another folder', upForeign === 403 || upForeign === 400, `status=${upForeign}`);

// owner (reviewer) can sign a URL because the path is referenced by a venue job —
// checked after the job exists below.

// --- diner missing-item request ---------------------------------------------
const emptyReq = await rpc(diner.token, 'create_scan_job', {
  p_venue_id: venue.id,
  p_kind: 'diner_request',
  p_image_paths: [],
  p_note: '',
});
check('diner request needs note or image', !emptyReq.ok, JSON.stringify(emptyReq.body).slice(0, 60));

const foreignPathReq = await rpc(diner.token, 'create_scan_job', {
  p_venue_id: venue.id,
  p_kind: 'diner_request',
  p_image_paths: [ownerPath],
  p_note: 'stealing a path',
});
check('foreign image path rejected', !foreignPathReq.ok && /invalid_image_path/.test(JSON.stringify(foreignPathReq.body)));

const ownerKindReq = await rpc(diner.token, 'create_scan_job', {
  p_venue_id: venue.id,
  p_kind: 'owner_menu',
  p_image_paths: [dinerPath],
  p_note: 'diner cannot queue owner scans',
});
check('diner cannot queue owner_menu scan', !ownerKindReq.ok && /not_venue_member/.test(JSON.stringify(ownerKindReq.body)));

const dinerReq = await rpc(diner.token, 'create_scan_job', {
  p_venue_id: venue.id,
  p_kind: 'diner_request',
  p_image_paths: [dinerPath],
  p_note: 'Kulcha is missing from the menu',
});
check('diner files a missing-item request', dinerReq.ok && typeof dinerReq.body === 'string', String(dinerReq.body).slice(0, 8));
const dinerJobId = dinerReq.body;

const dinerOwn = await rest(`/rest/v1/scan_jobs?select=id,status,kind,image_paths&id=eq.${dinerJobId}`, {
  token: diner.token,
});
check('requester can read own job', dinerOwn.body?.[0]?.kind === 'diner_request');

const ownerSees = await rest(`/rest/v1/scan_jobs?select=id,status&id=eq.${dinerJobId}`, { token: owner.token });
check('venue owner can read the request', ownerSees.body?.length === 1);

const anonSees = await rest(`/rest/v1/scan_jobs?select=id&id=eq.${dinerJobId}`);
check('anon cannot read scan jobs', !anonSees.ok || anonSees.body?.length === 0, `status=${anonSees.status}`);

// owner can sign a URL for the diner's image (venue-job membership policy)
const signed = await fetch(`${BASE}/storage/v1/object/sign/scan-images/${dinerPath}`, {
  method: 'POST',
  headers: { apikey: ANON, Authorization: `Bearer ${owner.token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ expiresIn: 60 }),
});
check('owner can sign diner image for review', signed.ok, `status=${signed.status}`);

// --- extraction result lands in review, then owner approves to draft --------
const extracted = {
  items: [{ name: 'Kulcha', description: 'From diner photo', price_minor: 6000, dietary: 'veg' }],
  provider: 'manual',
};
const submitted = await rpc(diner.token, 'submit_scan_result', {
  p_scan_job_id: dinerJobId,
  p_extracted: extracted,
  p_confidence: null,
});
check('requester submits extraction result', submitted.ok && submitted.body?.status === 'needs_review', JSON.stringify(submitted.body));

const dinerResolve = await rpc(diner.token, 'resolve_scan_job', { p_scan_job_id: dinerJobId, p_status: 'approved' });
check('diner cannot resolve a request', !dinerResolve.ok && /not_venue_member/.test(JSON.stringify(dinerResolve.body)));

const approved = await rpc(owner.token, 'resolve_scan_job', {
  p_scan_job_id: dinerJobId,
  p_status: 'approved',
  p_note: 'Adding it',
});
check('owner approves; item added to draft', approved.ok && approved.body?.added_to_draft === 1, JSON.stringify(approved.body));

const stats = await rpc(owner.token, 'owner_venue_stats', { p_venue_id: venue.id });
const draftId = stats.body?.draft_version_id;
check('draft exists after approval', Boolean(draftId));

const draftDishes = await rest(`/rest/v1/dishes?select=id,name,price_minor,source,verified&menu_version_id=eq.${draftId}`, {
  token: owner.token,
});
const kulcha = draftDishes.body?.find((d) => d.name === 'Kulcha');
check('approved dish is in the draft (not published)', kulcha?.source === 'scan' && kulcha?.verified === false, JSON.stringify(kulcha));

const publicDishes = await rest('/rest/v1/dishes?select=name&name=eq.Kulcha'.replace('/dishes', '/dishes'));
const publishedKulcha = (publicDishes.body ?? []).some((d) => d.name === 'Kulcha');
check('anon does not see the approved dish yet', !publishedKulcha);

const again = await rpc(owner.token, 'resolve_scan_job', { p_scan_job_id: dinerJobId, p_status: 'rejected' });
check('already-resolved job cannot be re-decided', !again.ok && /already_resolved/.test(JSON.stringify(again.body)));

// --- cleanup ----------------------------------------------------------------
if (kulcha?.id) {
  await rest(`/rest/v1/dishes?id=eq.${kulcha.id}`, { method: 'DELETE', token: owner.token });
}
if (SERVICE) {
  const H = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
  await fetch(`${BASE}/rest/v1/scan_jobs?id=eq.${dinerJobId}`, { method: 'DELETE', headers: H });
  await fetch(`${BASE}/storage/v1/object/scan-images/${dinerPath}`, { method: 'DELETE', headers: H });
  console.log('cleaned up test scan job + image');
}

console.log(fails === 0 ? '\nAll scan-pipeline checks passed.' : `\n${fails} check(s) failed.`);
process.exit(fails === 0 ? 0 : 1);


