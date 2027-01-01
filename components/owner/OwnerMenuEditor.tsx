'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { ownerApi, ownerErrorMessage, type DraftCategory, type DraftDish } from '@/lib/owner';
import { parseRupeesToMinor } from '@/lib/owner-utils';
import { DISH_CATEGORIES, dishCategoryLabel } from '@/lib/taxonomy';
import { draftSummary, swapWithNeighbour } from '@/lib/owner-view';
import { DishRow } from '@/components/owner/OwnerDishRow';
import { OwnerDishSheet, type DishSheetValues } from '@/components/owner/OwnerDishSheet';
import { Sheet } from '@/components/sheet';
import { Card } from '@/components/ui/surface';
import { Button, IconButton, buttonClass } from '@/components/ui/button';

interface OwnerMenuEditorProps {
  venueId: string;
  venueSlug: string;
  draft: { versionId: string; categories: DraftCategory[]; dishes: DraftDish[] } | null;
  publishedVersion: { version: number; dishes: number; publishedAt: string | null } | null;
  onToast: (message: string) => void;
}

type Group = { id: string; name: string; slug: string | null };

type DishSheetState = {
  mode: 'create' | 'edit';
  dish: DraftDish | null;
  categoryId: string | null;
  categorySlug: string | null;
  categoryName?: string;
};

