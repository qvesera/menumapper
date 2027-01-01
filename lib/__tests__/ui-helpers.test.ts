import { describe, expect, it } from 'vitest';
import { NAV_DESTINATIONS, activeNavId } from '@/lib/nav';
import { avatarTone, initialsFor } from '@/lib/avatar';

describe('bottom nav active slot', () => {
  it('maps each destination href to its own slot', () => {
    expect(activeNavId('/venues')).toBe('discover');
    expect(activeNavId('/feed')).toBe('feed');
    expect(activeNavId('/table')).toBe('table');
    expect(activeNavId('/passport')).toBe('passport');
    expect(activeNavId('/settings')).toBe('settings');
  });

  it('keeps the slot active on nested routes and query strings', () => {
    expect(activeNavId('/venue/kora-bistro')).toBe('discover');
    expect(activeNavId('/table/ABC123')).toBe('table');
    expect(activeNavId('/u/banana')).toBe('passport');
    expect(activeNavId('/u/banana/connections')).toBe('passport');
    expect(activeNavId('/feed?filter=liked')).toBe('feed');
    expect(activeNavId('/settings/')).toBe('settings');
  });

  it('returns null where the nav is hidden', () => {
    expect(activeNavId('/owner')).toBeNull();
    expect(activeNavId('/owner/kora-bistro')).toBeNull();
    expect(activeNavId('/login')).toBeNull();
    expect(activeNavId('/')).toBeNull();
  });

  it('has five unique destinations', () => {
    expect(NAV_DESTINATIONS).toHaveLength(5);
    expect(new Set(NAV_DESTINATIONS.map((d) => d.href)).size).toBe(5);
    expect(new Set(NAV_DESTINATIONS.map((d) => d.id)).size).toBe(5);
  });
});

describe('avatar helpers', () => {
  it('picks a stable tone from the seed', () => {
    expect(avatarTone('member_1')).toBe(avatarTone('member_1'));
    expect(avatarTone('banana')).toBe(avatarTone('banana'));
    expect(avatarTone('a')).toMatch(/^bg-/);
  });

  it('derives up to two initials', () => {
    expect(initialsFor('Aarav Sharma')).toBe('AS');
    expect(initialsFor('meera')).toBe('M');
    expect(initialsFor('Ana Maria Lopez')).toBe('AM');
    expect(initialsFor('   ')).toBe('?');
  });
});
