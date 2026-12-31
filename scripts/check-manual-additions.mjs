#!/usr/bin/env node
// Acceptance — community dish proposals (users add, other users verify) +
// places added without ownership.
//
//   node scripts/check-manual-additions.mjs
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/check-manual-additions.mjs   # cleans up test rows
//
// Needs the seeded users (npm run seed:test-users): diner@, diner2@, owner@.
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

const diner = await signIn('diner@dishlog.test', 'TestDiner123!');
const diner2 = await signIn('diner2@dishlog.test', 'TestDiner2!');
const owner = await signIn('owner@dishlog.test', 'TestOwner123!');

const venue = (await rest('/rest/v1/venues?slug=eq.kora-bistro&select=id', { token: diner.token })).body?.[0];
check('sample venue resolved', Boolean(venue));
if (!venue) process.exit(1);

const counts = async (id) =>
  (await rest(`/rest/v1/dish_proposal_counts?proposal_id=eq.${id}&select=*`)).body?.[0];
const statusOf = async (id) =>
  (await rest(`/rest/v1/dish_proposals?id=eq.${id}&select=status`)).body?.[0]?.status;

// --- validation -------------------------------------------------------------
const bad1 = await rpc(diner.token, 'propose_dish', { p_venue_id: venue.id, p_name: '   ' });
check('blank dish name rejected', !bad1.ok && /invalid_name/.test(JSON.stringify(bad1.body)));
const bad2 = await rpc(diner.token, 'propose_dish', {
  p_venue_id: venue.id,
  p_name: 'Too Expensive',
  p_price_minor: -5,
});
check('negative price rejected', !bad2.ok && /invalid_price/.test(JSON.stringify(bad2.body)));
const bad3 = await rpc(diner.token, 'propose_dish', {
  p_venue_id: venue.id,
  p_name: 'Weird Type',
  p_dietary: 'vegan-ish',
});
check('bad dietary rejected', !bad3.ok && /invalid_dietary/.test(JSON.stringify(bad3.body)));

// --- propose -> open, proposer auto-confirmed --------------------------------
const p1 = await rpc(diner.token, 'propose_dish', {
  p_venue_id: venue.id,
  p_name: 'Kulcha Community',
  p_price_minor: 6000,
  p_dietary: 'nonveg',
  p_description: 'crispy',
});
check('diner proposes a dish', p1.ok && p1.body?.id && p1.body?.merged === false, JSON.stringify(p1.body));
const proposalId = p1.body.id;
check('new proposal is open', (await statusOf(proposalId)) === 'open');
check('proposer counts as 1 confirmation', (await counts(proposalId))?.confirm_count === 1);

const anonSees = await rest(`/rest/v1/dish_proposals?id=eq.${proposalId}&select=name`);
check('anon can read proposals', anonSees.body?.[0]?.name === 'Kulcha Community');

// proposer cannot vote on their own suggestion
const selfVote = await rpc(diner.token, 'vote_dish_proposal', {
  p_proposal_id: proposalId,
  p_vote: 'dispute',
});
check('cannot vote own proposal', !selfVote.ok && /cannot_vote_own_proposal/.test(JSON.stringify(selfVote.body)));

// --- duplicate name merges into a confirmation ------------------------------
const dup = await rpc(diner2.token, 'propose_dish', {
  p_venue_id: venue.id,
  p_name: '  kulcha community ',
  p_price_minor: 6000,
});
check('duplicate name merges', dup.ok && dup.body?.merged === true && dup.body?.id === proposalId, JSON.stringify(dup.body));
check('second user confirm -> 2 of 3', (await counts(proposalId))?.confirm_count === 2);
check('still open at 2', (await statusOf(proposalId)) === 'open');

// --- third distinct user -> verified; a dispute demotes ---------------------
const v3 = await rpc(owner.token, 'vote_dish_proposal', { p_proposal_id: proposalId, p_vote: 'confirm' });
check('third distinct confirmation -> verified', v3.ok && v3.body?.status === 'verified', JSON.stringify(v3.body));
check('verified is public', (await statusOf(proposalId)) === 'verified');

