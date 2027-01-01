'use client';

import { useState } from 'react';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Banner } from '@/components/ui/surface';
import type { DraftCategory, DraftDish } from '@/lib/owner';
import { minorToRupeeInput, parseRupeesToMinor } from '@/lib/owner-utils';

export interface DishSheetValues {
  name: string;
  price: string;
  description: string;
  dietary: 'veg' | 'nonveg';
  available: boolean;
  categoryId: string | null;
  categorySlug: string | null;
}

interface OwnerDishSheetProps {
  open: boolean;
  mode: 'create' | 'edit';
  dish: DraftDish | null;
  categories: DraftCategory[];
  initialCategoryId: string | null;
  initialCategorySlug: string | null;
  categoryName?: string;
  busy: boolean;
  onSave: (values: DishSheetValues) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** Create or edit one draft dish. Remounted by key so the draft resets cleanly. */
export function OwnerDishSheet({
  open,
  mode,
  dish,
  categories,
  initialCategoryId,
  initialCategorySlug,
  categoryName,
  busy,
  onSave,
  onDelete,
  onClose,
}: OwnerDishSheetProps) {
  const [name, setName] = useState(dish?.name ?? '');
  const [price, setPrice] = useState(dish ? minorToRupeeInput(dish.price_minor) : '');
  const [description, setDescription] = useState(dish?.description ?? '');
  const [dietary, setDietary] = useState<'veg' | 'nonveg'>(dish?.dietary ?? 'veg');
  const [available, setAvailable] = useState(dish?.available ?? true);
  const [categoryId, setCategoryId] = useState<string>(dish?.category_id ?? initialCategoryId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!open) return null;
  const editing = mode === 'edit';

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter a dish name.');
      return;
    }
    if (parseRupeesToMinor(price) === null) {
      setError('Enter a price like 320 or 320.50');
      return;
    }
    setError(null);
    const category = categories.find((c) => c.id === categoryId);
    onSave({
      name: cleanName,
      price,
      description: description.trim(),
      dietary,
      available,
      categoryId: categoryId || null,
      categorySlug: category ? category.category_slug : categoryId ? initialCategorySlug : null,
    });
  };

  const field =
    'mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none';
  const label = 'block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted';

  return (
    <Sheet open={open} onClose={onClose} label={editing ? `Edit ${dish?.name ?? 'dish'}` : 'Add a dish'}>
      <form className="space-y-3 pt-6" onSubmit={submit}>
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-ink">
            {editing ? 'Edit dish' : categoryName ? `Add a dish to ${categoryName}` : 'Add a dish'}
          </h2>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Changes stay on the draft until you publish.
          </p>
        </div>

        <div>
          <label htmlFor="ownerDishName" className={label}>
            Name
          </label>
          <input
            id="ownerDishName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            placeholder="e.g. Truffle Mushroom Flatbread"
            className={field}
          />
        </div>

        <div>
          <label htmlFor="ownerDishPrice" className={label}>
            Price (₹)
          </label>
          <input
            id="ownerDishPrice"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder="320"
            className={field}
          />
        </div>

        <div>
          <label htmlFor="ownerDishDescription" className={label}>
            Description (optional)
          </label>
          <textarea
            id="ownerDishDescription"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            maxLength={240}
            placeholder="One line diners read under the name"
            className={field}
          />
        </div>

        <div>
          <span className={label}>Type</span>
          <SegmentedControl
            className="mt-1.5"
            value={dietary}
            segments={[
              { id: 'veg', label: 'Veg' },
              { id: 'nonveg', label: 'Non-veg' },
            ]}
            onChange={setDietary}
            label="Veg or non-veg"
          />
        </div>

        {categories.length > 0 && (
          <div>
            <label htmlFor="ownerDishCategory" className={label}>
              Category
            </label>
            <select
              id="ownerDishCategory"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={field}
            >
              <option value="">Uncategorised</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <label className="flex items-start gap-3 rounded-xl border border-line bg-white px-3 py-2.5">
          <input
            type="checkbox"
            role="switch"
            checked={available}
            onChange={(e) => setAvailable(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#C85A32]"
          />
          <span>
            <span className="block text-xs font-semibold text-ink">Available</span>
            <span className="block text-[10px] text-ink-muted">
              Turn off when the kitchen runs out. Diners see it as unavailable.
            </span>
          </span>
        </label>

        {error && (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        )}

        {confirmDelete && dish && (
          <div className="space-y-2 rounded-xl border border-[#E7D2CB] bg-accent-soft p-3">
            <p className="text-[11px] font-semibold text-ink">
              Remove “{dish.name}” from the draft? It disappears from the menu when you publish.
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" className="flex-1" onClick={() => setConfirmDelete(false)}>
                Keep it
              </Button>
              <Button size="sm" variant="danger" className="flex-1" disabled={busy} onClick={onDelete}>
                Remove dish
              </Button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          {editing && dish && !confirmDelete && (
            <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          )}
          <span className="flex-1" />
          <Button size="sm" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" type="submit" disabled={busy}>
            {editing ? 'Save dish' : 'Add to draft'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
