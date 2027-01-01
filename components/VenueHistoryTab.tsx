'use client';

import Link from 'next/link';
import { format } from 'date-fns';
import type { Dish, DishLog } from '@/lib/repo';
import type { VisitedVenue } from '@/lib/types';
import { Card, EmptyState } from '@/components/ui/surface';
import { buttonClass } from '@/components/ui/button';
import { Stars } from '@/components/ui/stars';
import { TransferControls } from '@/components/TransferControls';

interface VenueHistoryTabProps {
  dishes: Dish[];
  dishLogs: Map<string, DishLog>;
  visitedVenues: VisitedVenue[];
  viewer: { id: string; email: string; displayName: string } | null;
  online: boolean;
  onToast: (message: string) => void;
}

/** Venue scoped history: what you logged here, other visited places, and your data tools. */
export function VenueHistoryTab({
  dishes,
  dishLogs,
  visitedVenues,
  viewer,
  online,
  onToast,
}: VenueHistoryTabProps) {
  const rows = Array.from(dishLogs.entries())
    .map(([dishId, log]) => ({ dish: dishes.find((d) => d.id === dishId), log }))
    .filter((entry): entry is { dish: Dish; log: DishLog } => Boolean(entry.dish))
    .sort((a, b) => (a.log.triedAt < b.log.triedAt ? 1 : -1));

  return (
    <section className="space-y-3.5 px-4 pt-3.5">
      <Card>
        <h3 className="mb-2.5 text-sm font-bold text-ink">Your log at this venue</h3>
        {rows.length === 0 ? (
          <p className="py-3 text-center text-xs text-ink-muted">Nothing checked off here yet.</p>
        ) : (
          <ol className="space-y-2">
            {rows.map(({ dish, log }) => (
              <li key={log.id} className="rounded-xl border border-line bg-cream px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={dish.dietary === 'veg' ? 'veg-mark' : 'nonveg-mark'}
                      aria-label={dish.dietary === 'veg' ? 'Vegetarian' : 'Non-vegetarian'}
                    />
                    <span className="truncate text-xs font-bold text-ink">{dish.name}</span>
                  </span>
                  {log.rating ? <Stars value={log.rating} /> : null}
                </div>
                {log.note && <p className="mt-1 text-[11px] text-ink-muted">“{log.note}”</p>}
                <p className="mt-1 text-[10px] text-ink-muted">
                  {format(new Date(log.triedAt), 'd MMM yyyy')}
                </p>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
          Other places you have tried
        </h3>
        {visitedVenues.length === 0 ? (
          <EmptyState
            title="No other places yet"
            body="Check off a dish somewhere else and it shows up here."
            action={
              <Link href="/venues" className={buttonClass('secondary', 'sm')}>
                Discover venues
              </Link>
            }
          />
        ) : (
          visitedVenues.map(({ venue, triedCount, lastTriedAt }) => (
            <Link key={venue.id} href={`/venue/${venue.slug}`} className="block">
              <Card className="transition-colors duration-150 hover:border-accent/50">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{venue.name}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">{venue.area}</p>
                  </div>
                  <span className="shrink-0 text-[10px] tabular-nums text-ink-muted">
                    {triedCount} dish{triedCount === 1 ? '' : 'es'} · {format(new Date(lastTriedAt), 'd MMM')}
                  </span>
                </div>
              </Card>
            </Link>
          ))
        )}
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
    </section>
  );
}
