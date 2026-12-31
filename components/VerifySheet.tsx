'use client';

import { Sheet } from '@/components/sheet';
import { freshnessLabel, voteLabel } from '@/lib/verification';
import type { VerificationCounts, VerificationVote } from '@/lib/types';
import { cn } from '@/components/ui/utils';

interface VerifySheetProps {
  open: boolean;
  counts: VerificationCounts;
  myVote: VerificationVote | null;
  canVote: boolean;
  onVote: (vote: VerificationVote) => void;
  onClose: () => void;
}

export function VerifySheet({ open, counts, myVote, canVote, onVote, onClose }: VerifySheetProps) {
  return (
    <Sheet open={open} onClose={onClose} label="Is this menu still accurate?">
      <div className="space-y-4 pt-6">
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-[#231B16]">
            Is this menu still accurate?
          </h2>
          <p role="status" className="text-[11px] text-[#6E6259] mt-1">
            {freshnessLabel(counts.freshness, counts)}
            {myVote ? ` · ${voteLabel(myVote)}` : ''}
          </p>
        </div>

        {!canVote && (
          <p className="rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] px-3 py-2 text-[11px] text-[#6E6259]">
            Check off at least one dish here before voting — votes come from diners who ate at the venue.
          </p>
        )}

        <div className="grid gap-2">
          <button
            type="button"
            disabled={!canVote}
            onClick={() => onVote('accurate')}
            className={cn(
              'w-full rounded-xl py-3 text-xs font-bold transition active:scale-95',
              myVote === 'accurate'
                ? 'bg-[#C85A32] text-white'
                : 'bg-white border border-[#EBE4DA] text-[#231B16] hover:bg-[#FAF7F2]',
              !canVote && 'opacity-50'
            )}
          >
            Still accurate
          </button>
          <button
            type="button"
            disabled={!canVote}
            onClick={() => onVote('changed')}
            className={cn(
              'w-full rounded-xl py-3 text-xs font-bold transition active:scale-95',
              myVote === 'changed'
                ? 'bg-[#B83227] text-white'
                : 'bg-white border border-[#EBE4DA] text-[#231B16] hover:bg-[#FAF7F2]',
              !canVote && 'opacity-50'
            )}
          >
            Menu changed
          </button>
        </div>

        <p className="text-[10px] text-[#6E6259]">
          3 “still accurate” votes mark the menu fresh. A single “changed” vote flags it for the owner.
        </p>
      </div>
    </Sheet>
  );
}
