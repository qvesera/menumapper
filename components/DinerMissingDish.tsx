'use client';

import { useMemo, useRef, useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  uploadScanImages,
  validateScanFile,
  MAX_SCAN_IMAGES,
} from '@/lib/scan/client';
import { communityApi, proposalErrorMessage } from '@/lib/community';
import { parseRupeesToMinor } from '@/lib/owner-utils';
import { DISH_CATEGORIES, dishCategoryLabel } from '@/lib/taxonomy';
import { Sheet } from '@/components/sheet';
import { cn } from '@/components/ui/utils';

interface DinerMissingDishProps {
  venueId: string;
  viewer: { id: string } | null;
  online: boolean;
  onToast: (message: string) => void;
  /** Controlled mode: the venue hero opens this sheet. */
  open?: boolean;
  onClose?: () => void;
  hideTrigger?: boolean;
}

/** Diner manually adds a dish that is missing from the menu. The request never
 *  changes the live menu: the venue owner reviews it and can approve it into
 *  their draft menu. */
export function DinerMissingDish({
  venueId,
  viewer,
  online,
  onToast,
  open: openProp,
  onClose,
  hideTrigger = false,
}: DinerMissingDishProps) {
  const db = useMemo(() => createClient(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const close = () => {
    onClose?.();
    if (openProp === undefined) setInternalOpen(false);
  };
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [dietary, setDietary] = useState<'veg' | 'nonveg'>('veg');
  const [category, setCategory] = useState('other');
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const pickFiles = (list: FileList | null) => {
    if (!list) return;
    const next: File[] = [];
    for (const file of Array.from(list)) {
      const problem = validateScanFile(file);
      if (problem) {
        onToast(problem);
        continue;
      }
      next.push(file);
    }
    setFiles(next.slice(0, MAX_SCAN_IMAGES));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewer) {
      onToast('Sign in to add a dish');
      return;
    }
    if (!online) {
      onToast('Offline: requests need a connection');
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) {
      onToast('Enter the dish name');
      return;
    }
    let priceMinor: number | null = null;
    if (price.trim()) {
      priceMinor = parseRupeesToMinor(price);
      if (priceMinor === null) {
        onToast('That price looks wrong: use 320 or 320.50');
        return;
      }
    }

    setBusy(true);
    try {
      const imagePaths = files.length > 0 ? await uploadScanImages(db, viewer.id, files) : [];
      const result = await communityApi.propose(db, {
        venueId,
        name: cleanName,
        priceMinor,
        dietary,
        description: note.trim(),
        imagePaths,
        category,
      });
      close();
      setName('');
      setPrice('');
      setDietary('veg');
      setCategory('other');
      setNote('');
      setFiles([]);
      onToast(
        result.merged
          ? 'Thanks: your confirmation was added to that dish'
          : 'Thanks: 2 more confirmations and it shows on the community menu'
      );
    } catch (err) {
      onToast(proposalErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {!hideTrigger && (
        <div className="px-4 pb-4">
          <button
            type="button"
            onClick={() => setInternalOpen(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-accent py-2.5 text-[11px] font-bold text-[#8C4A32]"
          >
            <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" /> Add a dish that&apos;s missing
          </button>
        </div>
      )}

      <Sheet open={open} onClose={close} label="Add a missing dish">
        <form onSubmit={submit} className="pt-6 space-y-4">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#231B16]">
              Add a missing dish
            </h2>
            <p className="text-[11px] text-[#6E6259] mt-1">
              Other diners confirm it: 3 confirmations and it appears under Community dishes.
              The menu itself is not changed.
            </p>
          </div>

          <div>
            <label
              htmlFor="missingDishName"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
            >
              Dish name
            </label>
            <input
              id="missingDishName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              required
              placeholder="e.g. Kulcha"
              className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label
                htmlFor="missingDishPrice"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
              >
                Price (₹, optional)
              </label>
              <input
                id="missingDishPrice"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                inputMode="decimal"
                placeholder="60"
                className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
              />
            </div>
            <fieldset>
              <legend className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
                Type
              </legend>
              <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Veg or non-veg">
                {(['veg', 'nonveg'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={dietary === option}
                    onClick={() => setDietary(option)}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-[11px] font-bold transition',
                      dietary === option
                        ? 'bg-[#C85A32] text-white border-[#C85A32]'
                        : 'bg-white text-[#6E6259] border-[#EBE4DA]'
                    )}
                  >
                    {option === 'veg' ? 'Veg' : 'Non-veg'}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <div>
            <label
              htmlFor="missingDishCategory"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
            >
              Category
            </label>
            <select
              id="missingDishCategory"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
            >
              {DISH_CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="missingDishNote"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
            >
              Note (optional)
            </label>
            <textarea
              id="missingDishNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="Where it is on the menu, portion size…"
              className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
            />
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full rounded-xl border border-[#EBE4DA] bg-white py-2.5 text-[11px] font-bold text-[#231B16]"
            >
              {files.length > 0
                ? `${files.length} photo${files.length === 1 ? '' : 's'} attached`
                : 'Attach a photo (optional)'}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              multiple
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
              onChange={(e) => {
                pickFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <p className="text-[10px] text-[#6E6259]">
              JPEG/PNG/WebP, up to 5 MB each, {MAX_SCAN_IMAGES} max.
            </p>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-60"
          >
            {busy ? 'Sending…' : 'Submit dish'}
          </button>
        </form>
      </Sheet>
    </>
  );
}

