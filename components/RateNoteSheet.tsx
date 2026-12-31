'use client';

import { useState } from 'react';
import { Sheet } from '@/components/sheet';
import { QUICK_TAGS } from '@/lib/menu';
import { cn } from '@/components/ui/utils';
import type { Dish } from '@/lib/repo';

interface RateNoteSheetProps {
  dish: Dish | null;
  rating: number | null;
  tags: string[];
  note: string;
  onSave: (next: { rating: number | null; tags: string[]; note: string }) => void;
  onClose: () => void;
}

export function RateNoteSheet({ dish, rating, tags, note, onSave, onClose }: RateNoteSheetProps) {
  const [draftRating, setDraftRating] = useState<number | null>(rating);
  const [draftTags, setDraftTags] = useState<string[]>(tags);
  const [draftNote, setDraftNote] = useState(note);

  if (!dish) return null;

  const toggleTag = (label: string) => {
    setDraftTags((prev) =>
      prev.includes(label) ? prev.filter((t) => t !== label) : [...prev, label]
    );
  };

  return (
    <Sheet
      open={Boolean(dish)}
      onClose={onClose}
      label={`Rate and note ${dish.name}`}
    >
      <form
        className="space-y-4 pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ rating: draftRating, tags: draftTags, note: draftNote.trim() });
        }}
      >
        <h2 className="text-base font-extrabold tracking-tight text-[#231B16]">{dish.name}</h2>

        <fieldset>
          <legend className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
            Rating
          </legend>
          <div className="flex gap-2 mt-2" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={draftRating === star}
                aria-label={`${star} star${star === 1 ? '' : 's'}`}
                onClick={() => setDraftRating(star)}
                className={cn(
                  'w-9 h-9 rounded-full text-xs font-bold transition star-btn',
                  draftRating !== null && draftRating >= star
                    ? 'bg-[#F5A888] text-white'
                    : 'bg-[#EBE4DA] text-[#6E6259]'
                )}
              >
                {star}
              </button>
            ))}
            {draftRating !== null && (
              <button
                type="button"
                onClick={() => setDraftRating(null)}
                className="text-[11px] font-semibold text-[#8C4A32] underline ml-1"
              >
                Clear
              </button>
            )}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
            Tags
          </legend>
          <div className="flex flex-wrap gap-2 mt-2">
            {QUICK_TAGS.map((tag) => {
              const active = draftTags.includes(tag.label);
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTag(tag.label)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-[11px] font-semibold border transition',
                    active
                      ? 'bg-[#C85A32] text-white border-[#C85A32]'
                      : 'bg-white text-[#6E6259] border-[#EBE4DA] hover:bg-[#FAF7F2]'
                  )}
                >
                  {tag.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label
            htmlFor="dishNote"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
          >
            Note
          </label>
          <textarea
            id="dishNote"
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Was it worth reordering? Portion size, spice level…"
            className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
          />
        </div>

        <button
          type="submit"
          className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95"
        >
          Save
        </button>
      </form>
    </Sheet>
  );
}
