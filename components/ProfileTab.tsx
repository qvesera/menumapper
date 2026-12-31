'use client';

import { useMemo } from 'react';
import { MapPin, GraduationCap, ShieldAlert } from 'lucide-react';
import type { Dish } from '@/lib/repo';
import type { DishLog } from '@/lib/repo';
import { cn } from '@/components/ui/utils';

interface ProfileTabProps {
  dishes: Dish[];
  dishLogs: Map<string, DishLog>;
  triedIds: Set<string>;
  verifyCount: number;
  flaggedCount: number;
}

const PAST_PLACES = [
  { name: 'Kora Bistro', area: 'Pune, Maharashtra', lastVisited: 'Oct 2026', top: 'Paneer Tikka' },
  { name: 'Malaka Spice', area: 'Koregaon Park, Pune', lastVisited: 'Sep 2026', top: 'Lemongrass Chicken' },
  { name: 'Goodluck Café', area: 'Camp, Pune', lastVisited: 'Aug 2026', top: 'Bun Maska' },
  { name: 'Toit Pune', area: 'Koregaon Park, Pune', lastVisited: 'Jul 2026', top: 'Brewery Platter' },
];

export function ProfileTab({
  dishes,
  dishLogs,
  triedIds,
  verifyCount,
  flaggedCount,
}: ProfileTabProps) {
  const ratedCount = useMemo(
    () => Array.from(dishLogs.values()).filter((l) => l.rating).length,
    [dishLogs]
  );
  const notedCount = useMemo(
    () => Array.from(dishLogs.values()).filter((l) => l.note.trim().length > 0).length,
    [dishLogs]
  );

  return (
    <section className="px-4 py-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-[#C85A32]/10 flex items-center justify-center text-[#C85A32] font-extrabold text-lg">
          RK
        </div>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Your Food Passport</h2>
          <p className="text-[11px] text-[#6E6259]">
            Pune, Maharashtra · Active since Oct 2026
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <MapPin className="w-5 h-5 text-[#C85A32]" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259] mt-2">
            Places visited
          </h3>
          <p className="text-base font-extrabold text-[#F5A888] mt-1">
            {PAST_PLACES.length}
          </p>
        </div>
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <GraduationCap className="w-5 h-5 text-[#A64422]" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259] mt-2">
            Dishes tried
          </h3>
          <p className="text-base font-extrabold text-[#231B16] mt-1">
            {triedIds.size}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <ShieldAlert className="w-5 h-5 text-[#8C4A32]" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259] mt-2">
            Flags raised
          </h3>
          <p className="text-base font-extrabold text-[#8C4A32] mt-1">{flaggedCount}</p>
        </div>
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <div className="w-5 h-5 text-[#F5A888] rounded-full flex items-center justify-center">
            ★
          </div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259] mt-2">
            Rated
          </h3>
          <p className="text-base font-extrabold text-[#231B16] mt-1">{ratedCount}</p>
        </div>
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <div className="w-5 h-5 text-[#C85A32] rounded-full flex items-center justify-center">
            &quot;
          </div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259] mt-2">
            Notes
          </h3>
          <p className="text-base font-extrabold text-[#231B16] mt-1">{notedCount}</p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA]">
          <span className="text-[11px] text-[#6E6259]">Menu freshness checks</span>
          <span className="text-xs font-bold text-[#231B16]">{verifyCount}</span>
        </div>
      </div>

      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
        Places
      </h3>
      <div className="space-y-1.5">
        {PAST_PLACES.map((p) => (
          <div
            key={p.name}
            className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white border border-[#EBE4DA]"
          >
            <div className="flex-1 min-w-0">
              <span className="text-sm font-bold text-[#231B16] truncate">{p.name}</span>
              <p className="text-[11px] text-[#6E6259] mt-0.5">{p.area}</p>
              <span className="text-[10px] text-[#8C7E73] block mt-0.5">
                Top: {p.top} · {p.lastVisited}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
