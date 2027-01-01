#!/usr/bin/env node
// Acceptance — social layer: profiles, follows (pending/accept), visibility RLS,
// blocks, likes, favourites, reports, and rating a verified community dish.
//
//   node scripts/check-social.mjs
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/check-social.mjs   # cleans up test rows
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

// baseline: private profiles, reset stale state
for (const u of [diner, diner2]) {
  await rest(`/rest/v1/profiles?id=eq.${u.uid}`, {
    method: 'PATCH',
    token: u.token,
    body: { is_public: false, require_follow_approval: false, default_log_visibility: 'private' },
  });
  await rpc(u.token, 'unfollow_user', { p_handle: '' }); // no-op
}
await rpc(diner.token, 'unblock_user', { p_handle: '' });

const dinerProfile = (await rpc(diner.token, 'get_profile', { p_handle: 'nope-does-not-exist' })).body;
check('unknown profile returns null', dinerProfile === null);

// resolve handles via self profile
const dinerRow = (
  await rest(`/rest/v1/profiles?id=eq.${diner.uid}&select=handle`, { token: diner.token })
).body;
const diner2Row = (
  await rest(`/rest/v1/profiles?id=eq.${diner2.uid}&select=handle`, { token: diner2.token })
).body;
const dinerHandle = dinerRow?.[0]?.handle;
const diner2Handle = diner2Row?.[0]?.handle;
check('handles exist', Boolean(dinerHandle && diner2Handle), `${dinerHandle} / ${diner2Handle}`);

// --- profile visibility -----------------------------------------------------
const hiddenForStranger = await rpc(owner.token, 'get_profile', { p_handle: dinerHandle });
check('private profile hidden from non-follower', hiddenForStranger.body?.hidden === true, JSON.stringify(hiddenForStranger.body).slice(0, 80));

// --- follow: pending -> accept ---------------------------------------------
const pending = await rpc(diner.token, 'follow_user', { p_handle: diner2Handle });
check('follow on private profile is pending', pending.ok && pending.body === 'pending', JSON.stringify(pending.body));

const connBefore = await rpc(diner2.token, 'list_connections', { p_handle: diner2Handle });
check('pending request listed for target', (connBefore.body?.requests ?? []).length === 1, JSON.stringify(connBefore.body?.requests));

const accept = await rpc(diner2.token, 'respond_follow_request', { p_follower: diner.uid, p_accept: true });
check('accept follow request', accept.ok && accept.body === true);
const connAfter = await rpc(diner2.token, 'list_connections', { p_handle: diner2Handle });
check('accepted follower listed', (connAfter.body?.followers ?? []).some((f) => f.handle === dinerHandle));

// follower can view a private profile now
const visibleToFollower = await rpc(diner.token, 'get_profile', { p_handle: diner2Handle });
check('accepted follower sees private profile', visibleToFollower.body?.hidden === false && visibleToFollower.body?.profile?.handle === diner2Handle);

// reverse follow so diner2 is an accepted follower of diner (for log visibility)
const ownerHandleRow = (await rest(`/rest/v1/profiles?id=eq.${owner.uid}&select=handle`, { token: owner.token })).body?.[0];
const ownerHandle = ownerHandleRow?.handle;
const reverse = await rpc(diner2.token, 'follow_user', { p_handle: dinerHandle });
check('reverse follow pending', reverse.body === 'pending');
await rpc(diner.token, 'respond_follow_request', { p_follower: diner2.uid, p_accept: true });

const venue = (await rest('/rest/v1/venues?slug=eq.kora-bistro&select=id')).body?.[0];
const vd = (await rest(`/rest/v1/venue_dishes?venue_id=eq.${venue.id}&name=eq.Paneer Tikka&select=id,name`)).body?.[0];
check('stable dish identity exists for sample venue', Boolean(vd?.id), JSON.stringify(vd));

