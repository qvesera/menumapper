'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, MapPin, Clock } from 'lucide-react';
import type { Venue } from '@/lib/repo';
import { AddPlaceSheet } from '@/components/AddPlaceSheet';
import {
  CUISINES,
  PRICE_BANDS,
  VENUE_KINDS,
  cuisineLabel,
  kindLabel,
  priceBandLabel,
} from '@/lib/taxonomy';

export function VenuesBrowser({ venues, signedIn }: { venues: Venue[]; signedIn: boolean }) {
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState('');
  const [cuisineFilter, setCuisineFilter] = useState('');
  const [priceFilter, setPriceFilter] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return venues.filter((v) => {
      if (kindFilter && (v.kindSlug ?? 'restaurant') !== kindFilter) return false;
      if (cuisineFilter && !(v.cuisines ?? []).includes(cuisineFilter)) return false;
      if (priceFilter && v.priceBand !== priceFilter) return false;
      if (!q) return true;
      const haystack = [
        v.name,
        v.area,
        v.city ?? '',
        v.cuisine,
        kindLabel(v.kindSlug),
        ...(v.cuisines ?? []).map(cuisineLabel),
      ];
      return haystack.some((field) => field.toLowerCase().includes(q));
    });
  }, [venues, query, kindFilter, cuisineFilter, priceFilter]);

  return (
    <div className="flex-1 overflow-y-auto pb-24 px-4 py-6 space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold tracking-tight">Discover</h2>
        <span className="text-xs font-bold text-[#6E6259]">
          {filtered.length} venue{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6E6259]" />
        <input
          id="venueSearch"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, area or cuisine…"
          aria-label="Search venues"
          className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#EBE4DA] bg-white text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
        />
      </div>

      {!signedIn ? (
        <p className="rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] px-3 py-2 text-[11px] text-[#6E6259]">
          Browsing as guest.{' '}
          <Link href="/login" className="font-semibold text-[#8C4A32] hover:underline">
            Sign in
          </Link>{' '}
          to keep a dish log.
        </p>
      ) : (
        <p className="text-[11px] text-[#6E6259]">
          Run a venue?{' '}
          <Link href="/owner" className="font-semibold text-[#8C4A32] hover:underline">
            Open the owner console
          </Link>
        </p>
      )}

      <AddPlaceSheet signedIn={signedIn} />

      <div className="grid grid-cols-3 gap-2">
        <select
          aria-label="Filter by place type"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          className="rounded-xl border border-[#EBE4DA] bg-white px-2 py-2 text-[11px] font-semibold text-[#231B16]"
        >
          <option value="">All types</option>
          {VENUE_KINDS.map((k) => (
            <option key={k.slug} value={k.slug}>
              {k.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by cuisine"
          value={cuisineFilter}
          onChange={(e) => setCuisineFilter(e.target.value)}
          className="rounded-xl border border-[#EBE4DA] bg-white px-2 py-2 text-[11px] font-semibold text-[#231B16]"
        >
          <option value="">All cuisines</option>
          {CUISINES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by price band"
          value={priceFilter}
          onChange={(e) => setPriceFilter(e.target.value)}
          className="rounded-xl border border-[#EBE4DA] bg-white px-2 py-2 text-[11px] font-semibold text-[#231B16]"
        >
          <option value="">Any price</option>
          {PRICE_BANDS.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="text-center py-12 text-[#6E6259] text-sm">
            {venues.length === 0 ? 'No venues available yet.' : 'No venues match that search.'}
          </div>
        ) : (
          filtered.map((v) => (
            <Link key={v.id} href={`/venue/${v.slug}`} className="block">
              <article className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-white border border-[#EBE4DA] hover:border-[#C85A32]/50 transition active:bg-[#FAF7F2]">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
                      {kindLabel(v.kindSlug)}
                      {v.priceBand ? ` · ${priceBandLabel(v.priceBand)}` : ''}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-[#C85A32]" />
                    <span className="text-xs font-semibold text-[#6E6259]">
                      {v.isSample ? 'Sample data' : v.verificationStatus === 'verified' ? 'Verified venue' : 'Community venue'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#231B16] mt-0.5 truncate">{v.name}</h3>
                  <p className="text-[11px] text-[#6E6259] mt-1">
                    {[
                      (v.cuisines ?? []).map(cuisineLabel).filter(Boolean).join(', ') || v.cuisine,
                      [v.area, v.city].filter(Boolean).join(', '),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-right text-[#A64422]">
                  <Clock className="w-3 h-3" />
                  <MapPin className="w-3 h-3" />
                </div>
              </article>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
