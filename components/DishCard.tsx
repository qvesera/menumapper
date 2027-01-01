'use client';

import { Check } from 'lucide-react';
import type { Dish, DishLog } from '@/lib/repo';
import { formatMenuPrice } from '@/lib/split';
import { cn } from '@/components/ui/utils';
import { Stars } from '@/components/ui/stars';
import { Tag } from '@/components/ui/chip';

export interface DishCardProps {
  dish: Dish;
  log?: DishLog;
  rating?: { avg: number; count: number };
  tableQty?: number;
  onToggleTried: (dish: Dish) => void;
  onRate: (dish: Dish, rating: number) => void;
  onOpen: (dish: Dish) => void;
  onAddToTable?: (dish: Dish) => void;
}

/** The POC dish card: checkbox, veg mark, price, note preview, inline stars, note and table actions. */
export function DishCard({
  dish,
  log,
  rating,
  tableQty = 0,
  onToggleTried,
  onRate,
  onOpen,
  onAddToTable,
}: DishCardProps) {
  const tried = Boolean(log);
  const myRating = log?.rating ?? 0;

  return (
    <article
      className={cn(
        'rounded-2xl border p-3 shadow-card transition-colors duration-150',
        tried ? 'border-[#E7C9B9] bg-[#FFFDF9]' : 'border-line bg-card'
      )}
    >
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          role="checkbox"
          aria-checked={tried}
          aria-label={`Mark ${dish.name} as ${tried ? 'not tried' : 'tried'}`}
          onClick={() => onToggleTried(dish)}
          className={cn(
            'tap-target mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-[transform,background-color,border-color] duration-150 active:scale-[0.96]',
            tried ? 'border-accent bg-accent text-white' : 'border-[#CBC0B4] bg-white hover:border-accent'
          )}
        >
          {tried && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span
                className={dish.dietary === 'veg' ? 'veg-mark' : 'nonveg-mark'}
                aria-label={dish.dietary === 'veg' ? 'Vegetarian' : 'Non-vegetarian'}
              />
              <h3
                className={cn(
                  'text-[13px] font-bold leading-snug',
                  tried ? 'text-[#5A4B42] line-through decoration-accent/40' : 'text-ink',
                  !dish.available && 'opacity-60'
                )}
              >
                {dish.name}
              </h3>
            </div>
            <span className="shrink-0 text-xs font-extrabold tabular-nums text-ink">
              {formatMenuPrice(dish.priceMinor)}
            </span>
          </div>

          {dish.desc && <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{dish.desc}</p>}

          {(!dish.available || dish.badges.length > 0 || (log?.tags.length ?? 0) > 0 || (rating?.count ?? 0) > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-1">
              {!dish.available && <Tag tone="accent">Unavailable</Tag>}
              {dish.badges.map((badge) => (
                <Tag key={badge}>{badge}</Tag>
              ))}
              {log?.tags.map((tag) => (
                <Tag key={tag} tone="accent">
                  {tag}
                </Tag>
              ))}
              {rating && rating.count > 0 && (
                <span className="text-[10px] font-semibold text-[#A64422]">
                  ★ {rating.avg.toFixed(1)} · {rating.count} rating{rating.count === 1 ? '' : 's'}
                </span>
              )}
            </div>
          )}

          {log?.note && (
            <button
              type="button"
              onClick={() => onOpen(dish)}
              className="mt-2 flex w-full items-start gap-1.5 rounded-xl border border-[#EDE5DA] bg-cream px-2.5 py-1.5 text-left text-[11px] text-[#4F433A]"
            >
              <span aria-hidden="true" className="shrink-0">
                “
              </span>
              <span className="line-clamp-2 flex-1">{log.note}</span>
            </button>
          )}

          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#F4EEE6] pt-2">
            <Stars value={myRating} onChange={(next) => onRate(dish, next)} label={`Rate ${dish.name}`} />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpen(dish)}
                className="tap-target rounded-lg bg-[#F4EEE6] px-2 py-1 text-[10px] font-semibold text-[#3C312B] transition-colors duration-150 hover:bg-[#EAE1D5]"
              >
                {log?.note ? 'Edit Note' : '+ Note'}
              </button>
              {onAddToTable && (
                <button
                  type="button"
                  onClick={() => onAddToTable(dish)}
                  className={cn(
                    'tap-target rounded-lg px-2 py-1 text-[10px] font-bold transition-colors duration-150',
                    tableQty > 0 ? 'bg-ink text-white' : 'bg-accent-soft text-accent hover:bg-[#F3DDD2]'
                  )}
                >
                  {tableQty > 0 ? `Table (${tableQty})` : '+ Table'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