// --- log visibility RLS -----------------------------------------------------
const nowIso = new Date().toISOString();
const createdLog = await rest('/rest/v1/user_dish_logs', {
  method: 'POST',
  token: diner.token,
  prefer: 'return=representation',
  body: {
    user_id: diner.uid,
    venue_id: venue.id,
    venue_dish_id: vd.id,
    rating: 4,
    note: 'social visibility probe',
    visibility: 'private',
    tried_at: nowIso,
  },
});
check(
  'log created private (or already existed)',
  createdLog.status === 201 || createdLog.status === 409 || createdLog.ok,
  `status=${createdLog.status} ${JSON.stringify(createdLog.body).slice(0, 120)}`
);
// If a log already existed (from seed), update it instead.
let logId = createdLog.body?.[0]?.id;
if (!logId) {
  await rest(
    `/rest/v1/user_dish_logs?user_id=eq.${diner.uid}&venue_dish_id=eq.${vd.id}`,
    {
      method: 'PATCH',
      token: diner.token,
      prefer: 'return=representation',
      body: { visibility: 'private', note: 'social visibility probe', rating: 4 },
    }
  );
  logId = (
    await rest(
      `/rest/v1/user_dish_logs?user_id=eq.${diner.uid}&venue_dish_id=eq.${vd.id}&select=id`,
      { token: diner.token }
    )
  ).body?.[0]?.id;
}
check('log id resolved', Boolean(logId));

const rowsFor = async (viewer) =>
  (
    await rest(`/rest/v1/user_dish_logs?user_id=eq.${diner.uid}&venue_dish_id=eq.${vd.id}&select=id`, {
      token: viewer.token,
    })
  ).body ?? [];

check('private log hidden from follower', (await rowsFor(diner2)).length === 0);
check('private log hidden from stranger', (await rowsFor(owner)).length === 0);

await rest(`/rest/v1/user_dish_logs?id=eq.${logId}`, {
  method: 'PATCH',
  token: diner.token,
  body: { visibility: 'followers' },
});
check('followers log visible to accepted follower', (await rowsFor(diner2)).length === 1);
check('followers log hidden from non-follower', (await rowsFor(owner)).length === 0);

await rest(`/rest/v1/user_dish_logs?id=eq.${logId}`, {
  method: 'PATCH',
  token: diner.token,
  body: { visibility: 'public' },
});
check('public log visible to any signed-in user', (await rowsFor(owner)).length === 1);

// --- likes -----------------------------------------------------------------
const like1 = await rpc(diner2.token, 'like_log', { p_log_id: logId });
check('like a visible log', like1.ok && like1.body === true);
const countsRow = (
  await rest(`/rest/v1/log_like_counts?log_id=eq.${logId}&select=likes`, { token: owner.token })
).body?.[0];
check('like count visible', countsRow?.likes === 1, JSON.stringify(countsRow));
await rpc(diner2.token, 'unlike_log', { p_log_id: logId });

// --- block -----------------------------------------------------------------
const block = await rpc(diner.token, 'block_user', { p_handle: ownerHandle });
check('block user', block.ok && block.body === true);
check('blocked user loses public log access', (await rowsFor(owner)).length === 0);
const hiddenBlocked = await rpc(owner.token, 'get_profile', { p_handle: dinerHandle });
check('blocked user sees profile hidden', hiddenBlocked.body?.hidden === true);
const blockedFollow = await rpc(owner.token, 'follow_user', { p_handle: dinerHandle });
check('blocked user cannot follow', !blockedFollow.ok && /blocked/.test(JSON.stringify(blockedFollow.body)));
await rpc(diner.token, 'unblock_user', { p_handle: ownerHandle });
check('unblock restores public log access', (await rowsFor(owner)).length === 1);

// --- report ----------------------------------------------------------------
const rep = await rpc(owner.token, 'report_content', {
  p_log_id: logId,
  p_reason: 'spam',
  p_note: 'test',
});
check('report content', rep.ok && rep.body === true);
const myReports =
  (await rest(`/rest/v1/content_reports?log_id=eq.${logId}&select=id,status`, { token: owner.token }))
    .body ?? [];
check('report readable by reporter', myReports.length >= 1 && myReports[0].status === 'open');

