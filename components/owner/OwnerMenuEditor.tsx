'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ownerApi, ownerErrorMessage, type DraftCategory, type DraftDish } from '@/lib/owner';
import { parseRupeesToMinor } from '@/lib/owner-utils';
import { DISH_CATEGORIES, dishCategoryLabel } from '@/lib/taxonomy';
import { DishRow } from '@/components/owner/OwnerDishRow';

interface OwnerMenuEditorProps {
  venueId: string;
  draft: { versionId: string; categories: DraftCategory[]; dishes: DraftDish[] } | null;
  onToast: (message: string) => void;
}

export function OwnerMenuEditor({ venueId, draft, onToast }: OwnerMenuEditorProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState(false);
  const [newCategorySlug, setNewCategorySlug] = useState('');
  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [newDish, setNewDish] = useState({ name: '', price: '' });

  const run = useCallback(
    async (fn: () => Promise<unknown>, successMessage?: string) => {
      if (busy) return;
      setBusy(true);
      try {
        await fn();
        if (successMessage) onToast(successMessage);
        router.refresh();
      } catch (err) {
        onToast(ownerErrorMessage(err));
      } finally {
        setBusy(false);
      }
    },
    [busy, onToast, router]
  );

  if (!draft) {
    return (
      <section className="px-4 py-6 space-y-4">
        <h2 className="text-lg font-extrabold tracking-tight">Menu</h2>
        <p className="text-xs text-[#6E6259]">
          Editing works on a draft: we clone the published menu, you change it, then publish.
          Diners keep seeing the current menu until you publish.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(() => ownerApi.ensureDraft(db, venueId), 'Draft created from the published menu')
          }
          className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white disabled:opacity-60"
        >
          Start editing
        </button>
      </section>
    );
  }

  const { versionId, categories, dishes } = draft;
  const uncategorised = dishes.filter(
    (d) => !d.category_id || !categories.some((c) => c.id === d.category_id)
  );

  const addCategory = () => {
    const name = newCategoryLabel.trim();
    if (!name) return;
    const position = categories.reduce((max, c) => Math.max(max, c.position), 0) + 1;
    const slug = newCategorySlug || null;
    setNewCategorySlug('');
    setNewCategoryLabel('');
    void run(() => ownerApi.createCategory(db, versionId, name, position, slug), 'Category added');
  };

  const addDish = (categoryId: string | null, categorySlug: string | null) => {
    const name = newDish.name.trim();
    const priceMinor = parseRupeesToMinor(newDish.price);
    if (!name || priceMinor === null) {
      onToast('Enter a dish name and a price like 320 or 320.50');
      return;
    }
    const position = dishes.reduce((max, d) => Math.max(max, d.position), 0) + 1;
    setNewDish({ name: '', price: '' });
    void run(
      () =>
        ownerApi.createDish(db, versionId, {
          name,
          price_minor: priceMinor,
          category_id: categoryId,
          category_slug: categorySlug,
          position,
        }),
      'Dish added to draft'
    );
  };

  const groups: { id: string; name: string; slug: string | null }[] = [
    ...categories.map((c) => ({ id: c.id, name: c.name, slug: c.category_slug })),
    ...(uncategorised.length ? [{ id: '', name: 'Uncategorised', slug: null }] : []),
  ];

  return (
    <section className="px-4 py-6 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Draft menu</h2>
          <p className="text-[11px] text-[#6E6259]">
            {categories.length} categories · {dishes.length} dishes
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm('Publish this draft? Diners will see it immediately.')) {
              void run(() => ownerApi.publish(db, versionId), 'Published');
            }
          }}
          className="rounded-xl bg-[#C85A32] px-4 py-2.5 text-[11px] font-bold text-white disabled:opacity-60"
        >
          Publish draft
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex gap-2">
          <select
            value={newCategorySlug}
            aria-label="Category type"
            onChange={(e) => {
              const slug = e.target.value;
              setNewCategorySlug(slug);
              setNewCategoryLabel(slug ? dishCategoryLabel(slug) : '');
            }}
            className="flex-1 rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
          >
            <option value="">Custom category…</option>
            {DISH_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || !newCategoryLabel.trim()}
            onClick={addCategory}
            className="rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-[11px] font-bold disabled:opacity-50"
          >
            Add category
          </button>
        </div>
        <input
          value={newCategoryLabel}
          onChange={(e) => {
            const value = e.target.value;
            setNewCategoryLabel(value);
            if (newCategorySlug && value !== dishCategoryLabel(newCategorySlug)) {
              setNewCategorySlug('');
            }
          }}
          placeholder="Category name (auto-filled from the type)"
          aria-label="New category name"
          className="w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
        />
      </div>

      {groups.map((cat) => {
        const catDishes = dishes.filter((d) =>
          cat.id === ''
            ? !d.category_id || !categories.some((c) => c.id === d.category_id)
            : d.category_id === cat.id
        );
        return (
          <div key={cat.id || 'uncat'} className="rounded-xl border border-[#EBE4DA] bg-white p-3 space-y-2">
            <div className="flex items-center gap-2">
              {cat.id ? (
                <>
                  <input
                    defaultValue={cat.name}
                    aria-label={`Category name ${cat.name}`}
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      if (name && name !== cat.name) {
                        void run(() => ownerApi.renameCategory(db, cat.id, name), 'Category renamed');
                      }
                    }}
                    className="flex-1 rounded-lg border border-transparent hover:border-[#EBE4DA] px-2 py-1 text-xs font-extrabold uppercase tracking-wider text-[#6E6259] focus:border-[#C85A32] focus:outline-none"
                  />
                  {cat.slug && (
                    <span className="rounded-full bg-[#F5EFE6] text-[#785E45] px-2 py-0.5 text-[9px] font-bold">
                      {dishCategoryLabel(cat.slug)}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Delete category "${cat.name}"? Its dishes move to Uncategorised.`)) {
                        void run(() => ownerApi.deleteCategory(db, cat.id), 'Category deleted');
                      }
                    }}
                    className="text-[10px] font-bold text-[#B83227]"
                  >
                    Delete
                  </button>
                </>
              ) : (
                <span className="flex-1 px-2 py-1 text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
                  Uncategorised
                </span>
              )}
            </div>

            {catDishes.map((dish) => (
              <DishRow
                key={dish.id}
                dish={dish}
                busy={busy}
                db={db}
                run={run}
                categories={categories}
              />
            ))}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                value={newDish.name}
                onChange={(e) => setNewDish({ ...newDish, name: e.target.value })}
                placeholder="New dish name"
                aria-label="New dish name"
                className="min-w-0 flex-1 rounded-lg border border-dashed border-[#C85A32]/60 bg-white px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
              />
              <input
                value={newDish.price}
                onChange={(e) => setNewDish({ ...newDish, price: e.target.value })}
                placeholder="₹ price"
                inputMode="decimal"
                aria-label="New dish price"
                className="w-20 rounded-lg border border-dashed border-[#C85A32]/60 bg-white px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
              />
              <button
                type="button"
                disabled={busy || !newDish.name.trim() || !newDish.price.trim()}
                onClick={() => addDish(cat.id || null, cat.slug)}
                className="rounded-lg bg-[#C85A32] px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-50"
              >
                Add dish
              </button>
            </div>
          </div>
        );
      })}

      {!categories.length && (
        <p className="text-[11px] text-[#6E6259]">Add a category to group dishes.</p>
      )}
    </section>
  );
}

