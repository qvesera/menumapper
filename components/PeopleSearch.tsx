'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { socialApi, socialErrorMessage } from '@/lib/social';
import { normalizePeopleQuery, PEOPLE_MIN_QUERY, type PersonResult } from '@/lib/people';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/surface';

/**
 * Find a diner by handle or display name, so Discover can reach their passport
 * and follow them. Public profiles only: the answer is whatever row level
 * security allows, which for a signed-out visitor is none.
 */
export function PeopleSearch({ signedIn }: { signedIn: boolean }) {
  const db = useMemo(() => createClient(), []);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{
    term: string;
    people: PersonResult[];
    error: string | null;
  } | null>(null);
  const latestRequest = useRef(0);

  const term = normalizePeopleQuery(query);
  const searchable = signedIn && term.length >= PEOPLE_MIN_QUERY;
  // Only a result for the term on screen counts: an answer for an earlier term
  // is stale, and showing "Searching…" until the new one lands is the whole
  // loading state.
  const settled = result && result.term === term ? result : null;

  useEffect(() => {
    if (!searchable) return;

    const requestId = latestRequest.current + 1;
    latestRequest.current = requestId;

    // Debounce: a handle is typed letter by letter and every key would be a query.
    const timer = window.setTimeout(() => {
      socialApi
        .searchPeople(db, term)
        .then((rows) => {
          if (latestRequest.current !== requestId) return;
          setResult({ term, people: rows, error: null });
        })
        .catch((err) => {
          if (latestRequest.current !== requestId) return;
          setResult({ term, people: [], error: socialErrorMessage(err) });
        });
    }, 250);

    return () => window.clearTimeout(timer);
  }, [db, searchable, term]);

  return (
    <section className="space-y-2">
      <label
        htmlFor="peopleSearch"
        className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted"
      >
        Find people
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
        <input
          id="peopleSearch"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search a username or name, like @banana"
          aria-label="Find people by username"
          autoComplete="off"
          className="w-full rounded-xl border border-line bg-card py-2.5 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        />
      </div>

      {!signedIn ? (
        <p className="text-[11px] text-ink-muted">
          Browsing as guest.{' '}
          <Link href="/login?next=/venues" className="font-semibold text-accent hover:underline">
            Sign in
          </Link>{' '}
          to find and follow people by username.
        </p>
      ) : term.length < PEOPLE_MIN_QUERY ? (
        <p className="text-[11px] text-ink-muted">
          Type at least {PEOPLE_MIN_QUERY} characters of a username or display name.
        </p>
      ) : settled?.error ? (
        <p role="alert" className="text-[11px] font-semibold text-danger">
          {settled.error}
        </p>
      ) : !settled ? (
        <p className="text-[11px] text-ink-muted">Searching…</p>
      ) : settled.people.length === 0 ? (
        <p className="text-[11px] text-ink-muted">
          No one matches “{term}”. A username has to be typed in full to find a private profile.
        </p>
      ) : (
        <ul className="space-y-2" aria-label="People">
          {settled.people.map((person) => (
            <li key={person.handle}>
              <Link href={`/u/${person.handle}`} className="block">
                <Card className="flex items-center gap-2.5 py-2.5 transition-colors duration-150 hover:border-accent/50">
                  <Avatar name={person.display_name ?? person.handle} seed={person.handle} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-ink">
                      {person.display_name ?? `@${person.handle}`}
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">
                      @{person.handle}
                      {person.city ? ` · ${person.city}` : ''}
                      {person.is_private ? ' · private profile' : ''}
                    </p>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