/** Draft menu editor: status header, publish confirm, category cards and sheet-based dish editing. */
export function OwnerMenuEditor({
  venueId,
  venueSlug,
  draft,
  publishedVersion,
  onToast,
}: OwnerMenuEditorProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState<Group | null>(null);
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [newCategoryType, setNewCategoryType] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [dishSheet, setDishSheet] = useState<DishSheetState | null>(null);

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

  const summary = draftSummary(draft);

  if (!draft || !summary) {
    return (
      <section className="space-y-3.5 px-4 py-4">
        <Card className="space-y-2">
          <h2 className="text-sm font-bold text-ink">Menu</h2>
          <p className="text-xs leading-relaxed text-ink-muted">
            {publishedVersion
              ? `Diners see version ${publishedVersion.version} with ${publishedVersion.dishes} dishes. `
              : 'Nothing is published yet. '}
            Editing happens on a draft: change prices, dishes and categories, then publish. Diners keep
            seeing the live menu until you publish.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              disabled={busy}
              onClick={() =>
                void run(() => ownerApi.ensureDraft(db, venueId), 'Draft created from the live menu')
              }
            >
              Start editing
            </Button>
            <Link href={`/venue/${venueSlug}`} className={buttonClass('secondary', 'md')}>
              View public page
            </Link>
          </div>
        </Card>
      </section>
    );
  }

  const { versionId, categories, dishes } = draft;
  const sortedCategories = [...categories].sort((a, b) => a.position - b.position);
  const uncategorised = dishes
    .filter((dish) => !dish.category_id || !categories.some((c) => c.id === dish.category_id))
    .sort((a, b) => a.position - b.position);
  const groups: Group[] = [
    ...sortedCategories.map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.category_slug,
    })),
    ...(uncategorised.length ? [{ id: '', name: 'Uncategorised', slug: null }] : []),
  ];

  const dishesOf = (group: Group) =>
    (group.id === '' ? uncategorised : dishes.filter((dish) => dish.category_id === group.id)).sort(
      (a, b) => a.position - b.position
    );

  const openAddCategory = () => {
    setNewCategoryType('');
    setNewCategoryName('');
    setAddCategoryOpen(true);
  };

  const addCategory = () => {
    const name = newCategoryName.trim();
    if (!name) return;
    const position = categories.reduce((max, c) => Math.max(max, c.position), 0) + 1;
    const slug = newCategoryType || null;
    setAddCategoryOpen(false);
    void run(() => ownerApi.createCategory(db, versionId, name, position, slug), 'Category added');
  };

  const moveCategory = (groupId: string, direction: -1 | 1) => {
    const index = sortedCategories.findIndex((c) => c.id === groupId);
    const pair = swapWithNeighbour(sortedCategories, index, direction);
    if (!pair) return;
    void run(async () => {
      await ownerApi.updateCategory(db, pair.first.id, { position: pair.first.position });
      await ownerApi.updateCategory(db, pair.second.id, { position: pair.second.position });
    }, 'Order updated');
  };

  const moveDish = (groupDishes: DraftDish[], index: number, direction: -1 | 1) => {
    const pair = swapWithNeighbour(groupDishes, index, direction);
    if (!pair) return;
    void run(async () => {
      await ownerApi.updateDish(db, pair.first.id, { position: pair.first.position });
      await ownerApi.updateDish(db, pair.second.id, { position: pair.second.position });
    }, 'Order updated');
  };

  const saveDish = (values: DishSheetValues) => {
    if (!dishSheet) return;
    const priceMinor = parseRupeesToMinor(values.price);
    if (!values.name.trim() || priceMinor === null) {
      onToast('Enter a dish name and a price like 320 or 320.50');
      return;
    }
    const patch = {
      name: values.name.trim(),
      description: values.description,
      price_minor: priceMinor,
      dietary: values.dietary,
      available: values.available,
      category_id: values.categoryId,
      category_slug: values.categorySlug,
    };
    const state = dishSheet;
    setDishSheet(null);
    if (state.mode === 'edit' && state.dish) {
      void run(() => ownerApi.updateDish(db, state.dish!.id, patch), 'Dish saved');
      return;
    }
    const position = dishes.reduce((max, d) => Math.max(max, d.position), 0) + 1;
    void run(() => ownerApi.createDish(db, versionId, { ...patch, position }), 'Dish added to draft');
  };

  const deleteDish = () => {
    const target = dishSheet?.dish;
    setDishSheet(null);
    if (target) void run(() => ownerApi.deleteDish(db, target.id), 'Dish removed from draft');
  };

  return (
    <section className="space-y-3.5 px-4 py-4">
      <Card className="space-y-2">
        <h2 className="text-sm font-bold text-ink">Draft menu</h2>
        <p className="text-[11px] tabular-nums text-ink-muted">
          {summary.categories} categories · {summary.dishes} dishes ({summary.available} available)
        </p>
        <p className="text-[11px] leading-relaxed text-ink-muted">
          {publishedVersion
            ? `Live now: version ${publishedVersion.version}, ${publishedVersion.dishes} dishes. `
            : 'Nothing is live yet. '}
          Diners see the live menu until you publish this draft.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" disabled={busy} onClick={() => setPublishOpen(true)}>
            Publish draft
          </Button>
          <Link href={`/venue/${venueSlug}`} className={buttonClass('secondary', 'sm')}>
            View public page
          </Link>
        </div>
      </Card>

      {groups.map((group) => {
        const groupDishes = dishesOf(group);
        const catIndex = sortedCategories.findIndex((c) => c.id === group.id);
        return (
          <Card key={group.id || 'uncategorised'} className="space-y-2">
            <div className="flex items-center gap-1.5">
              {group.id ? (
                <input
                  defaultValue={group.name}
                  aria-label={`Category name ${group.name}`}
                  onBlur={(e) => {
                    const name = e.target.value.trim();
                    if (name && name !== group.name) {
                      void run(() => ownerApi.renameCategory(db, group.id, name), 'Category renamed');
                    }
                  }}
                  className="min-w-0 flex-1 rounded-lg border border-transparent px-1.5 py-1 text-xs font-extrabold uppercase tracking-wider text-ink-muted hover:border-line focus:border-accent focus:outline-none"
                />
              ) : (
                <span className="flex-1 px-1.5 py-1 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                  Uncategorised
                </span>
              )}
              <span className="shrink-0 text-[10px] font-semibold tabular-nums text-ink-muted">
                {groupDishes.length} dish{groupDishes.length === 1 ? '' : 'es'}
              </span>
              {group.id && (
                <>
                  <IconButton
                    label={`Move ${group.name} up`}
                    tone="plain"
                    disabled={busy || catIndex <= 0}
                    onClick={() => moveCategory(group.id, -1)}
                    className="h-8 w-8 text-ink-muted disabled:opacity-30"
                  >
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={`Move ${group.name} down`}
                    tone="plain"
                    disabled={busy || catIndex >= sortedCategories.length - 1}
                    onClick={() => moveCategory(group.id, 1)}
                    className="h-8 w-8 text-ink-muted disabled:opacity-30"
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <button
                    type="button"
                    onClick={() => setDeletingCategory(group)}
                    className="tap-target shrink-0 px-1 text-[10px] font-bold text-danger"
                  >
                    Delete
                  </button>
                </>
              )}
            </div>

            {groupDishes.length === 0 && <p className="text-[11px] text-ink-muted">No dishes here yet.</p>}

            {groupDishes.map((dish, index) => (
              <DishRow
                key={dish.id}
                dish={dish}
                busy={busy}
                canMoveUp={index > 0}
                canMoveDown={index < groupDishes.length - 1}
                onEdit={(target) =>
                  setDishSheet({
                    mode: 'edit',
                    dish: target,
                    categoryId: target.category_id,
                    categorySlug: target.category_slug,
                  })
                }
                onMove={(direction) => moveDish(groupDishes, index, direction)}
              />
            ))}

            <Button
              size="sm"
              variant="secondary"
              className="w-full border-dashed"
              disabled={busy}
              onClick={() =>
                setDishSheet({
                  mode: 'create',
                  dish: null,
                  categoryId: group.id || null,
                  categorySlug: group.slug,
                  categoryName: group.id ? group.name : undefined,
                })
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add dish
            </Button>
          </Card>
        );
      })}

      {groups.length === 0 && (
        <p className="text-[11px] text-ink-muted">Add a category to group your dishes.</p>
      )}

      <Button variant="secondary" className="w-full border-dashed" disabled={busy} onClick={openAddCategory}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add category
      </Button>

      <Sheet open={publishOpen} onClose={() => setPublishOpen(false)} label="Publish draft">
        <div className="space-y-4 pt-6">
          <h2 className="text-base font-extrabold tracking-tight text-ink">Publish this draft?</h2>
          <p className="text-xs leading-relaxed text-ink-muted">
            Diners will see these {summary.dishes} dishes ({summary.available} available) immediately.
            The current live menu is archived.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setPublishOpen(false)}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              disabled={busy}
              onClick={() => {
                setPublishOpen(false);
                void run(() => ownerApi.publish(db, versionId), 'Published: diners now see this menu');
              }}
            >
              Publish
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet
        open={Boolean(deletingCategory)}
        onClose={() => setDeletingCategory(null)}
        label="Delete category"
      >
        <div className="space-y-4 pt-6">
          <h2 className="text-base font-extrabold tracking-tight text-ink">
            Delete “{deletingCategory?.name}”?
          </h2>
          <p className="text-xs leading-relaxed text-ink-muted">
            Its dishes stay on the draft and move to Uncategorised. Nothing changes for diners until
            you publish.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setDeletingCategory(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              disabled={busy}
              onClick={() => {
                const target = deletingCategory;
                setDeletingCategory(null);
                if (target?.id) void run(() => ownerApi.deleteCategory(db, target.id), 'Category deleted');
              }}
            >
              Delete category
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet open={addCategoryOpen} onClose={() => setAddCategoryOpen(false)} label="Add category">
        <form
          className="space-y-3 pt-6"
          onSubmit={(e) => {
            e.preventDefault();
            addCategory();
          }}
        >
          <h2 className="text-base font-extrabold tracking-tight text-ink">Add a category</h2>
          <div>
            <label htmlFor="ownerCategoryType" className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Type (optional)
            </label>
            <select
              id="ownerCategoryType"
              value={newCategoryType}
              onChange={(e) => {
                const slug = e.target.value;
                setNewCategoryType(slug);
                if (slug) setNewCategoryName(dishCategoryLabel(slug));
                else if (newCategoryName === dishCategoryLabel(newCategoryType)) setNewCategoryName('');
              }}
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            >
              <option value="">Custom category</option>
              {DISH_CATEGORIES.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ownerCategoryName" className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Name
            </label>
            <input
              id="ownerCategoryName"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              maxLength={80}
              placeholder="e.g. Wood-Fired Mains"
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy || !newCategoryName.trim()}>
            Add category
          </Button>
        </form>
      </Sheet>

      {dishSheet && (
        <OwnerDishSheet
          key={`${dishSheet.mode}-${dishSheet.dish?.id ?? dishSheet.categoryId ?? 'new'}`}
          open
          mode={dishSheet.mode}
          dish={dishSheet.dish}
          categories={categories}
          initialCategoryId={dishSheet.categoryId}
          initialCategorySlug={dishSheet.categorySlug}
          categoryName={dishSheet.categoryName}
          busy={busy}
          onSave={saveDish}
          onDelete={deleteDish}
          onClose={() => setDishSheet(null)}
        />
      )}
    </section>
  );
}
