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
import { formatInr } from '@/lib/split';
import type { DishLog } from '@/lib/repo';
import { DISH_CATEGORIES, dishCategoryLabel } from '@/lib/taxonomy';
import { cn } from '@/components/ui/utils';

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
  })).filter((g) => g.items.length > 0);

  const vote = async (proposal: DishProposal, value: ProposalVote) => {
    if (busyId) return;
    if (!viewerId) {
      onToast('Sign in to verify dishes');
      return;
    }
    if (!online) {
      onToast('Offline — voting needs a connection');
      return;
    }
    setBusyId(proposal.id);
    try {
      const res = await communityApi.vote(db, proposal.id, value);
      onToast(
        res.status === 'verified'
          ? 'Confirmed — this dish is now on the community menu'
          : res.status === 'disputed'
            ? 'Marked as disputed'
            : `Thanks — ${res.confirm_count}/3 confirmations`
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
    <section className="px-4 pb-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
          Community dishes
        </h3>
        <span className="text-[10px] text-[#6E6259]">added &amp; verified by diners</span>
      </div>

      {verifiedGroups.map(({ category, items }) => (
        <div key={category.slug} className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C7E73]">
            {category.label}
          </p>
          {items.map((p) => {
            const vd = p.venue_dish_id ?? null;
            const myLog = vd ? logByVd.get(vd) : undefined;
            const myRating = myLog?.rating ?? null;
            const avg = vd ? ratings[vd] : undefined;
            return (
              <article
                key={p.id}
                className="rounded-xl bg-white border border-[#EBE4DA] px-3 py-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {p.dietary === 'veg' ? (
                        <span className="veg-mark" aria-label="Vegetarian" />
                      ) : (
                        <span className="nonveg-mark" aria-label="Non-vegetarian" />
                      )}
                      <span className="text-[13px] font-bold text-[#231B16] truncate">{p.name}</span>
                      <span className="rounded-full bg-[#E7F3EA] text-[#1E7E45] px-2 py-0.5 text-[9px] font-bold">
                        Verified · {p.confirm_count}
                      </span>
                    </div>
                    {p.description && (
                      <p className="text-[11px] text-[#6E6259] mt-1 leading-relaxed">{p.description}</p>
                    )}
                    {avg && (
                      <p className="text-[10px] font-semibold text-[#A64422] mt-1">
                        ★ {avg.avg} · {avg.count} rating{avg.count === 1 ? '' : 's'}
                      </p>
                    )}
                  </div>
                  <span className="text-[11px] font-bold text-[#A64422] shrink-0">
                    {formatInr(p.price_minor)}
                  </span>
                </div>
                {vd && (
                  <div className="flex items-center justify-between gap-2 mt-2">
                    <div className="flex gap-1" role="group" aria-label={`Rate ${p.name}`}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Rate ${p.name} ${star} stars`}
                          onClick={() => {
                            if (!viewerId) {
                              onToast('Sign in to rate dishes');
                              return;
                            }
                            if (!online) {
                              onToast('Offline — rating needs a connection');
                              return;
                            }
                            onRate(vd, star);
                          }}
                          className={cn(
                            'w-5 h-5 rounded-full text-[9px] font-bold transition',
                            myRating && myRating >= star
                              ? 'bg-[#F5A888] text-white'
                              : 'bg-[#EBE4DA] text-[#6E6259] hover:bg-[#F5A888]'
                          )}
                        >
                          {star}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!viewerId) {
                          onToast('Sign in to review dishes');
                          return;
                        }
                        onNote(p);
                      }}
                      className="text-[11px] font-semibold text-[#8C4A32] hover:underline"
                    >
                      {myLog?.note ? 'Edit review' : 'Review'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ))}

      {pending.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C7E73]">
            Needs confirmation ({pending.length})
          </p>
          {pending.map((p) => {
            const mine = viewerId === p.proposed_by;
            const canVote = canVoteOnProposal(p, viewerId);
            return (
              <article key={p.id} className="rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] px-3 py-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="text-[12px] font-bold text-[#231B16] truncate">{p.name}</span>
                    {p.price_minor > 0 && (
                      <span className="text-[10px] font-bold text-[#6E6259]">
                        {formatInr(p.price_minor)}
                      </span>
                    )}
                    {p.description && (
                      <span className="text-[10px] text-[#6E6259] truncate">“{p.description}”</span>
                    )}
                  </div>
                  <span
                    className={cn(
                      'text-[9px] font-bold uppercase rounded-full px-2 py-0.5 shrink-0',
                      p.status === 'disputed'
                        ? 'bg-[#F9EBE4] text-[#B83227]'
                        : 'bg-[#F5EFE6] text-[#785E45]'
                    )}
                  >
                    {p.status}
                  </span>
                </div>

                <p className="text-[10px] text-[#6E6259]">
                  {dishCategoryLabel(p.category_slug)} · {proposalProgressLabel(p)}
                </p>

                {mine ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-[#6E6259]">You suggested this</span>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => void withdraw(p)}
                      className="text-[10px] font-bold text-[#B83227] underline disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                ) : canVote ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === p.id || p.my_vote === 'confirm'}
                      onClick={() => void vote(p, 'confirm')}
                      className={cn(
                        'rounded-lg px-3 py-1.5 text-[10px] font-bold disabled:opacity-60',
                        p.my_vote === 'confirm'
                          ? 'bg-[#E7F3EA] text-[#1E7E45]'
                          : 'bg-[#C85A32] text-white'
                      )}
                    >
                      {p.my_vote === 'confirm' ? 'You confirmed' : 'Confirm it exists'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === p.id || p.my_vote === 'dispute'}
                      onClick={() => void vote(p, 'dispute')}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-[10px] font-bold disabled:opacity-60',
                        p.my_vote === 'dispute'
                          ? 'border-[#B83227] bg-[#F9EBE4] text-[#B83227]'
                          : 'border-[#EBE4DA] bg-white text-[#231B16]'
                      )}
                    >
                      {p.my_vote === 'dispute' ? 'You disputed' : 'Not there / wrong'}
                    </button>
                  </div>
                ) : (
                  <p className="text-[10px] text-[#6E6259]">Sign in to verify this dish.</p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

