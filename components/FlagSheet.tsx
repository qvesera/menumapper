'use client';

import { useState } from 'react';
import { Sheet } from '@/components/sheet';
import { cn } from '@/components/ui/utils';
import type { Dish } from '@/lib/repo';

export type ReportType = 'price' | 'discontinued' | 'other';

const TYPES: { id: ReportType; label: string }[] = [
  { id: 'price', label: 'Wrong price' },
  { id: 'discontinued', label: 'No longer served' },
  { id: 'other', label: 'Something else' },
];

interface FlagSheetProps {
  dish: Dish | null;
  onSubmit: (type: ReportType, note: string) => void;
  onClose: () => void;
}

export function FlagSheet({ dish, onSubmit, onClose }: FlagSheetProps) {
  const [type, setType] = useState<ReportType>('price');
  const [note, setNote] = useState('');

  if (!dish) return null;

  return (
    <Sheet open={Boolean(dish)} onClose={onClose} label={`Flag ${dish.name}`}>
      <form
        className="space-y-4 pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(type, note.trim());
        }}
      >
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-ink">
            Flag “{dish.name}”
          </h2>
          <p className="text-[11px] text-ink-muted mt-1">
            Sent to the venue owner for review. Never changes the live menu directly.
          </p>
        </div>

        <fieldset>
          <legend className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            What is wrong?
          </legend>
          <div className="mt-2 space-y-1.5">
            {TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={type === t.id}
                onClick={() => setType(t.id)}
                className={cn(
                  'w-full text-left px-3 py-2.5 rounded-xl border text-xs font-semibold transition',
                  type === t.id
                    ? 'bg-accent-soft border-accent text-accent-dark'
                    : 'bg-card border-line text-ink hover:bg-cream'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label
            htmlFor="flagNote"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted"
          >
            Details (optional)
          </label>
          <textarea
            id="flagNote"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={500}
            className="mt-2 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        <button
          type="submit"
          className="w-full rounded-xl bg-accent py-3 text-xs font-bold text-white shadow-sm active:scale-95"
        >
          Send flag
        </button>
      </form>
    </Sheet>
  );
}
