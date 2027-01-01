'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';
import type { DraftDish } from '@/lib/owner';
import { formatMenuPrice } from '@/lib/split';
import { Button, IconButton } from '@/components/ui/button';
import { Tag } from '@/components/ui/chip';

interface DishRowProps {
  dish: DraftDish;
  busy: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onEdit: (dish: DraftDish) => void;
  onMove: (direction: -1 | 1) => void;
}

/** One draft dish: scannable summary plus Edit and reorder controls. */
export function DishRow({ dish, busy, canMoveUp, canMoveDown, onEdit, onMove }: DishRowProps) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-line bg-cream px-3 py-2">
      <span
        className={dish.dietary === 'veg' ? 'veg-mark' : 'nonveg-mark'}
        aria-label={dish.dietary === 'veg' ? 'Vegetarian' : 'Non-vegetarian'}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold text-ink">{dish.name}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[10px] tabular-nums text-ink-muted">
          <span>{formatMenuPrice(dish.price_minor)}</span>
          {!dish.available && <Tag tone="accent">Unavailable</Tag>}
          {dish.description && <span className="truncate">· {dish.description}</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <IconButton
          label={`Move ${dish.name} up`}
          tone="plain"
          disabled={busy || !canMoveUp}
          onClick={() => onMove(-1)}
          className="h-8 w-8 text-ink-muted disabled:opacity-30"
        >
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          label={`Move ${dish.name} down`}
          tone="plain"
          disabled={busy || !canMoveDown}
          onClick={() => onMove(1)}
          className="h-8 w-8 text-ink-muted disabled:opacity-30"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </IconButton>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => onEdit(dish)}>
          Edit
        </Button>
      </div>
    </div>
  );
}
