'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { Search, Users } from 'lucide-react';
import type { Dish, DishLog } from '@/lib/repo';
import {
  averageRating,
  filterMenu,
  groupByCategory,
  menuChipCounts,
  type MenuChip,
  type MenuFilter,
  type MenuSort,
} from '@/lib/dish-filter';
import { Card, EmptyState } from '@/components/ui/surface';
import { ProgressBar } from '@/components/ui/progress';
import { Chip } from '@/components/ui/chip';
import { DishCard } from '@/components/DishCard';

const CHIPS: { id: MenuChip; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'tried', label: 'Tried' },
  { id: 'untried', label: 'To Try' },
  { id: 'top', label: '4★+' },
  { id: 'veg', label: 'Veg' },
  { id: 'nonveg', label: 'Non-Veg' },
];

const SORTS: { id: MenuSort; label: string }[] = [
  { id: 'menu', label: 'Menu order' },
  { id: 'rating', label: 'My rating ↓' },
  { id: 'price_asc', label: 'Price: low to high' },
  { id: 'price_desc', label: 'Price: high to low' },
];

export interface MenuTabProps {
  active: boolean;
  dishes: Dish[];
  categories: { id: string; name: string }[];
  dishLogs: Map<string, DishLog>;
  ratings: Record<string, { avg: number; count: number }>;
  filter: MenuFilter;
  onFilterChange: (next: MenuFilter) => void;
  onToggleTried: (dish: Dish) => void;
  onRate: (dish: Dish, rating: number) => void;
  onOpen: (dish: Dish) => void;
  onAddToTable?: (dish: Dish) => void;
  tableQty?: Record<string, number>;
  tableHref: string;
}

/** Menu checklist view: progress card, search and sort, smart chips, dish cards by category. */
export function MenuTab({
  active,
  dishes,
  categories,
  dishLogs,
  ratings,
  filter,
  onFilterChange,
  onToggleTried,
  onRate,
  onOpen,
  onAddToTable,
  tableQty,
  tableHref,
}: MenuTabProps) {
  const onSearch = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) =>
      onFilterChange({ ...filter, query: event.target.value }),
    [filter, onFilterChange]
  );
  const onSort = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) =>
      onFilterChange({ ...filter, sort: event.target.value as MenuSort }),
    [filter, onFilterChange]
  );

  if (!active) return null;

  const tried = dishLogs.size;
  const total = dishes.length;
  const percent = total === 0 ? 0 : Math.round((tried / total) * 100);
  const avg = averageRating(dishes, dishLogs);
  const counts = menuChipCounts(dishes, dishLogs);
  const filtered = filterMenu(dishes, dishLogs, filter);

  const groups =
    filter.sort === 'menu'
      ? groupByCategory(filtered, categories)
      : filtered.length > 0
        ? [{ category: { id: 'sorted', name: 'Sorted results' }, dishes: filtered }]
        : [];

  return (
    <section className="space-y-3.5 px-4 pt-3.5">
      <Card>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-ink">Your menu progress</span>
          <span className="text-xs font-bold tabular-nums text-accent">
            {tried} / {total} tried
          </span>
        </div>
        <ProgressBar value={percent} label="Menu progress" />
        <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
          <span>{avg === null ? 'No ratings yet' : `Your avg rating: ${avg.toFixed(1)} ★`}</span>
          <Link
            href={tableHref}
            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
          >
            <Users className="h-3 w-3" aria-hidden="true" />
            Shared table
          </Link>
        </div>
      </Card>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            id="menuSearch"
            type="search"
            value={filter.query}
            onChange={onSearch}
            placeholder="Search dishes, tags or notes…"
            aria-label="Search dishes"
            className="w-full rounded-xl border border-line bg-card py-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>
        <select
          id="menuSort"
          aria-label="Sort menu"
          value={filter.sort}
          onChange={onSort}
          className="rounded-xl border border-line bg-card px-2.5 py-2 text-[11px] font-semibold text-ink-muted focus:border-accent focus:outline-none"
        >
          {SORTS.map((sort) => (
            <option key={sort.id} value={sort.id}>
              {sort.label}
            </option>
          ))}
        </select>
      </div>

      <div className="no-scrollbar -mx-4 -my-2 flex touch-pan-x items-center gap-1.5 overflow-x-auto overflow-y-hidden px-4 py-2">
        {CHIPS.map((chip) => (
          <Chip
            key={chip.id}
            active={filter.chip === chip.id}
            count={counts[chip.id]}
            onClick={() => onFilterChange({ ...filter, chip: chip.id })}
          >
            {chip.label}
          </Chip>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No dishes match that filter"
          body="Try clearing your search or switch back to All dishes."
          action={
            <button
              type="button"
              onClick={() => onFilterChange({ ...filter, chip: 'all', query: '' })}
              className="rounded-xl bg-accent-soft px-3.5 py-1.5 text-xs font-bold text-accent"
            >
              Show all dishes
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {groups.map(({ category, dishes: groupDishes }) => (
            <section key={category.id} className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                  {category.name}
                </h2>
                <span className="text-[10px] font-semibold tabular-nums text-ink-muted">
                  {groupDishes.length} item{groupDishes.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="space-y-2.5">
                {groupDishes.map((dish) => (
                  <DishCard
                    key={dish.id}
                    dish={dish}
                    log={dishLogs.get(dish.id)}
                    rating={dish.venueDishId ? ratings[dish.venueDishId] : undefined}
                    tableQty={tableQty?.[dish.id] ?? 0}
                    onToggleTried={onToggleTried}
                    onRate={onRate}
                    onOpen={onOpen}
                    onAddToTable={onAddToTable}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
