import { describe, expect, it } from 'vitest';
import { claimErrorMessage, claimView } from '../claims';

describe('claimView', () => {
  it('hides the button for an active member', () => {
    expect(claimView({ signedIn: true, isMember: true, claim: null })).toEqual({ kind: 'hidden' });
  });

  it('asks a signed-out visitor to sign in', () => {
    expect(claimView({ signedIn: false, isMember: false, claim: null })).toEqual({ kind: 'signed_out' });
  });

  it('offers a claim to a signed-in non-member with no claim', () => {
    expect(claimView({ signedIn: true, isMember: false, claim: null })).toEqual({ kind: 'claim' });
  });

  it('shows pending while a claim waits for review', () => {
    expect(
      claimView({ signedIn: true, isMember: false, claim: { status: 'pending', review_note: null } })
    ).toEqual({ kind: 'pending' });
  });

  it('offers another claim after a rejection and carries the reason', () => {
    expect(
      claimView({
        signedIn: true,
        isMember: false,
        claim: { status: 'rejected', review_note: 'No proof this account speaks for the venue.' },
      })
    ).toEqual({ kind: 'rejected', reviewNote: 'No proof this account speaks for the venue.' });
  });

  it('offers a claim again when an approved claim has no membership behind it', () => {
    expect(
      claimView({ signedIn: true, isMember: false, claim: { status: 'approved', review_note: null } })
    ).toEqual({ kind: 'claim' });
  });
});

describe('claimErrorMessage', () => {
  it('maps known server codes to sentences', () => {
    expect(claimErrorMessage(new Error('claim_pending'))).toMatch(/already have a claim/i);
    expect(claimErrorMessage(new Error('invalid_contact'))).toMatch(/phone number, email or handle/i);
    expect(claimErrorMessage(new Error('rate_limited'))).toMatch(/too many claims/i);
  });

  it('falls back to the raw message, then to a generic one', () => {
    expect(claimErrorMessage(new Error('boom'))).toBe('boom');
    expect(claimErrorMessage(null)).toBe('Could not send the claim.');
  });
});
