'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  communityApi,
  canVoteOnProposal,
  proposalErrorMessage,
  proposalProgressLabel,
  type DishProposal,
  type ProposalVote,
} from '@/lib/community';
import { formatMenuPrice } from '@/lib/split';
import type { DishLog } from '@/lib/repo';
import { DISH_CATEGORIES, dishCategoryLabel } from '@/lib/taxonomy';
import { Card } from '@/components/ui/surface';
import { Tag } from '@/components/ui/chip';
import { Stars } from '@/components/ui/stars';
import { Button } from '@/components/ui/button';

interface CommunityDishesProps {
  proposals: DishProposal[];
  viewerId: string | null;
  online: boolean;
  ratings: Record<string, { avg: number; count: number }>;
  logByVd: Map<string, DishLog>;
  onRate: (venueDishId: string, rating: number) => void;
  onNote: (proposal: DishProposal) => void;
  onToast: (message: string) => void;
}

/** Dishes added by diners and confirmed by other diners. Verified ones are
 *  rateable like menu dishes (logs key on the stable venue_dish identity). */
export function CommunityDishes({
  proposals,
  viewerId,
  online,
  ratings,
  logByVd,
  onRate,
  onNote,
  onToast,
}: CommunityDishesProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (proposals.length === 0) return null;

  const verified = proposals.filter((p) => p.status === 'verified');
  const pending = proposals.filter((p) => p.status !== 'verified');
  const slugOf = (p: DishProposal) =>
    DISH_CATEGORIES.some((c) => c.slug === p.category_slug) ? p.category_slug : 'other';
  const verifiedGroups = DISH_CATEGORIES.map((category) => ({
    category,
    items: verified.filter((p) => slugOf(p) === category.slug),
  })).filter((group) => group.items.length > 0);

  const vote = async (proposal: DishProposal, value: ProposalVote) => {
    if (busyId) return;
    if (!viewerId) {
      onToast('Sign in to verify dishes');
      return;
    }
    if (!online) {
      onToast('Offline: voting needs a connection');
      return;
    }
    setBusyId(proposal.id);
    try {
      const res = await communityApi.vote(db, proposal.id, value);
      onToast(
        res.status === 'verified'
          ? 'Confirmed: this dish is now on the community menu'
          : res.status === 'disputed'
            ? 'Marked as disputed'
            : `Thanks: ${res.confirm_count}/3 confirmations`
      );
      router.refresh();
    } catch (err) {
      onToast(proposalErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const withdraw = async (proposal: DishProposal) => {
    if (busyId) return;
    setBusyId(proposal.id);
    try {
      await communityApi.withdraw(db, proposal.id);
      onToast('Suggestion removed');
      router.refresh();
    } catch (err) {
      onToast(proposalErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-3 px-4 pb-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">Community dishes</h3>
        <span className="text-[10px] text-ink-muted">added and verified by diners</span>
      </div>

      {verifiedGroups.map(({ category, items }) => (
        <div key={category.slug} className="space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C7E73]">{category.label}</p>
          {items.map((p) => {
            const vd = p.venue_dish_id ?? null;
            const myLog = vd ? logByVd.get(vd) : undefined;
            const myRating = myLog?.rating ?? 0;
            const avg = vd ? ratings[vd] : undefined;
            return (
              <Card key={p.id}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={p.dietary === 'veg' ? 'veg-mark' : 'nonveg-mark'}
                        aria-label={p.dietary === 'veg' ? 'Vegetarian' : 'Non-vegetarian'}
                      />
                      <span className="truncate text-[13px] font-bold text-ink">{p.name}</span>
                      <Tag tone="verified">Verified · {p.confirm_count}</Tag>
                    </div>
                    {p.description && (
                      <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{p.description}</p>
                    )}
                    {avg && avg.count > 0 && (
                      <p className="mt-1 text-[10px] font-semibold text-[#A64422]">
                        ★ {avg.avg.toFixed(1)} · {avg.count} rating{avg.count === 1 ? '' : 's'}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] font-bold tabular-nums text-[#A64422]">
                    {formatMenuPrice(p.price_minor)}
                  </span>
                </div>
                {vd && (
                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#F2ECE3] pt-2">
                    <Stars
                      value={myRating}
                      label={`Rate ${p.name}`}
                      onChange={(star) => {
                        if (!viewerId) {
                          onToast('Sign in to rate dishes');
                          return;
                        }
                        if (!online) {
                          onToast('Offline: rating needs a connection');
                          return;
                        }
                        onRate(vd, star);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!viewerId) {
                          onToast('Sign in to review dishes');
                          return;
                        }
                        onNote(p);
                      }}
                      className="text-[11px] font-semibold text-accent hover:underline"
                    >
                      {myLog?.note ? 'Edit review' : 'Review'}
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ))}

      {pending.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C7E73]">
            Needs confirmation ({pending.length})
          </p>
          {pending.map((p) => {
            const mine = viewerId === p.proposed_by;
            const canVote = canVoteOnProposal(p, viewerId);
            return (
              <Card key={p.id} className="space-y-2 bg-cream">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="truncate text-[12px] font-bold text-ink">{p.name}</span>
                    {p.price_minor > 0 && (
                      <span className="text-[10px] font-bold tabular-nums text-ink-muted">
                        {formatMenuPrice(p.price_minor)}
                      </span>
                    )}
                    {p.description && (
                      <span className="truncate text-[10px] text-ink-muted">“{p.description}”</span>
                    )}
                  </div>
                  <Tag tone={p.status === 'disputed' ? 'accent' : 'neutral'}>{p.status}</Tag>
                </div>
                <p className="text-[10px] text-ink-muted">
                  {dishCategoryLabel(p.category_slug)} · {proposalProgressLabel(p)}
                </p>
                {mine ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-ink-muted">You suggested this</span>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => void withdraw(p)}
                      className="text-[10px] font-bold text-danger underline disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                ) : canVote ? (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant={p.my_vote === 'confirm' ? 'secondary' : 'primary'}
                      disabled={busyId === p.id || p.my_vote === 'confirm'}
                      onClick={() => void vote(p, 'confirm')}
                    >
                      {p.my_vote === 'confirm' ? 'You confirmed' : 'Confirm it exists'}
                    </Button>
                    <Button
                      size="sm"
                      variant={p.my_vote === 'dispute' ? 'danger' : 'secondary'}
                      disabled={busyId === p.id || p.my_vote === 'dispute'}
                      onClick={() => void vote(p, 'dispute')}
                    >
                      {p.my_vote === 'dispute' ? 'You disputed' : 'Not there / wrong'}
                    </Button>
                  </div>
                ) : (
                  <p className="text-[10px] text-ink-muted">Sign in to verify this dish.</p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
