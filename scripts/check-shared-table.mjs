#!/usr/bin/env node
// Phase 3 acceptance check — two "devices" against the linked Supabase project.
// Usage: node scripts/check-shared-table.mjs
// Reads NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY from env or .env.local.
import { readFileSync } from 'node:fs';

function loadEnvLocal() {
  try {
    for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  } catch {
    // no .env.local — rely on the environment
  }
}
loadEnvLocal();

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!BASE || !KEY) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY');
  process.exit(1);
}

const DISH_PANEER = '55555555-5555-4555-8555-555555555501';
const DISH_DAL = '55555555-5555-4555-8555-555555555503';

const deviceA = `dev-${crypto.randomUUID()}`;
const deviceB = `dev-${crypto.randomUUID()}`;

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

async function rpc(fn, args = {}) {
  const res = await fetch(`${BASE}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { ok: res.ok, status: res.status, body };
}

// 1. Host creates a table
const created = await rpc('create_table_session', {
  p_venue_slug: 'kora-bistro',
  p_display_name: 'Host',
  p_device_id: deviceA,
});
check('create_table_session', created.ok, created.ok ? '' : JSON.stringify(created.body));
if (!created.ok) process.exit(1);
const code = created.body.session.join_code;
check('join code is 6 chars', /^[A-Z2-9]{6}$/.test(code), code);
check('host member recorded', created.body.my_member_id != null);
const hostMemberId = created.body.my_member_id;

// 2. Guest joins with the code
const joined = await rpc('join_table_session', {
  p_join_code: code,
  p_display_name: 'Guest',
  p_device_id: deviceB,
});
check('join_table_session', joined.ok, joined.ok ? '' : JSON.stringify(joined.body));
check('two members', joined.body.members.length === 2);
const guestMemberId = joined.body.my_member_id;
check('guest has own member id', guestMemberId && guestMemberId !== hostMemberId);

// 2b. Joining again with same device is idempotent
const rejoined = await rpc('join_table_session', {
  p_join_code: code,
  p_display_name: 'Guest 2',
  p_device_id: deviceB,
});
check('rejoin does not duplicate member', rejoined.body.members.length === 2);
check('rejoin keeps member id', rejoined.body.my_member_id === guestMemberId);

// 3. Host adds a dish twice -> qty 2 on one row
await rpc('add_table_item', { p_join_code: code, p_device_id: deviceA, p_dish_id: DISH_PANEER });
const added = await rpc('add_table_item', {
  p_join_code: code,
  p_device_id: deviceA,
  p_dish_id: DISH_PANEER,
});
check('host item qty increments', added.body.items[0]?.qty === 2, JSON.stringify(added.body.items));
check('price snapshot stored', added.body.items[0]?.price_minor === 32000);

// 4. Guest adds a different dish
const guestItem = await rpc('add_table_item', {
  p_join_code: code,
  p_device_id: deviceB,
  p_dish_id: DISH_DAL,
});
const itemB = guestItem.body.items.find((i) => i.dish_id === DISH_DAL);
check('guest adds item', Boolean(itemB), itemB ? `v${itemB.version}` : 'missing');

// 5. Guest splits their item with both members
const split = await rpc('update_table_item', {
  p_item_id: itemB.id,
  p_device_id: deviceB,
  p_split_with: [hostMemberId, guestMemberId],
  p_expected_version: itemB.version,
});
const itemBSplit = split.body.items.find((i) => i.id === itemB.id);
check('split applied', itemBSplit?.split_with_member_ids?.length === 2);
check('version bumped', itemBSplit?.version === itemB.version + 1);

// 6. Stale version is rejected
const conflict = await rpc('update_table_item', {
  p_item_id: itemB.id,
  p_device_id: deviceA,
  p_qty: 5,
  p_expected_version: itemB.version,
});
check('stale version -> conflict', !conflict.ok && /conflict/i.test(JSON.stringify(conflict.body)));

// 7. Read state as guest
const state = await rpc('get_table_session', { p_join_code: code, p_device_id: deviceB });
check('get_table_session', state.ok && state.body.items.length === 2, `${state.body.items?.length} items`);

// 8. Non-host cannot close
const notHost = await rpc('close_table_session', { p_join_code: code, p_device_id: deviceB });
check('non-host cannot close', !notHost.ok && /not_host/.test(JSON.stringify(notHost.body)));

// 9. Host closes -> server bill snapshot
const closed = await rpc('close_table_session', { p_join_code: code, p_device_id: deviceA });
check('close_table_session', closed.ok, closed.ok ? '' : JSON.stringify(closed.body));
const snap = closed.body.session.bill_snapshot;
check('session closed', closed.body.session.status === 'closed');
// 2 x 32000 (Paneer, host) + 1 x 28000 (Dal, split host+guest) = 92000
check('subtotal', snap.subtotal_minor === 92000, String(snap.subtotal_minor));
check('tax 5%', snap.tax_minor === 4600, String(snap.tax_minor));
check('total = subtotal + tax', snap.total_minor === 96600, String(snap.total_minor));
const perMemberSum = snap.per_member.reduce((a, m) => a + m.total_minor, 0);
check('per-member sums to total', perMemberSum === snap.total_minor, `${perMemberSum}`);
const hostShare = snap.per_member.find((m) => m.member_id === hostMemberId);
const guestShare = snap.per_member.find((m) => m.member_id === guestMemberId);
check('host share', hostShare.items_minor === 78000, JSON.stringify(hostShare));
check('guest share', guestShare.items_minor === 14000, JSON.stringify(guestShare));

// 10. Closed table rejects mutations
const afterClose = await rpc('add_table_item', {
  p_join_code: code,
  p_device_id: deviceA,
  p_dish_id: DISH_PANEER,
});
check('closed table rejects add', !afterClose.ok && /table_closed/.test(JSON.stringify(afterClose.body)));

// 11. Anon cannot check off (needs an account; RPC is granted to authenticated only)
const anonCheck = await rpc('table_check_off', { p_join_code: code, p_device_id: deviceA });
check(
  'anon check-off refused',
  !anonCheck.ok && /auth_required|permission denied/i.test(JSON.stringify(anonCheck.body))
);

// 12. Unknown code
const badCode = await rpc('get_table_session', { p_join_code: 'ZZZZZZ' });
check('unknown code -> table_not_found', !badCode.ok && /table_not_found/.test(JSON.stringify(badCode.body)));

console.log(failures === 0 ? '\nAll shared-table checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);

