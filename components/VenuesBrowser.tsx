'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { Venue } from '@/lib/repo';
import { initialsFor } from '@/lib/avatar';
import { placeLocation } from '@/lib/place';
import { AddPlaceSheet } from '@/components/AddPlaceSheet';
import { PeopleSearch } from '@/components/PeopleSearch';
import { Card, EmptyState } from '@/components/ui/surface';
import { Chip } from '@/components/ui/chip';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/sheet';
import {
  CUISINES,
  PRICE_BANDS,
  VENUE_KINDS,
  cuisineLabel,
  kindLabel,
  priceBandLabel,
} from '@/lib/taxonomy';

/** POC discover view: search, kind chips, filter sheet and venue cards. */
export function VenuesBrowser({
  venues,
  signedIn,
  triedBySlug = {},
}: {
  venues: Venue[];
  signedIn: boolean;
  triedBySlug?: Record<string, number>;
}) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [price, setPrice] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return venues.filter((venue) => {
      if (kind && (venue.kindSlug ?? 'restaurant') !== kind) return false;
      if (cuisine && !(venue.cuisines ?? []).includes(cuisine)) return false;
      if (price && venue.priceBand !== price) return false;
      if (!q) return true;
      const haystack = [
        venue.name,
        venue.area,
        venue.city ?? '',
        venue.cuisine,
        kindLabel(venue.kindSlug),
        ...(venue.cuisines ?? []).map(cuisineLabel),
      ];
      return haystack.some((field) => field.toLowerCase().includes(q));
    });
  }, [venues, query, kind, cuisine, price]);

  const activeFilters = (cuisine ? 1 : 0) + (price ? 1 : 0);

  return (
    <div className="space-y-3 px-4 py-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
        <input
          id="venueSearch"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, area or cuisine…"
          aria-label="Search venues"
          className="w-full rounded-xl border border-line bg-card py-2.5 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        />
      </div>

      {/* Horizontal chip rail: the scroll container is 44px tall so the chip's
          44px tap target fits inside it, and overflow-y-hidden keeps a vertical
          scrollbar (and a diagonal swipe) from stealing the gesture. */}
      <div className="no-scrollbar -mx-4 -my-2 flex touch-pan-x items-center gap-1.5 overflow-x-auto overflow-y-hidden px-4 py-2">
        <Chip active={kind === ''} onClick={() => setKind('')}>
          All
        </Chip>
        {VENUE_KINDS.map((option) => (
          <Chip key={option.slug} active={kind === option.slug} onClick={() => setKind(option.slug)}>
            {option.label}
          </Chip>
        ))}
      </div>

      <PeopleSearch signedIn={signedIn} />

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-ink-muted">
          {filtered.length} venue{filtered.length === 1 ? '' : 's'}
        </p>
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-[11px] font-semibold text-ink"
        >
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" /> Filters
          {activeFilters > 0 ? ` (${activeFilters})` : ''}
        </button>
      </div>

      {!signedIn ? (
        <p className="rounded-xl border border-line bg-cream px-3 py-2 text-[11px] text-ink-muted">
          Browsing as guest.{' '}
          <Link href="/login" className="font-semibold text-accent hover:underline">
            Sign in
          </Link>{' '}
          to keep a dish log.
        </p>
      ) : (
        <p className="text-[11px] text-ink-muted">
          Run a venue?{' '}
          <Link href="/owner" className="font-semibold text-accent hover:underline">
            Open the owner console
          </Link>
        </p>
      )}

      <AddPlaceSheet signedIn={signedIn} />

      {filtered.length === 0 ? (
        <EmptyState
          title={venues.length === 0 ? 'No venues yet' : 'No venues match that search'}
          body={
            venues.length === 0
              ? 'Add the first place and diners can start checking off dishes.'
              : 'Try a different kind, or clear the filters.'
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((venue) => {
            const tried = triedBySlug[venue.slug] ?? 0;
            return (
              <Link key={venue.id} href={`/venue/${venue.slug}`} className="block">
                <Card className="flex items-center gap-3 p-3 transition-colors duration-150 hover:border-accent/50">
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#3A2820] to-[#1E1510] text-sm font-extrabold text-white"
                  >
                    {initialsFor(venue.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-sm font-bold text-ink">{venue.name}</h3>
                      {venue.verificationStatus === 'verified' && (
                        <ShieldCheck
                          className="h-3.5 w-3.5 shrink-0 text-verified"
                          aria-label="Verified venue"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                      {[
                        kindLabel(venue.kindSlug),
                        venue.priceBand ? priceBandLabel(venue.priceBand) : '',
                        (venue.cuisines ?? []).map(cuisineLabel).filter(Boolean).join(', ') ||
                          venue.cuisine,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-ink-muted">
                      {placeLocation(venue.area, venue.city)}
                      {venue.isSample ? ' · Sample data' : ''}
                    </p>
                  </div>
                  {tried > 0 && (
                    <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold tabular-nums text-accent-dark">
                      {tried} tried
                    </span>
                  )}
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} label="Filter venues">
        <div className="space-y-4 pt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold tracking-tight text-ink">Filters</h2>
            <button
              type="button"
              onClick={() => {
                setCuisine('');
                setPrice('');
              }}
              className="text-[11px] font-semibold text-accent hover:underline"
            >
              Clear
            </button>
          </div>
          <fieldset>
            <legend className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Cuisine
            </legend>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CUISINES.map((option) => (
                <Chip
                  key={option.slug}
                  active={cuisine === option.slug}
                  onClick={() => setCuisine(cuisine === option.slug ? '' : option.slug)}
                >
                  {option.label}
                </Chip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Price band
            </legend>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRICE_BANDS.map((band) => (
                <Chip
                  key={band.slug}
                  active={price === band.slug}
                  onClick={() => setPrice(price === band.slug ? '' : band.slug)}
                >
                  {band.label}
                </Chip>
              ))}
            </div>
          </fieldset>
          <Button className="w-full" onClick={() => setFiltersOpen(false)}>
            Show {filtered.length} venue{filtered.length === 1 ? '' : 's'}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
