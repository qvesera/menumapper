#!/usr/bin/env node
// Operator tool for venue claims (T-060 backend, T-061 UI).
//
//   node scripts/review-claims.mjs list            # pending claims
//   node scripts/review-claims.mjs list --all      # every claim, newest first
//   node scripts/review-claims.mjs approve <claimId> ["note"]
//   node scripts/review-claims.mjs reject <claimId> "reason"
//
// Approving upserts venue_members (owner, active) for the claimant and flips
// venues.verification_status to verified. Rejecting grants nothing; the claimant
// can send another claim with more detail. Needs SUPABASE_SERVICE_ROLE_KEY.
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
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!BASE || !SERVICE) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
// sb_secret_... keys go in apikey; a Bearer with them fails with PGRST301.
const HEAD = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' };

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { headers: HEAD });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.message ?? `HTTP ${res.status}`);
  return body;
}

async function call(fn, args) {
  const res = await fetch(`${BASE}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: HEAD,
    body: JSON.stringify(args),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.message ?? `HTTP ${res.status}`);
  return body;
}

const [cmd, ...rest] = process.argv.slice(2);

if (cmd === 'list') {
  const all = rest.includes('--all');
  const filter = all ? '' : '&status=eq.pending';
  // two FKs point at profiles (user_id, reviewed_by), so name the claimant one
  const rows = await get(
    `/rest/v1/venue_claims?select=id,status,contact,note,created_at,venues(name,slug),profiles!venue_claims_user_id_fkey(handle)${filter}&order=created_at.desc&limit=50`
  );
  if (rows.length === 0) {
    console.log(all ? 'no claims yet' : 'no pending claims');
    process.exit(0);
  }
  for (const r of rows) {
    console.log(
      `${r.id}  ${r.status.padEnd(8)}  ${r.venues?.name ?? '?'} (${r.venues?.slug ?? '?'})` +
        `  by @${r.profiles?.handle ?? '?'}`
    );
    console.log(`    contact: ${r.contact}`);
    if (r.note) console.log(`    note:    ${r.note}`);
    console.log(`    sent:    ${r.created_at}`);
  }
  process.exit(0);
}

if (cmd === 'approve' || cmd === 'reject') {
  const [claimId, ...noteParts] = rest;
  if (!claimId) {
    console.error(`usage: node scripts/review-claims.mjs ${cmd} <claimId> ["note"]`);
    process.exit(1);
  }
  const note = noteParts.join(' ').trim();
  if (cmd === 'reject' && !note) {
    console.error('a rejection needs a reason, the claimant sees it');
    process.exit(1);
  }
  const out = await call('review_venue_claim', {
    p_claim_id: claimId,
    p_decision: cmd === 'approved' || cmd === 'approve' ? 'approved' : 'rejected',
    p_note: note || null,
  });
  console.log(
    cmd === 'approve'
      ? `approved ${out.id}: owner membership granted, venue marked verified`
      : `rejected ${out.id}: nothing changed, the claimant can send another claim`
  );
  process.exit(0);
}

console.error('usage: node scripts/review-claims.mjs <list [--all] | approve <id> [note] | reject <id> <reason>>');
process.exit(1);
