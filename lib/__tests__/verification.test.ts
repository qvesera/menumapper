import { describe, it, expect } from 'vitest';
import { computeFreshness, canVote, freshnessLabel, voteLabel } from '../verification';

describe('computeFreshness', () => {
  it('unverified below thresholds', () => {
    expect(computeFreshness(0, 0)).toBe('unverified');
    expect(computeFreshness(2, 0)).toBe('unverified');
  });

  it('fresh at three accurate votes', () => {
    expect(computeFreshness(3, 0)).toBe('fresh');
    expect(computeFreshness(5, 0)).toBe('fresh');
  });

  it('one changed vote flags stale even with many accurate votes', () => {
    expect(computeFreshness(0, 1)).toBe('stale');
    expect(computeFreshness(10, 1)).toBe('stale');
  });
});

describe('canVote', () => {
  it('requires at least one logged dish', () => {
    expect(canVote(0)).toBe(false);
    expect(canVote(1)).toBe(true);
  });
});

describe('labels', () => {
  it('describes each state', () => {
    expect(freshnessLabel('unverified', { accurateCount: 0, changedCount: 0 })).toBe('Not verified yet');
    expect(freshnessLabel('fresh', { accurateCount: 3, changedCount: 0 })).toBe('Verified accurate by 3 diners');
    expect(freshnessLabel('stale', { accurateCount: 0, changedCount: 1 })).toBe(
      'Menu marked changed by 1 diner'
    );
    expect(freshnessLabel('stale', { accurateCount: 0, changedCount: 2 })).toBe(
      'Menu marked changed by 2 diners'
    );
    expect(freshnessLabel('unverified', { accurateCount: 1, changedCount: 0 })).toBe(
      '1 accurate · 0 changed'
    );
  });

  it('vote label', () => {
    expect(voteLabel('accurate')).toContain('accurate');
    expect(voteLabel('changed')).toContain('changed');
    expect(voteLabel(null)).toBe('');
  });
});
