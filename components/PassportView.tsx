'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import type { ProfileStats, ProfileViewer, PublicProfile } from '@/lib/social';
import { Card, EmptyState } from '@/components/ui/surface';
import { Avatar } from '@/components/ui/avatar';
import { Chip } from '@/components/ui/chip';
import { Stars } from '@/components/ui/stars';
import { filterPassportPlaces, groupPassportPlaces, type PassportFilter } from '@/lib/passport';
import { ReviewCard, type ReviewLog } from '@/components/social/ReviewCard';

export interface PassportFavourite {
  id: string;
  name: string;
  venueName: string;
  venueSlug: string;
}

interface PassportViewProps {
  profile: PublicProfile;
  stats: ProfileStats;
  viewer: ProfileViewer;
  favourites: PassportFavourite[];
  logs: ReviewLog[];
  viewerId: string;
}

/** POC food passport: dark header card, stats, favourites, place accordion and activity. */
export function PassportView({
  profile,
  stats,
  viewer,
  favourites,
  logs,
  viewerId,
}: PassportViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PassportFilter>('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  const places = useMemo(() => groupPassportPlaces(logs), [logs]);
  const visiblePlaces = filterPassportPlaces(places, filter, query);

  return (
    <div className="space-y-3.5 px-4 py-4">
      <section className="rounded-2xl bg-ink p-4 text-white shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={profile.display_name} seed={profile.handle} size="lg" className="ring-2 ring-white/15" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-tight">{profile.display_name}</h1>
              <p className="mt-0.5 truncate text-[11px] text-white/75">
                @{profile.handle}
                {profile.city ? ` · ${profile.city}` : ''} · active since{' '}
                {new Date(profile.created_at).getFullYear()}
              </p>
            </div>
          </div>
        </div>
        {profile.bio && <p className="mt-3 text-[11px] leading-relaxed text-white/80">{profile.bio}</p>}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
          <div>
            <p className="text-base font-extrabold tabular-nums text-[#F5A888]">{stats.venues}</p>
            <p className="text-[9px] uppercase tracking-wide text-white/70">Places</p>
          </div>
          <div>
            <p className="text-base font-extrabold tabular-nums text-white">{stats.dishes}</p>
            <p className="text-[9px] uppercase tracking-wide text-white/70">Dishes tried</p>
          </div>
          <div>
            <p className="text-base font-extrabold tabular-nums text-[#F5B041]">
              {stats.avg_rating === null ? '-' : `${stats.avg_rating}★`}
            </p>
            <p className="text-[9px] uppercase tracking-wide text-white/70">Avg rating</p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
        <Link href={`/u/${profile.handle}/connections`} className="text-accent hover:underline">
          {stats.followers} follower{stats.followers === 1 ? '' : 's'}
        </Link>
        <span className="text-[#C9BDB0]">·</span>
        <Link href={`/u/${profile.handle}/connections`} className="text-accent hover:underline">
          {stats.following} following
        </Link>
        <span className="text-[#C9BDB0]">·</span>
        <span className="text-ink-muted">{stats.reviews} reviews</span>
      </div>

      {viewer.is_self && viewer.pending_requests > 0 && (
        <Link
          href={`/u/${profile.handle}/connections`}
          className="block rounded-xl border border-[#F5EFE6] bg-accent-soft px-3 py-2 text-[11px] font-bold text-[#A64422]"
        >
          {viewer.pending_requests} follow request{viewer.pending_requests === 1 ? '' : 's'} waiting →
        </Link>
      )}

      {favourites.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">Favourites</h2>
          <div className="grid grid-cols-2 gap-2">
            {favourites.map((favourite) => (
              <Link key={favourite.id} href={`/venue/${favourite.venueSlug}`} className="block">
                <Card className="py-2.5 transition-colors duration-150 hover:border-accent/50">
                  <p className="truncate text-[12px] font-bold text-ink">{favourite.name}</p>
                  <p className="truncate text-[10px] text-ink-muted">{favourite.venueName}</p>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C7E73]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search visited places or dishes…"
            aria-label="Search visited places or dishes"
            className="w-full rounded-xl border border-[#E5DDD2] bg-white py-2 pl-8 pr-3 text-xs text-ink placeholder:text-[#9B8E83] focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <Chip active={filter === 'all'} count={places.length} onClick={() => setFilter('all')}>
            All Places
          </Chip>
          <Chip active={filter === 'top'} onClick={() => setFilter('top')}>
            4.5★+
          </Chip>
          <Chip active={filter === 'revisit'} onClick={() => setFilter('revisit')}>
            Revisit
          </Chip>
        </div>
      </section>

      {visiblePlaces.length === 0 ? (
        <EmptyState
          title="No places yet"
          body={viewer.is_self ? 'Check off a dish at a venue to start your passport.' : 'Nothing public to show here yet.'}
        />
      ) : (
        <div className="space-y-2.5">
          {visiblePlaces.map((place) => {
            const open = expanded === place.slug;
            return (
              <Card key={place.slug} className="overflow-hidden p-0">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setExpanded(open ? null : place.slug)}
                  className="flex w-full items-start justify-between gap-2.5 p-3.5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold text-ink">{place.name}</h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-[#574B42]">
                      <span>{place.dishes.length} dish{place.dishes.length === 1 ? '' : 'es'} tried</span>
                      {place.avg !== null && (
                        <>
                          <span aria-hidden="true">•</span>
                          <span className="inline-flex items-center gap-1 text-star">
                            <Stars value={Math.round(place.avg)} />
                            {place.avg.toFixed(1)}★
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="pt-0.5 text-xs font-bold text-[#8C7E73]" aria-hidden="true">
                    {open ? '▲' : '▼'}
                  </span>
                </button>
                {open && (
                  <div className="space-y-2 border-t border-[#F2ECE3] bg-cream/60 px-3.5 pb-3.5 pt-2">
                    {place.dishes.map((dish, index) => (
                      <div key={`${dish.name}-${index}`} className="rounded-xl border border-line bg-white px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-ink">{dish.name}</span>
                          {dish.rating ? (
                            <Stars value={dish.rating} />
                          ) : (
                            <span className="text-[10px] font-semibold text-ink-muted">Unrated</span>
                          )}
                        </div>
                        {dish.note && <p className="mt-1 text-[11px] text-[#5B4F46]">“{dish.note}”</p>}
                      </div>
                    ))}
                    <Link
                      href={`/venue/${place.slug}`}
                      className="block w-full rounded-xl bg-accent py-2 text-center text-[11px] font-bold text-white transition-transform duration-150 active:scale-[0.98]"
                    >
                      Open venue checklist
                    </Link>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <section className="space-y-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">Recent activity</h2>
        {logs.length === 0 ? (
          <p className="text-[11px] text-ink-muted">
            Nothing logged yet{viewer.is_self ? ': check off a dish to start your diary.' : '.'}
          </p>
        ) : (
          logs.map((log) => (
            <ReviewCard key={log.id} log={log} viewerId={viewerId} showVisibility={viewer.is_self} />
          ))
        )}
      </section>
    </div>
  );
}
