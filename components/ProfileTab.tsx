'use client';

import { MapPin } from 'lucide-react';
import { format } from 'date-fns';
import type { Dish, DishLog } from '@/lib/repo';
import type { VerificationCounts, VisitedVenue } from '@/lib/types';
import { freshnessLabel } from '@/lib/verification';
import { TransferControls } from '@/components/TransferControls';
import Link from 'next/link';
import { cn } from '@/components/ui/utils';

interface ProfileTabProps {
  dishes: Dish[];
  dishLogs: Map<string, DishLog>;
  triedIds: Set<string>;
  verification: VerificationCounts;
  visitedVenues: VisitedVenue[];
  viewer: { id: string; email: string; displayName: string } | null;
  online: boolean;
  onToast: (message: string) => void;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}

export function ProfileTab({
  dishes,
  dishLogs,
  triedIds,
  verification,
  visitedVenues,
  viewer,
  online,
  onToast,
}: ProfileTabProps) {
  const logs = Array.from(dishLogs.values());
  const ratedCount = logs.filter((l) => l.rating).length;
  const notedCount = logs.filter((l) => l.note.trim().length > 0).length;
  const displayName = viewer ? viewer.displayName || viewer.email : 'Guest';

  return (
    <section className="px-4 py-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-[#C85A32]/10 flex items-center justify-center text-[#C85A32] font-extrabold text-lg">
          {initials(displayName)}
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-extrabold tracking-tight truncate">
            {viewer ? displayName : 'Your Food Passport'}
          </h2>
          <p className="text-[11px] text-[#6E6259] truncate">
            {viewer ? viewer.email : 'Sign in to keep a log across devices'}
          </p>
        </div>
        {viewer ? (
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="rounded-xl border border-[#EBE4DA] bg-white px-3 py-1.5 text-[11px] font-bold text-[#231B16] hover:bg-[#FAF7F2]"
            >
              Sign out
            </button>
          </form>
        ) : (
          <Link
            href="/login"
            className="rounded-xl bg-[#C85A32] px-3 py-1.5 text-[11px] font-bold text-white"
          >
            Sign in
          </Link>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E6259]">
            Tried here
          </h3>
          <p className="text-base font-extrabold text-[#231B16] mt-1">
            {triedIds.size}
            <span className="text-[11px] font-bold text-[#6E6259]"> /{dishes.length}</span>
          </p>
        </div>
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E6259]">Rated</h3>
          <p className="text-base font-extrabold text-[#231B16] mt-1">{ratedCount}</p>
        </div>
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E6259]">Notes</h3>
          <p className="text-base font-extrabold text-[#231B16] mt-1">{notedCount}</p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA]">
          <span className="text-[11px] text-[#6E6259]">Menu freshness</span>
          <span
            className={cn(
              'text-xs font-bold',
              verification.freshness === 'stale' ? 'text-[#B83227]' : 'text-[#231B16]'
            )}
          >
            {freshnessLabel(verification.freshness, verification)}
          </span>
        </div>
      </div>

      {viewer && (
        <TransferControls
          dishes={dishes}
          dishLogs={dishLogs}
          viewerId={viewer.id}
          online={online}
          onToast={onToast}
        />
      )}

      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259] flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5" /> Visited places
        </h3>
        {visitedVenues.length === 0 ? (
          <p className="text-[11px] text-[#6E6259]">
            No venues logged yet. Check off a dish and it shows up here.
          </p>
        ) : (
          <div className="space-y-1.5">
            {visitedVenues.map(({ venue, triedCount, lastTriedAt }) => (
              <Link key={venue.id} href={`/venue/${venue.slug}`} className="block">
                <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white border border-[#EBE4DA] hover:border-[#C85A32]/50">
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-bold text-[#231B16] truncate block">
                      {venue.name}
                    </span>
                    <p className="text-[11px] text-[#6E6259] mt-0.5">{venue.area}</p>
                    <span className="text-[10px] text-[#8C7E73] block mt-0.5">
                      {triedCount} dish{triedCount === 1 ? '' : 'es'} · {format(new Date(lastTriedAt), 'd MMM yyyy')}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
