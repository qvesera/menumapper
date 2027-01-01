'use client';

import { useState } from 'react';
import { Flag, Heart } from 'lucide-react';
import { Sheet } from '@/components/sheet';
import { QUICK_TAGS } from '@/lib/menu';
import type { LogVisibility } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Stars } from '@/components/ui/stars';
import { cn } from '@/components/ui/utils';

export interface RateTarget {
  venueDishId: string;
  name: string;
  dishId?: string | null;
  /** Category and price line under the title. */
  meta?: string;
}

interface RateNoteSheetProps {
  target: RateTarget | null;
  rating: number | null;
  tags: string[];
  note: string;
  visibility: LogVisibility;
  liked: boolean;
  tried?: boolean;
  onToggleTried?: () => void;
  onFlag?: () => void;
  onSave: (next: {
    rating: number | null;
    tags: string[];
    note: string;
    visibility: LogVisibility;
    liked: boolean;
  }) => void;
  onClose: () => void;
}

const VISIBILITIES: { id: LogVisibility; label: string }[] = [
  { id: 'private', label: 'Private' },
  { id: 'followers', label: 'Followers' },
  { id: 'public', label: 'Public' },
];

const VISIBILITY_HINT: Record<LogVisibility, string> = {
  private: 'Only you can see this',
  followers: 'Your accepted followers can see it',
  public: 'Anyone signed in can see it with your @handle',
};

export function RateNoteSheet({
  target,
  rating,
  tags,
  note,
  visibility,
  liked,
  tried = false,
  onToggleTried,
  onFlag,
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
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-ink">{target.name}</h2>
          {target.meta && <p className="mt-0.5 text-xs text-ink-muted">{target.meta}</p>}
        </div>

        {onToggleTried && (
          <div className="flex items-center justify-between rounded-xl border border-line bg-cream px-3.5 py-2.5">
            <span className="text-xs font-semibold text-ink">Mark as tried on my checklist</span>
            <button
              type="button"
              aria-pressed={tried}
              onClick={onToggleTried}
              className={cn(
                'tap-target rounded-full px-3 py-1 text-[11px] font-bold transition-[transform,background-color,color] duration-150 active:scale-[0.96]',
                tried ? 'bg-accent text-white' : 'bg-[#E6DDD1] text-[#4A3F37]'
              )}
            >
              {tried ? '✓ Tried' : 'Mark Tried'}
            </button>
          </div>
        )}

        <fieldset>
          <legend className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Your rating
          </legend>
          <div className="mt-2 flex items-center gap-2">
            <Stars
              value={draftRating ?? 0}
              onChange={(next) => setDraftRating(next)}
              label={`Rate ${target.name}`}
              size="lg"
            />
            {draftRating !== null && (
              <button
                type="button"
                onClick={() => setDraftRating(null)}
                className="text-[11px] font-semibold text-accent underline"
              >
                Clear
              </button>
            )}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Quick taste tags
          </legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_TAGS.map((tag) => (
              <Chip
                key={tag.id}
                active={draftTags.includes(tag.label)}
                onClick={() => toggleTag(tag.label)}
              >
                {tag.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <div>
          <label
            htmlFor="dishNote"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted"
          >
            Personal note
          </label>
          <textarea
            id="dishNote"
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="e.g. Great crust, ask for chilli oil on the side next time…"
            className="mt-2 w-full rounded-xl border border-[#DFD6CA] bg-cream px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={draftLiked}
            onClick={() => setDraftLiked((v) => !v)}
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors duration-150',
              draftLiked
                ? 'border-[#B83227] bg-accent-soft text-danger'
                : 'border-line bg-white text-ink-muted'
            )}
          >
            <Heart className={cn('h-3.5 w-3.5', draftLiked && 'fill-[#B83227]')} aria-hidden="true" />
            {draftLiked ? 'Liked' : 'Like'}
          </button>
        </div>

        <fieldset>
          <legend className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Who can see this
          </legend>
          <SegmentedControl
            className="mt-2"
            value={draftVisibility}
            segments={VISIBILITIES}
            onChange={setDraftVisibility}
            label="Visibility"
          />
          <p className="mt-2 text-[10px] text-ink-muted">
            {VISIBILITY_HINT[draftVisibility]}
          </p>
        </fieldset>

        <div className="flex items-center justify-between gap-2 border-t border-[#EFE8DF] pt-3">
          {onFlag ? (
            <button
              type="button"
              onClick={onFlag}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8C4A32] hover:underline"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              Flag price / discontinued
            </button>
          ) : (
            <span />
          )}
          <Button type="submit" size="sm" className="min-w-[96px]">
            Save log
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