// --- profile public toggle + favourites ------------------------------------
const beforePublic = await rpc(owner.token, 'get_profile', { p_handle: dinerHandle });
check('private profile hidden before toggle', beforePublic.body?.hidden === true);
await rest(`/rest/v1/profiles?id=eq.${diner.uid}`, {
  method: 'PATCH',
  token: diner.token,
  body: { is_public: true },
});
const afterPublic = await rpc(owner.token, 'get_profile', { p_handle: dinerHandle });
check('public profile visible', afterPublic.body?.hidden === false);

const fav = await rpc(diner.token, 'set_favourites', { p_venue_dish_ids: [vd.id] });
check('set favourites', fav.ok && fav.body === 1, JSON.stringify(fav.body));
const ownerFavs =
  (await rest(`/rest/v1/profile_favourites?user_id=eq.${diner.uid}&select=venue_dish_id`, {
    token: owner.token,
  })).body ?? [];
check('favourites visible on public profile', ownerFavs.length === 1);

// --- rate a verified community dish ---------------------------------------
const dishName = `Social Dish ${Date.now()}`;
const prop = await rpc(owner.token, 'propose_dish', {
  p_venue_id: venue.id,
  p_name: dishName,
  p_price_minor: 9000,
  p_category: 'sides',
});
check('proposal created', prop.ok && Boolean(prop.body?.id));
await rpc(diner.token, 'vote_dish_proposal', { p_proposal_id: prop.body.id, p_vote: 'confirm' });
await rpc(diner2.token, 'vote_dish_proposal', { p_proposal_id: prop.body.id, p_vote: 'confirm' });
const propRow = (
  await rest(`/rest/v1/dish_proposals?id=eq.${prop.body.id}&select=status,venue_dish_id`)
).body?.[0];
check(
  'proposal verified with stable dish id',
  propRow?.status === 'verified' && Boolean(propRow?.venue_dish_id),
  JSON.stringify(propRow)
);

const socialLog = await rest('/rest/v1/user_dish_logs', {
  method: 'POST',
  token: diner2.token,
  prefer: 'return=representation',
  body: {
    user_id: diner2.uid,
    venue_id: venue.id,
    venue_dish_id: propRow.venue_dish_id,
    rating: 5,
    note: 'community dish review',
    visibility: 'public',
  },
});
check(
  'community dish can be rated',
  socialLog.status === 201 || socialLog.ok,
  `status=${socialLog.status} ${JSON.stringify(socialLog.body).slice(0, 200)}`
);
const ratingRow = (
  await rest(
    `/rest/v1/venue_dish_ratings?venue_dish_id=eq.${propRow.venue_dish_id}&select=avg_rating,ratings`,
    { token: diner.token }
  )
).body?.[0];
check('rating aggregate reflects community dish', ratingRow?.ratings >= 1, JSON.stringify(ratingRow));
const socialLogId = socialLog.body?.[0]?.id;

// --- cleanup ---------------------------------------------------------------
await rpc(diner.token, 'unfollow_user', { p_handle: diner2Handle });
await rpc(diner2.token, 'unfollow_user', { p_handle: dinerHandle });
await rpc(diner.token, 'set_favourites', { p_venue_dish_ids: [] });
await rest(`/rest/v1/profiles?id=eq.${diner.uid}`, {
  method: 'PATCH',
  token: diner.token,
  body: { is_public: false, default_log_visibility: 'private' },
});
await rpc(owner.token, 'withdraw_dish_proposal', { p_proposal_id: prop.body.id });
if (socialLogId) {
  await rest(`/rest/v1/user_dish_logs?id=eq.${socialLogId}`, {
    method: 'DELETE',
    token: diner2.token,
  });
}
await rest(`/rest/v1/user_dish_logs?id=eq.${logId}`, {
  method: 'PATCH',
  token: diner.token,
  body: { visibility: 'private', note: '' },
});
if (SERVICE) {
  const H = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
  await fetch(`${BASE}/rest/v1/content_reports?log_id=eq.${logId}`, { method: 'DELETE', headers: H });
  await fetch(`${BASE}/rest/v1/venue_dishes?id=eq.${propRow.venue_dish_id}`, {
    method: 'DELETE',
    headers: H,
  });
  console.log('cleaned up social test rows');
}

console.log(fails === 0 ? '\nAll social checks passed.' : `\n${fails} check(s) failed.`);
process.exit(fails === 0 ? 0 : 1);


