'use client';

import { useState } from 'react';
import { Heart } from 'lucide-react';
import { Sheet } from '@/components/sheet';
import { QUICK_TAGS } from '@/lib/menu';
import type { LogVisibility } from '@/lib/types';
import { cn } from '@/components/ui/utils';

export interface RateTarget {
  venueDishId: string;
  name: string;
  dishId?: string | null;
}

interface RateNoteSheetProps {
  target: RateTarget | null;
  rating: number | null;
  tags: string[];
  note: string;
  visibility: LogVisibility;
  liked: boolean;
  onSave: (next: {
    rating: number | null;
    tags: string[];
    note: string;
    visibility: LogVisibility;
    liked: boolean;
  }) => void;
  onClose: () => void;
}

const VISIBILITIES: { id: LogVisibility; label: string; hint: string }[] = [
  { id: 'private', label: 'Private', hint: 'Only you can see this' },
  { id: 'followers', label: 'Followers', hint: 'Your accepted followers can see it' },
  { id: 'public', label: 'Public', hint: 'Anyone signed in can see it with your @handle' },
];

export function RateNoteSheet({
  target,
  rating,
  tags,
  note,
  visibility,
  liked,
  onSave,
  onClose,
}: RateNoteSheetProps) {
  const [draftRating, setDraftRating] = useState<number | null>(rating);
  const [draftTags, setDraftTags] = useState<string[]>(tags);
  const [draftNote, setDraftNote] = useState(note);
  const [draftVisibility, setDraftVisibility] = useState<LogVisibility>(visibility);
  const [draftLiked, setDraftLiked] = useState(liked);

  if (!target) return null;

  const toggleTag = (label: string) => {
    setDraftTags((prev) =>
      prev.includes(label) ? prev.filter((t) => t !== label) : [...prev, label]
    );
  };

  return (
    <Sheet open={Boolean(target)} onClose={onClose} label={`Rate and review ${target.name}`}>
      <form
        className="space-y-4 pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            rating: draftRating,
            tags: draftTags,
            note: draftNote.trim(),
            visibility: draftVisibility,
            liked: draftLiked,
          });
        }}
      >
        <h2 className="text-base font-extrabold tracking-tight text-[#231B16]">{target.name}</h2>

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
            Review (optional)
          </label>
          <textarea
            id="dishNote"
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="Was it worth reordering? Portion size, spice level…"
            className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={draftLiked}
            onClick={() => setDraftLiked((v) => !v)}
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition',
              draftLiked
                ? 'border-[#B83227] bg-[#F9EBE4] text-[#B83227]'
                : 'border-[#EBE4DA] bg-white text-[#6E6259]'
            )}
          >
            <Heart className={cn('w-3.5 h-3.5', draftLiked && 'fill-[#B83227]')} />
            {draftLiked ? 'Liked' : 'Like'}
          </button>
        </div>

        <fieldset>
          <legend className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
            Who can see this
          </legend>
          <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Visibility">
            {VISIBILITIES.map((v) => (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={draftVisibility === v.id}
                onClick={() => setDraftVisibility(v.id)}
                className={cn(
                  'rounded-xl border px-2 py-2 text-[11px] font-bold transition',
                  draftVisibility === v.id
                    ? 'bg-[#C85A32] text-white border-[#C85A32]'
                    : 'bg-white text-[#6E6259] border-[#EBE4DA]'
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-[#6E6259]">
            {VISIBILITIES.find((v) => v.id === draftVisibility)?.hint}
          </p>
        </fieldset>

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
