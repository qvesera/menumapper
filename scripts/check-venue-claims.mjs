#!/usr/bin/env node
// T-060 acceptance: venue claims (submit, RLS, service-role review, ownership).
//
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/check-venue-claims.mjs
//
// Needs seeded test users (npm run seed:test-users): diner@ / diner2@.
// Creates its own venues and deletes them again, so the sample venue is untouched.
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
if (!BASE || !ANON || !SERVICE) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY');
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
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${res.status}`);
  const j = await res.json();
  return { token: j.access_token, uid: j.user.id };
}

async function rest(path, { method = 'GET', token = ANON, body, prefer, apikey = ANON } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      apikey,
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
// The service key is an `sb_secret_...` key: it belongs in `apikey`, not in the
// Authorization header (a Bearer with it fails with PGRST301 Expected 3 parts in JWT).
const svc = (path, opts = {}) => rest(path, { ...opts, token: SERVICE, apikey: SERVICE });
const svcRpc = (fn, args) => rest(`/rest/v1/rpc/${fn}`, { method: 'POST', token: SERVICE, apikey: SERVICE, body: args });

const diner = await signIn('diner@dishlog.test', 'TestDiner123!');
const diner2 = await signIn('diner2@dishlog.test', 'TestDiner2!');

// --- 1. a fresh venue with no owner -----------------------------------------
const tag = String(Date.now()).slice(-6);
const created = await rpc(diner.token, 'create_venue', { p_name: `Claim Test ${tag}` });
const venueId = created.body?.id;
check('diner creates a venue (no ownership granted)', Boolean(venueId));
if (!venueId) process.exit(1);

const members0 = await svc(`/rest/v1/venue_members?venue_id=eq.${venueId}&select=user_id`);
check('new venue has no members', Array.isArray(members0.body) && members0.body.length === 0);

const stats0 = await rpc(diner.token, 'owner_venue_stats', { p_venue_id: venueId });
check(
  'creator cannot use the owner console yet',
  !stats0.ok && /not_venue_member/i.test(JSON.stringify(stats0.body)),
  `status=${stats0.status}`
);

// --- 2. submit a claim -------------------------------------------------------
const contact = '+91 98765 43210';
const claim = await rpc(diner.token, 'submit_venue_claim', {
  p_venue_id: venueId,
  p_contact: contact,
  p_note: 'I run this kitchen, please verify me.',
});
check('diner submits a claim', claim.ok && claim.body?.status === 'pending', `status=${claim.status}`);
const claimId = claim.body?.id;

const again = await rpc(diner.token, 'submit_venue_claim', { p_venue_id: venueId, p_contact: contact });
check('second pending claim refused', !again.ok && /claim_pending/i.test(JSON.stringify(again.body)));

const badContact = await rpc(diner2.token, 'submit_venue_claim', { p_venue_id: venueId, p_contact: 'x' });
check('too-short contact refused', !badContact.ok && /invalid_contact/i.test(JSON.stringify(badContact.body)));

// --- 3. RLS: claims are private to their author -----------------------------
const mine = await rest(`/rest/v1/venue_claims?venue_id=eq.${venueId}&select=id,status,contact`, {
  token: diner.token,
});
check('author sees own claim', (mine.body?.length ?? 0) === 1 && mine.body[0].status === 'pending');

const theirs = await rest(`/rest/v1/venue_claims?venue_id=eq.${venueId}&select=id`, { token: diner2.token });
check('another user sees no claims', (theirs.body?.length ?? 0) === 0, `rows=${theirs.body?.length}`);

const anonRead = await rest(`/rest/v1/venue_claims?venue_id=eq.${venueId}&select=id`);
check('anon sees no claims', !anonRead.ok || (anonRead.body?.length ?? 0) === 0, `status=${anonRead.status}`);

// --- 4. only the service role can review ------------------------------------
const dinerReview = await rpc(diner.token, 'review_venue_claim', {
  p_claim_id: claimId,
  p_decision: 'approved',
});
check(
  'diner cannot review own claim',
  !dinerReview.ok && /permission denied|does not exist/i.test(JSON.stringify(dinerReview.body)),
  `status=${dinerReview.status}`
);

// --- 5. operator approves: membership plus verified badge --------------------
const approved = await svcRpc('review_venue_claim', {
  p_claim_id: claimId,
  p_decision: 'approved',
  p_note: 'Phone number matched the venue listing.',
});
check('service role approves the claim', approved.ok && approved.body?.status === 'approved', `status=${approved.status}`);

const members = await svc(`/rest/v1/venue_members?venue_id=eq.${venueId}&select=user_id,role,status`);
check(
  'approval grants an active owner membership',
  (members.body?.length ?? 0) === 1 &&
    members.body[0].role === 'owner' &&
    members.body[0].status === 'active'
);

const venueRow = await svc(`/rest/v1/venues?id=eq.${venueId}&select=verification_status`);
check('approval flips verification_status to verified', venueRow.body?.[0]?.verification_status === 'verified');

const stats1 = await rpc(diner.token, 'owner_venue_stats', { p_venue_id: venueId });
check('the new owner can use the owner console', stats1.ok, `status=${stats1.status}`);

const reReview = await svcRpc('review_venue_claim', { p_claim_id: claimId, p_decision: 'rejected' });
check('a reviewed claim cannot be reviewed again', !reReview.ok && /claim_not_pending/i.test(JSON.stringify(reReview.body)));

const memberClaim = await rpc(diner.token, 'submit_venue_claim', { p_venue_id: venueId, p_contact: contact });
check('an active owner cannot claim again', !memberClaim.ok && /already_member/i.test(JSON.stringify(memberClaim.body)));

// --- 6. rejection path on a second venue ------------------------------------
const created2 = await rpc(diner2.token, 'create_venue', { p_name: `Claim Reject ${tag}` });
const venue2 = created2.body?.id;
const claim2 = await rpc(diner2.token, 'submit_venue_claim', { p_venue_id: venue2, p_contact: contact });
const rejected = await svcRpc('review_venue_claim', {
  p_claim_id: claim2.body?.id,
  p_decision: 'rejected',
  p_note: 'No proof this account speaks for the venue.',
});
check('service role rejects the second claim', rejected.ok && rejected.body?.status === 'rejected');
const members2 = await svc(`/rest/v1/venue_members?venue_id=eq.${venue2}&select=user_id`);
check('rejection grants nothing', (members2.body?.length ?? 0) === 0);
const venue2Row = await svc(`/rest/v1/venues?id=eq.${venue2}&select=verification_status`);
check('rejection leaves verification_status alone', venue2Row.body?.[0]?.verification_status === 'unverified');

// --- 7. cleanup --------------------------------------------------------------
for (const id of [venueId, venue2]) {
  if (id) await svc(`/rest/v1/venues?id=eq.${id}`, { method: 'DELETE' });
}
const left = await svc(`/rest/v1/venues?slug=like.${encodeURIComponent(`claim-test-${tag}%`)}&select=id`);
const left2 = await svc(`/rest/v1/venues?slug=like.${encodeURIComponent(`claim-reject-${tag}%`)}&select=id`);
check('test venues removed', (left.body?.length ?? 0) === 0 && (left2.body?.length ?? 0) === 0);

console.log(fails === 0 ? '\nAll venue-claim checks passed.' : `\n${fails} check(s) failed.`);
process.exit(fails === 0 ? 0 : 1);

