import type { SupabaseClient } from '@supabase/supabase-js';

export type ProposalStatus = 'open' | 'verified' | 'disputed';
export type ProposalVote = 'confirm' | 'dispute';

export interface DishProposal {
  id: string;
  venue_id: string;
  proposed_by: string;
  name: string;
  description: string;
  price_minor: number;
  dietary: 'veg' | 'nonveg';
  image_paths: string[];
  category_slug: string;
  venue_dish_id?: string | null;
  status: ProposalStatus;
  verified_at: string | null;
  created_at: string;
  confirm_count: number;
  dispute_count: number;
  my_vote: ProposalVote | null;
}

export const CONFIRM_THRESHOLD = 3;

const MESSAGES: Record<string, string> = {
  auth_required: 'Sign in first.',
  venue_not_found: 'Venue not found.',
  invalid_name: 'Enter a dish name (max 120 characters).',
  invalid_price: 'That price looks wrong — use 320 or 320.50.',
  invalid_dietary: 'Pick veg or non-veg.',
  invalid_description: 'Details are too long (max 300 characters).',
  invalid_image_path: 'Those images belong to someone else.',
  too_many_images: 'At most 5 images.',
  rate_limited: 'Too many actions in the last hour — try again later.',
  proposal_not_found: 'That dish suggestion no longer exists.',
  cannot_vote_own_proposal: 'You added this — other diners confirm it.',
  not_allowed: 'You can only change your own suggestion.',
  invalid_vote: 'Unknown vote.',
  invalid_category: 'Pick a category from the list.',
};

export function proposalErrorMessage(err: unknown): string {
  const raw = (err as { message?: string } | null)?.message ?? '';
  const code = Object.keys(MESSAGES).find((k) => raw.includes(k));
  if (code) return MESSAGES[code];
  return raw || 'Something went wrong.';
}

/** Proposer cannot vote on their own proposal; guests cannot vote at all. */
export function canVoteOnProposal(proposal: Pick<DishProposal, 'proposed_by'>, viewerId: string | null): boolean {
  return Boolean(viewerId) && viewerId !== proposal.proposed_by;
}

export function proposalProgressLabel(proposal: Pick<DishProposal, 'status' | 'confirm_count' | 'dispute_count'>): string {
  if (proposal.status === 'verified') {
    return `Verified by ${proposal.confirm_count} diners`;
  }
  if (proposal.status === 'disputed') {
    return `Disputed by ${proposal.dispute_count} diner${proposal.dispute_count === 1 ? '' : 's'}`;
  }
  const need = Math.max(0, CONFIRM_THRESHOLD - proposal.confirm_count);
  return `${proposal.confirm_count}/${CONFIRM_THRESHOLD} confirmations — needs ${need} more`;
}

export const communityApi = {
  async propose(
    db: SupabaseClient,
    input: {
      venueId: string;
      name: string;
      priceMinor: number | null;
      dietary: 'veg' | 'nonveg';
      description?: string;
      imagePaths?: string[];
      category?: string;
    }
  ): Promise<{ id: string; merged: boolean }> {
    const { data, error } = await db.rpc('propose_dish', {
      p_venue_id: input.venueId,
      p_name: input.name,
      p_price_minor: input.priceMinor,
      p_dietary: input.dietary,
      p_description: input.description ?? '',
      p_image_paths: input.imagePaths ?? [],
      p_category: input.category ?? 'other',
    });
    if (error) throw new Error(error.message);
    return data as { id: string; merged: boolean };
  },

  async vote(
    db: SupabaseClient,
    proposalId: string,
    vote: ProposalVote
  ): Promise<{ status: ProposalStatus; confirm_count: number; dispute_count: number }> {
    const { data, error } = await db.rpc('vote_dish_proposal', {
      p_proposal_id: proposalId,
      p_vote: vote,
    });
    if (error) throw new Error(error.message);
    return data as { status: ProposalStatus; confirm_count: number; dispute_count: number };
  },

  async withdraw(db: SupabaseClient, proposalId: string): Promise<void> {
    const { error } = await db.rpc('withdraw_dish_proposal', { p_proposal_id: proposalId });
    if (error) throw new Error(error.message);
  },
};
