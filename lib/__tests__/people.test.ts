import { describe, expect, it } from 'vitest';
import {
  isHandleTerm,
  mergePeople,
  normalizePeopleQuery,
  peopleFilter,
  type PersonResult,
} from '@/lib/people';

const person = (handle: string, extra: Partial<PersonResult> = {}): PersonResult => ({
  handle,
  display_name: handle.toUpperCase(),
  city: null,
  is_private: false,
  ...extra,
});

describe('normalizePeopleQuery', () => {
  it('drops the at sign people copy with the handle', () => {
    expect(normalizePeopleQuery('@banana')).toBe('banana');
    expect(normalizePeopleQuery('  @@@Meera_2  ')).toBe('meera_2');
  });

  it('lowercases, collapses whitespace and caps the length', () => {
    expect(normalizePeopleQuery('  Test   Owner ')).toBe('test owner');
    expect(normalizePeopleQuery('x'.repeat(80))).toHaveLength(40);
  });

  it('handles an empty string', () => {
    expect(normalizePeopleQuery('   ')).toBe('');
  });
});

describe('peopleFilter', () => {
  it('matches handle or display name', () => {
    expect(peopleFilter('banana')).toBe('handle.ilike.%banana%,display_name.ilike.%banana%');
    expect(peopleFilter('@Test Owner')).toBe(
      'handle.ilike.%test owner%,display_name.ilike.%test owner%'
    );
  });

  it('refuses a term too short to be useful', () => {
    expect(peopleFilter('')).toBe('');
    expect(peopleFilter('@')).toBe('');
    expect(peopleFilter('m')).toBe('');
    expect(peopleFilter('  a ')).toBe('');
  });

  it('strips the filter grammar and the like wildcards', () => {
    // A comma would end the term, % and * would match every account.
    expect(peopleFilter('a,b')).toBe('handle.ilike.%ab%,display_name.ilike.%ab%');
    expect(peopleFilter('%')).toBe('');
    expect(peopleFilter('**')).toBe('');
    expect(peopleFilter('kor(a)')).toBe('handle.ilike.%kora%,display_name.ilike.%kora%');
    expect(peopleFilter('a"b')).toBe('handle.ilike.%ab%,display_name.ilike.%ab%');
  });
});

describe('isHandleTerm', () => {
  it('accepts what the profiles.handle constraint accepts', () => {
    expect(isHandleTerm('banana')).toBe(true);
    expect(isHandleTerm('u_1234abcd')).toBe(true);
    expect(isHandleTerm('ab')).toBe(false);
    expect(isHandleTerm('a'.repeat(21))).toBe(false);
    expect(isHandleTerm('test owner')).toBe(false);
    expect(isHandleTerm('@banana')).toBe(false);
  });
});

describe('mergePeople', () => {
  it('puts the exact handle first and never repeats a handle', () => {
    const merged = mergePeople(
      [person('diner'), person('owner')],
      person('owner', { display_name: 'Test Owner' })
    );
    expect(merged.map((p) => p.handle)).toEqual(['owner', 'diner']);
    expect(merged[0].display_name).toBe('Test Owner');
  });

  it('keeps private accounts, which only the exact lookup can find', () => {
    const merged = mergePeople([], person('u1234abcd', { display_name: null, is_private: true }));
    expect(merged).toHaveLength(1);
    expect(merged[0].is_private).toBe(true);
    expect(merged[0].display_name).toBeNull();
  });

  it('returns the fuzzy matches when the exact lookup found nothing', () => {
    expect(mergePeople([person('meera')], null)).toEqual([person('meera')]);
  });
});
