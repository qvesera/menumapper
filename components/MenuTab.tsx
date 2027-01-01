'use client';

import { useCallback } from 'react';
import { Search, Check, CheckCheck, NotebookPen } from 'lucide-react';
import type { Dish, DishLog } from '@/lib/repo';
import type { DishFilter } from '@/lib/dish-filter';
import type { VerificationCounts, VerificationVote } from '@/lib/types';
import { freshnessLabel, voteLabel } from '@/lib/verification';
import { cn } from '@/components/ui/utils';

interface MenuTabProps {
  active: boolean;
  grouped: { category: { id: string; name: string }; dishes: Dish[] }[];
  triedIds: Set<string>;
  dishLogs: Map<string, DishLog>;
  filter: DishFilter;
  onFilterChange: (next: DishFilter) => void;
  onToggleTried: (dish: Dish) => void;
  onRate: (dishId: string, rating: number) => void;
  onNote: (dish: Dish) => void;
  onFlag: (dish: Dish) => void;
  progress: { total: number; tried: number; percent: number };
  verification: VerificationCounts;
  myVote: VerificationVote | null;
  onVerify: () => void;
  /** Community average ratings keyed by dish id. */
  ratings?: Record<string, { avg: number; count: number }>;
}

const VEG_DOT = <span className="veg-mark" aria-label="Vegetarian" />;
const NONVEG_DOT = <span className="nonveg-mark" aria-label="Non-vegetarian" />;
const STATUS_CHIPS: DishFilter['status'][] = ['all', 'available', 'veg', 'nonveg'];

export function MenuTab({
  active,
  grouped,
  triedIds,
  dishLogs,
  filter,
  onFilterChange,
  onToggleTried,
  onRate,
  onNote,
  onFlag,
  progress,
  verification,
  myVote,
  onVerify,
  ratings,
}: MenuTabProps) {
  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    onFilterChange({ ...filter, query: e.target.value });
  }, [filter, onFilterChange]);

  const handleStatus = useCallback((status: DishFilter['status']) => {
    onFilterChange({ ...filter, status });
  }, [filter, onFilterChange]);

  if (!active) return null;

  return (
    <section className="px-4 py-6 space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold tracking-tight">Menu</h2>
        <button
          id="btnVerifyYes"
          type="button"
          className="text-[11px] font-semibold text-[#8C4A32] flex items-center gap-1 hover:underline"
          onClick={onVerify}
        >
          <Check className="w-3 h-3 fill-[#8C4A32]" /> Verify menu
        </button>
      </div>

      {/* Search / filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6E6259]" />
          <input
            id="menuSearch"
            type="search"
            placeholder="Search dishes…"
            value={filter.query}
            onChange={handleSearch}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#EBE4DA] bg-white text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {STATUS_CHIPS.map((status) => (
            <button
              key={status}
              role="radio"
              aria-checked={filter.status === status}
              onClick={() => handleStatus(status)}
              className={cn(
                'px-3 py-1.5 rounded-full text-[11px] font-semibold border transition',
                filter.status === status
                  ? 'bg-[#C85A32] text-white border-[#C85A32]'
                  : 'bg-white text-[#6E6259] border-[#EBE4DA] hover:bg-[#FAF7F2]'
              )}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-1">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
          Progress
        </span>
        <div className="flex-1 h-2 bg-[#EBE4DA] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#C85A32] transition-all duration-300"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
        <span className="text-xs font-bold text-[#231B16]">
          {progress.tried}/{progress.total}
        </span>
      </div>

      <div className="grid gap-3">
        {grouped.map(({ category, dishes }) => (
          <section key={category.id} className="space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
              {category.name}
            </h2>
            <div className="space-y-1.5">
              {dishes.map((dish) => {
                const tried = triedIds.has(dish.id);
                const log = dishLogs.get(dish.id);
                const rating = log?.rating;
                return (
                  <article
                    key={dish.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-[#EBE4DA] hover:border-[#C85A32]/50 transition"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={tried}
                          onClick={() => onToggleTried(dish)}
                          className={cn(
                            'w-5 h-5 rounded-full border-2 transition shrink-0',
                            tried
                              ? 'border-[#C85A32] bg-[#C85A32]'
                              : 'border-[#EBE4DA] bg-white hover:border-[#A64422]'
                          )}
                        >
                          {tried && <CheckCheck className="w-3 h-3 text-white" />}
                        </button>
                        <span className="text-[13px] font-bold leading-snug truncate">
                          {dish.name}
                        </span>
                        {dietaryMark(dish)}
                        {dish.badges.map((b) => (
                          <span
                            key={b}
                            className="rounded-full bg-[#F5EFE6] text-[#785E45] px-2 py-0.5 text-[9px] font-semibold"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] text-[#6E6259] mt-1 leading-relaxed">
                        {dish.desc}
                      </p>
                      {ratings?.[dish.id] && (
                        <p className="text-[10px] font-semibold text-[#A64422] mt-1">
                          ★ {ratings[dish.id].avg} · {ratings[dish.id].count} rating
                          {ratings[dish.id].count === 1 ? '' : 's'}
                        </p>
                      )}
                      {log?.note && (
                        <p className="text-[11px] text-[#5B4F46] mt-1.5 line-clamp-2">
                          ‘{log.note}’
                        </p>
                      )}
                      {log && log.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {log.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-[#F5EFE6] text-[#785E45] px-2 py-0.5 text-[9px] font-semibold"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            aria-label={`Rate ${dish.name} ${star} stars`}
                            onClick={() => onRate(dish.id, star)}
                            className={cn(
                              'w-5 h-5 rounded-full transition',
                              rating && rating >= star
                                ? 'bg-[#F5A888] text-white'
                                : 'bg-[#EBE4DA] text-[#6E6259] hover:bg-[#F5A888]'
                            )}
                          >
                            {star}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="text-[11px] font-semibold text-[#8C4A32] hover:underline"
                        onClick={() => onNote(dish)}
                      >
                        Note
                      </button>
                      <button
                        type="button"
                        className="text-[11px] font-semibold text-[#8C4A32] hover:underline"
                        onClick={() => onFlag(dish)}
                      >
                        Flag
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <div className="pt-4 border-t border-[#EBE4DA] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
            Freshness
          </span>
          <button
            type="button"
            id="btnOpenVerify"
            onClick={onVerify}
            className="text-[11px] font-semibold text-[#8C4A32] hover:underline flex items-center gap-1"
          >
            <NotebookPen className="w-3 h-3" />
            {myVote ? 'Change your vote' : 'Vote on this menu'}
          </button>
        </div>
        <p className="text-xs font-semibold text-[#231B16]">
          {freshnessLabel(verification.freshness, verification)}
        </p>
        <p className="text-[10px] text-[#6E6259]">
          {verification.accurateCount} accurate · {verification.changedCount} changed
          {myVote ? ` · ${voteLabel(myVote)}` : ''}
        </p>
      </div>
    </section>
  );
}

function dietaryMark(dish: Dish) {
  return dish.dietary === 'veg' ? VEG_DOT : NONVEG_DOT;
}
