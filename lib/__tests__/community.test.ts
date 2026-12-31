import { describe, it, expect } from 'vitest';
import {
  canVoteOnProposal,
  proposalErrorMessage,
  proposalProgressLabel,
  CONFIRM_THRESHOLD,
} from '../community';

describe('canVoteOnProposal', () => {
  it('blocks guests and the proposer', () => {
    expect(canVoteOnProposal({ proposed_by: 'u1' }, null)).toBe(false);
    expect(canVoteOnProposal({ proposed_by: 'u1' }, 'u1')).toBe(false);
  });

  it('allows other signed-in users', () => {
    expect(canVoteOnProposal({ proposed_by: 'u1' }, 'u2')).toBe(true);
  });
});

describe('proposalProgressLabel', () => {
  it('shows progress while open', () => {
    expect(CONFIRM_THRESHOLD).toBe(3);
    expect(proposalProgressLabel({ status: 'open', confirm_count: 1, dispute_count: 0 })).toBe(
      '1/3 confirmations — needs 2 more'
    );
    expect(proposalProgressLabel({ status: 'open', confirm_count: 2, dispute_count: 0 })).toBe(
      '2/3 confirmations — needs 1 more'
    );
  });

  it('describes verified and disputed', () => {
    expect(proposalProgressLabel({ status: 'verified', confirm_count: 3, dispute_count: 0 })).toBe(
      'Verified by 3 diners'
    );
    expect(proposalProgressLabel({ status: 'disputed', confirm_count: 2, dispute_count: 1 })).toBe(
      'Disputed by 1 diner'
    );
    expect(proposalProgressLabel({ status: 'disputed', confirm_count: 0, dispute_count: 2 })).toBe(
      'Disputed by 2 diners'
    );
  });
});

describe('proposalErrorMessage', () => {
  it('maps API codes', () => {
    expect(proposalErrorMessage(new Error('cannot_vote_own_proposal'))).toMatch(/other diners confirm/i);
    expect(proposalErrorMessage(new Error('rate_limited'))).toMatch(/too many actions/i);
    expect(proposalErrorMessage(new Error('invalid_price'))).toMatch(/price looks wrong/i);
  });

  it('falls back to the raw message', () => {
    expect(proposalErrorMessage(new Error('weird'))).toBe('weird');
    expect(proposalErrorMessage(null)).toBe('Something went wrong.');
  });
});
