import type { SupabaseClient } from '@supabase/supabase-js';

export type ClaimStatus = 'pending' | 'approved' | 'rejected';

export interface VenueClaim {
  id: string;
  status: ClaimStatus;
  contact: string;
  note: string;
  review_note: string | null;
  created_at: string;
}

const MESSAGES: Record<string, string> = {
  auth_required: 'Sign in to claim this venue.',
  venue_not_found: 'That venue no longer exists.',
  already_member: 'You already manage this venue.',
  invalid_contact: 'Add a phone number, email or handle we can reach you on (5 to 120 characters).',
  invalid_note: 'Keep the note under 500 characters.',
  claim_pending: 'You already have a claim waiting for review.',
  rate_limited: 'Too many claims in the last day. Try again tomorrow.',
};

export function claimErrorMessage(err: unknown): string {
  const raw = (err as { message?: string } | null)?.message ?? '';
  const code = Object.keys(MESSAGES).find((k) => raw.includes(k));
  if (code) return MESSAGES[code];
  return raw || 'Could not send the claim.';
}

export async function submitVenueClaim(
  db: SupabaseClient,
  venueId: string,
  contact: string,
  note: string
): Promise<{ id: string; status: ClaimStatus }> {
  const { data, error } = await db.rpc('submit_venue_claim', {
    p_venue_id: venueId,
    p_contact: contact,
    p_note: note,
  });
  if (error) throw new Error(error.message);
  return data as { id: string; status: ClaimStatus };
}

/** What the venue page shows for "Own this place?". Pure, so it is testable. */
export type ClaimView =
  | { kind: 'hidden' }
  | { kind: 'signed_out' }
  | { kind: 'claim' }
  | { kind: 'pending' }
  | { kind: 'rejected'; reviewNote: string | null };

export function claimView(input: {
  signedIn: boolean;
  isMember: boolean;
  claim: Pick<VenueClaim, 'status' | 'review_note'> | null;
}): ClaimView {
  if (input.isMember) return { kind: 'hidden' };
  if (!input.signedIn) return { kind: 'signed_out' };
  if (input.claim?.status === 'pending') return { kind: 'pending' };
  if (input.claim?.status === 'rejected') {
    return { kind: 'rejected', reviewNote: input.claim.review_note ?? null };
  }
  return { kind: 'claim' };
}
