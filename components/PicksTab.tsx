'use client';

import { useMemo } from 'react';
import type { Dish, DishLog } from '@/lib/repo';
import { Card, StatCard } from '@/components/ui/surface';
import { Stars } from '@/components/ui/stars';
import { Tag } from '@/components/ui/chip';
import { formatMenuPrice } from '@/lib/split';

interface PicksTabProps {
  dishes: Dish[];
  dishLogs: Map<string, DishLog>;
  triedIds?: Set<string>;
}

/** POC picks view: three stat cards and the rated and noted dish list. */
export function PicksTab({ dishes, dishLogs }: PicksTabProps) {
  const entries = useMemo(
    () =>
      Array.from(dishLogs.entries())
        .map(([dishId, log]) => ({ dish: dishes.find((d) => d.id === dishId), log }))
        .filter((entry): entry is { dish: Dish; log: DishLog } => Boolean(entry.dish))
        .sort((a, b) => (b.log.rating ?? 0) - (a.log.rating ?? 0)),
    [dishes, dishLogs]
  );

  const tried = entries.length;
  const rated = entries.filter((entry) => (entry.log.rating ?? 0) > 0);
  const avg = rated.length
    ? rated.reduce((sum, entry) => sum + (entry.log.rating ?? 0), 0) / rated.length
    : null;
  const reorder = entries.filter((entry) => entry.log.tags.includes('Must Reorder')).length;

  return (
    <section className="space-y-3.5 px-4 pt-3.5">
      <div className="grid grid-cols-3 gap-2.5">
        <StatCard label="Dishes Tried" value={`${tried}/${dishes.length}`} tone="accent" />
        <StatCard label="Avg Rating" value={avg === null ? '-' : `${avg.toFixed(1)}★`} />
        <StatCard label="Must Reorder" value={reorder} tone="verified" />
      </div>

      <Card>
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-sm font-bold text-ink">Your rated &amp; noted dishes</h3>
          <span className="text-[11px] font-semibold tabular-nums text-ink-muted">
            {tried} logged
          </span>
        </div>
        {entries.length === 0 ? (
          <p className="py-4 text-center text-xs text-ink-muted">
            Check off a few dishes from the menu to build your personal food log.
          </p>
        ) : (
          <div className="space-y-2.5">
            {entries.map(({ dish, log }) => (
              <div key={dish.id} className="rounded-xl border border-line bg-cream p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={dish.dietary === 'veg' ? 'veg-mark' : 'nonveg-mark'}
                      aria-label={dish.dietary === 'veg' ? 'Vegetarian' : 'Non-vegetarian'}
                    />
                    <p className="truncate text-xs font-bold text-ink">{dish.name}</p>
                  </div>
                  {log.rating ? (
                    <Stars value={log.rating} />
                  ) : (
                    <span className="text-[10px] font-semibold text-ink-muted">Unrated</span>
                  )}
                </div>
                {log.note && <p className="mt-1.5 text-[11px] text-[#5B4F46]">“{log.note}”</p>}
                {log.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {log.tags.map((tag) => (
                      <Tag key={tag} tone="accent">
                        {tag}
                      </Tag>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[10px] tabular-nums text-[#8C7E73]">
                  {formatMenuPrice(dish.priceMinor)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </section>
  );
}
