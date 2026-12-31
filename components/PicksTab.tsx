'use client';

import { useMemo } from 'react';
import { Star, TextQuote, Clock } from 'lucide-react';
import type { Dish } from '@/lib/repo';
import type { DishLog } from '@/lib/repo';
import { cn } from '@/components/ui/utils';

interface PicksTabProps {
  dishes: Dish[];
  dishLogs: Map<string, DishLog>;
  triedIds: Set<string>;
}

export function PicksTab({ dishes, dishLogs, triedIds }: PicksTabProps) {
  const rated = useMemo(
    () =>
      Array.from(dishLogs.entries())
        .filter(([, log]) => log.rating)
        .map(([dishId, log]) => ({ dish: dishes.find((d) => d.id === dishId), log }))
        .filter((x) => x.dish)
        .sort((a, b) => (b.log.rating ?? 0) - (a.log.rating ?? 0)),
    [dishes, dishLogs]
  );

  const noted = useMemo(
    () =>
      Array.from(dishLogs.entries())
        .filter(([, log]) => log.note.trim().length > 0)
        .map(([dishId, log]) => ({ dish: dishes.find((d) => d.id === dishId), log }))
        .filter((x) => x.dish),
    [dishes, dishLogs]
  );

  const avgRating =
    rated.length > 0
      ? Math.round(
          (rated.reduce((a, { log }) => a + (log.rating ?? 0), 0) / rated.length) *
            10
        ) / 10
      : 0;

  return (
    <section className="px-4 py-6 space-y-6">
      <h2 className="text-xl font-extrabold tracking-tight">Picks</h2>

      <div className="grid grid-cols-2 gap-3">
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <div className="flex items-center gap-2">
            <Star className="w-5 h-5 text-[#F5A888]" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
              Average rating
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#231B16]">
            {avgRating.toFixed(1)}
          </div>
          <p className="text-[11px] text-[#6E6259] mt-1">
            {rated.length} rated dish{rated.length !== 1 ? 's' : ''}
          </p>
        </div>
        <div className="px-4 py-4 rounded-xl bg-white border border-[#EBE4DA]">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#C85A32]" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
              Tried
            </span>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#231B16]">
            {triedIds.size}
          </div>
          <p className="text-[11px] text-[#6E6259] mt-1">
            of {dishes.length} dishes
          </p>
        </div>
      </div>

      {rated.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-[#F5A888]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
              Top rated
            </h3>
          </div>
          <div className="space-y-1.5">
            {rated.slice(0, 5).map(({ dish, log }) => (
              <div
                key={dish!.id}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA]"
              >
                <div className="flex-1 min-w-0">
                  <span className="text-[12px] font-bold text-[#231B16] truncate">
                    {dish!.name}
                  </span>
                  <div className="flex gap-1 mt-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <span
                        key={s}
                        className={cn(
                          'w-3 h-3 rounded-full transition',
                          s <= (log.rating ?? 0)
                            ? 'bg-[#F5A888]'
                            : 'bg-[#EBE4DA]'
                        )}
                      />
                    ))}
                  </div>
                </div>
                <span className="text-xs font-bold text-[#A64422]">
                  {log.rating}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {noted.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <TextQuote className="w-4 h-4 text-[#C85A32]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
              Your notes
            </h3>
          </div>
          <div className="space-y-2">
            {noted.map(({ dish, log }) => (
              <div key={dish!.id} className="px-3 py-2.5 rounded-xl bg-white border border-[#EBE4DA]">
                <span className="text-[12px] font-bold text-[#231B16] block truncate">
                  {dish!.name}
                </span>
                <p className="text-[11px] text-[#5B4F46] mt-1 line-clamp-2">
                  ‘{log.note}’
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {rated.length === 0 && noted.length === 0 && (
        <div className="text-center py-12 text-[#6E6259] text-sm">
          No picks yet. Check off and rate dishes in the Menu.
        </div>
      )}
    </section>
  );
}
