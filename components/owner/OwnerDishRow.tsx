'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import { ownerApi, type DraftCategory, type DraftDish } from '@/lib/owner';
import { minorToRupeeInput, parseRupeesToMinor } from '@/lib/owner-utils';
import { formatInr } from '@/lib/split';
import { cn } from '@/components/ui/utils';

interface DishRowProps {
  dish: DraftDish;
  busy: boolean;
  db: SupabaseClient;
  categories: DraftCategory[];
  run: (fn: () => Promise<unknown>, message?: string) => Promise<void>;
}

export function DishRow({ dish, busy, db, categories, run }: DishRowProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FAF7F2] px-3 py-2.5">
      <input
        defaultValue={dish.name}
        aria-label={`Dish name ${dish.name}`}
        onBlur={(e) => {
          const name = e.target.value.trim();
          if (name && name !== dish.name) void run(() => ownerApi.updateDish(db, dish.id, { name }), 'Saved');
        }}
        className="min-w-0 flex-1 rounded-lg border border-[#EBE4DA] bg-white px-2 py-1.5 text-xs font-bold text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
      />
      <input
        defaultValue={minorToRupeeInput(dish.price_minor)}
        inputMode="decimal"
        aria-label={`Price for ${dish.name}`}
        onBlur={(e) => {
          const minor = parseRupeesToMinor(e.target.value);
          if (minor === null) {
            e.target.value = minorToRupeeInput(dish.price_minor);
            return;
          }
          if (minor !== dish.price_minor) {
            void run(
              () => ownerApi.updateDish(db, dish.id, { price_minor: minor }),
              `Price → ${formatInr(minor)}`
            );
          }
        }}
        className="w-20 rounded-lg border border-[#EBE4DA] bg-white px-2 py-1.5 text-xs font-bold text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
      />
      <select
        value={dish.category_id ?? ''}
        aria-label={`Category for ${dish.name}`}
        onChange={(e) => {
          const catId = e.target.value || null;
          const cat = categories.find((c) => c.id === catId);
          void run(
            () =>
              ownerApi.updateDish(db, dish.id, {
                category_id: catId,
                category_slug: cat?.category_slug ?? null,
              }),
            'Category updated'
          );
        }}
        className="rounded-lg border border-[#EBE4DA] bg-white px-2 py-1.5 text-[11px] font-bold text-[#231B16]"
      >
        <option value="">Uncategorised</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <select
        value={dish.dietary}
        aria-label={`Dietary for ${dish.name}`}
        onChange={(e) =>
          void run(
            () => ownerApi.updateDish(db, dish.id, { dietary: e.target.value as 'veg' | 'nonveg' }),
            'Saved'
          )
        }
        className="rounded-lg border border-[#EBE4DA] bg-white px-2 py-1.5 text-[11px] font-bold text-[#231B16]"
      >
        <option value="veg">Veg</option>
        <option value="nonveg">Non-veg</option>
      </select>
      <button
        type="button"
        disabled={busy}
        aria-pressed={dish.available}
        onClick={() =>
          void run(
            () => ownerApi.updateDish(db, dish.id, { available: !dish.available }),
            dish.available ? 'Marked unavailable' : 'Marked available'
          )
        }
        className={cn(
          'rounded-lg px-2 py-1.5 text-[10px] font-bold',
          dish.available ? 'bg-[#E7F3EA] text-[#1E7E45]' : 'bg-[#F9EBE4] text-[#B83227]'
        )}
      >
        {dish.available ? 'Available' : 'Unavailable'}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (window.confirm(`Remove "${dish.name}" from the draft?`)) {
            void run(() => ownerApi.deleteDish(db, dish.id), 'Dish removed');
          }
        }}
        className="text-[10px] font-bold text-[#B83227]"
      >
        Delete
      </button>
    </div>
  );
}