const dispute = await rpc(diner2.token, 'vote_dish_proposal', { p_proposal_id: proposalId, p_vote: 'dispute' });
check('one dispute demotes to disputed', dispute.ok && dispute.body?.status === 'disputed', JSON.stringify(dispute.body));
check('counts after dispute', (await counts(proposalId))?.confirm_count === 2 && (await counts(proposalId))?.dispute_count === 1);

const reconfirm = await rpc(diner2.token, 'vote_dish_proposal', { p_proposal_id: proposalId, p_vote: 'confirm' });
check('changing vote back re-verifies', reconfirm.ok && reconfirm.body?.status === 'verified', JSON.stringify(reconfirm.body));

// --- withdraw ---------------------------------------------------------------
const foreignWithdraw = await rpc(diner2.token, 'withdraw_dish_proposal', { p_proposal_id: proposalId });
check('only the proposer can withdraw', !foreignWithdraw.ok && /not_allowed/.test(JSON.stringify(foreignWithdraw.body)));
const ownWithdraw = await rpc(diner.token, 'withdraw_dish_proposal', { p_proposal_id: proposalId });
check('proposer withdraws', ownWithdraw.ok && ownWithdraw.body === true, JSON.stringify(ownWithdraw.body));
check('withdrawn proposal is gone', ((await rest(`/rest/v1/dish_proposals?id=eq.${proposalId}&select=id`)).body ?? []).length === 0);

// --- place added WITHOUT ownership -----------------------------------------
const placeName = `Community Place ${Date.now()}`;
const created = await rpc(diner.token, 'create_venue', { p_name: placeName, p_area: 'Test Area' });
check('diner adds a place', created.ok && typeof created.body?.slug === 'string', JSON.stringify(created.body));
const newVenue = created.body;

const venueRow = (await rest(`/rest/v1/venues?id=eq.${newVenue.id}&select=created_by,is_sample`)).body?.[0];
check('venue records created_by', venueRow?.created_by === diner.uid);
const memberships = await rest(`/rest/v1/venue_members?select=venue_id,role&venue_id=eq.${newVenue.id}`, {
  token: diner.token,
});
check('creator is NOT made an owner', (memberships.body ?? []).length === 0, JSON.stringify(memberships.body));
check('anon can discover the new place', ((await rest(`/rest/v1/venues?slug=eq.${newVenue.slug}&select=name`)).body ?? []).length === 1);

const draftAttempt = await rpc(diner.token, 'ensure_menu_draft', { p_venue_id: newVenue.id });
check('creator cannot open a menu draft', !draftAttempt.ok && /not_venue_member/.test(JSON.stringify(draftAttempt.body)));
const statsAttempt = await rpc(diner.token, 'owner_venue_stats', { p_venue_id: newVenue.id });
check('creator cannot read owner stats', !statsAttempt.ok && /not_venue_member/.test(JSON.stringify(statsAttempt.body)));

// community can still propose dishes for an ownerless place
const proposal2 = await rpc(diner2.token, 'propose_dish', {
  p_venue_id: newVenue.id,
  p_name: 'House Chai',
  p_price_minor: 3000,
  p_dietary: 'veg',
});
check('dish proposed on an ownerless place', proposal2.ok && proposal2.body?.merged === false, JSON.stringify(proposal2.body));
const newVenueProposal = proposal2.body?.id;

// --- cleanup ----------------------------------------------------------------
if (SERVICE) {
  const H = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
  await fetch(`${BASE}/rest/v1/venues?id=eq.${newVenue.id}`, { method: 'DELETE', headers: H });
  if (newVenueProposal) {
    await fetch(`${BASE}/rest/v1/dish_proposals?id=eq.${newVenueProposal}`, { method: 'DELETE', headers: H });
  }
  console.log('cleaned up test place + proposal');
}

console.log(fails === 0 ? '\nAll community-addition checks passed.' : `\n${fails} check(s) failed.`);
process.exit(fails === 0 ? 0 : 1);

