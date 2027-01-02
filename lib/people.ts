/**
 * People search on Discover: find a diner by handle or display name so there is
 * a way to reach a friend's passport and follow them.
 *
 * Two lookups, merged here: an RLS-filtered fuzzy match over public profiles,
 * and an exact handle lookup through `get_profile`, which also resolves private
 * accounts (their passport is locked, the follow control still works). Pure so
 * the normalisation, the filter grammar and the merge are testable; lib/social.ts
 * does the requests.
 */

/** How many people a search offers before it asks for a narrower term. */
export const PEOPLE_SEARCH_LIMIT = 8;

/** Shortest term worth a query: one letter matches most accounts. */
export const PEOPLE_MIN_QUERY = 2;

export interface PersonResult {
  handle: string;
  display_name: string | null;
  city: string | null;
  /** Private accounts resolve by exact handle only, and show no profile fields. */
  is_private: boolean;
}

/**
 * What the diner typed, made safe to search with: trim, drop a leading `@`
 * (people copy handles with it), lowercase so `Kora` and `kora` match, collapse
 * runs of whitespace and cap the length.
 */
export function normalizePeopleQuery(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, 40)
    .trim();
}

/**
 * Whether the term can be a handle at all (`^[a-z0-9_]{3,20}$`, the constraint
 * on profiles.handle). Only then is the exact lookup worth a request: it can
 * reach a private account, which the fuzzy match cannot.
 */
export function isHandleTerm(term: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(term);
}

/**
 * PostgREST `or` filter matching a handle or a display name. Wildcards and the
 * filter grammar are stripped: a comma would end the term, `%` and `*` would
 * turn a typo into every account. Returns '' when nothing searchable is left,
 * which the caller reads as "do not query".
 */
export function peopleFilter(raw: string): string {
  const term = normalizePeopleQuery(raw).replace(/[,()"\\%*:]/g, '');
  if (term.length < PEOPLE_MIN_QUERY) return '';
  return `handle.ilike.%${term}%,display_name.ilike.%${term}%`;
}

/**
 * Joins the two lookups into one list: the exact handle first (it is the one
 * the diner asked for by name), then the fuzzy matches, never the same handle
 * twice. Blocked handles are dropped before this runs.
 */
export function mergePeople(fuzzy: PersonResult[], exact: PersonResult | null): PersonResult[] {
  const seen = new Set<string>();
  const out: PersonResult[] = [];
  for (const person of exact ? [exact, ...fuzzy] : fuzzy) {
    if (seen.has(person.handle)) continue;
    seen.add(person.handle);
    out.push(person);
  }
  return out;
}

