import type { MenuFreshness, VerificationVote } from './types';

/**
 * Community menu-currency thresholds (v1 roadmap §6):
 * 3 "still accurate" votes mark a menu fresh, 1 "changed" vote flags it stale.
 * Mirrors the SQL view `menu_version_verification_counts`.
 */
export const ACCURATE_THRESHOLD = 3;
export const CHANGED_THRESHOLD = 1;

export function computeFreshness(
  accurateCount: number,
  changedCount: number
): MenuFreshness {
  if (changedCount >= CHANGED_THRESHOLD) return 'stale';
  if (accurateCount >= ACCURATE_THRESHOLD) return 'fresh';
  return 'unverified';
}

/** A diner may vote only after logging at least one dish at the venue. */
export function canVote(triedCount: number): boolean {
  return triedCount >= 1;
}

export function freshnessLabel(
  freshness: MenuFreshness,
  counts: { accurateCount: number; changedCount: number }
): string {
  if (freshness === 'stale') {
    return `Menu marked changed by ${counts.changedCount} diner${
      counts.changedCount === 1 ? '' : 's'
    }`;
  }
  if (freshness === 'fresh') {
    return `Verified accurate by ${counts.accurateCount} diners`;
  }
  if (counts.accurateCount + counts.changedCount === 0) return 'Not verified yet';
  return `${counts.accurateCount} accurate · ${counts.changedCount} changed`;
}

export function voteLabel(vote: VerificationVote | null): string {
  if (vote === 'accurate') return 'You marked this menu accurate';
  if (vote === 'changed') return 'You reported this menu changed';
  return '';
}
