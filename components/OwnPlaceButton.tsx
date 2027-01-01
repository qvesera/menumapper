'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Store } from 'lucide-react';
import { Sheet } from '@/components/sheet';
import { createClient } from '@/lib/supabase/client';
import { claimErrorMessage, claimView, submitVenueClaim, type VenueClaim } from '@/lib/claims';

interface OwnPlaceButtonProps {
  venueId: string;
  venueSlug: string;
  venueName: string;
  signedIn: boolean;
  isMember: boolean;
  claim: Pick<VenueClaim, 'status' | 'contact' | 'note' | 'review_note' | 'created_at'> | null;
  online: boolean;
  onToast: (message: string) => void;
}

/**
 * "Own this place?": the entry point of the owner verification flow. A venue
 * added by the community has no venue_members row until a claim is approved, so
 * this is how an owner gets to the console. Submitting grants nothing: the claim
 * is reviewed by an operator (see scripts/review-claims.mjs).
 */
export function OwnPlaceButton({
  venueId,
  venueSlug,
  venueName,
  signedIn,
  isMember,
  claim,
  online,
  onToast,
}: OwnPlaceButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const view = claimView({ signedIn, isMember, claim });

  if (view.kind === 'hidden') {
    return (
      <div className="flex items-center justify-between gap-2 border-b border-[#EBE4DA] bg-[#FAF7F2] px-4 py-2">
        <span className="text-[11px] font-semibold text-[#6E6259]">You manage this venue</span>
        <Link
          href={`/owner/${venueSlug}`}
          className="flex items-center gap-1 text-[11px] font-bold text-[#A64422] hover:underline"
        >
          <Store className="w-3 h-3" /> Owner console
        </Link>
      </div>
    );
  }

  if (view.kind === 'pending') {
    return (
      <div className="flex items-center gap-2 border-b border-[#EBE4DA] bg-[#FAF7F2] px-4 py-2">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#C85A32]" />
        <p className="text-[11px] font-semibold text-[#231B16]">
          Claim under review.{' '}
          <span className="font-normal text-[#6E6259]">
            The owner console opens up once it is approved.
          </span>
        </p>
      </div>
    );
  }

  const rejected = view.kind === 'rejected' ? view.reviewNote : null;

  return (
    <div className="border-b border-[#EBE4DA] bg-[#FAF7F2] px-4 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-[#231B16]">
            {rejected ? 'Claim not approved' : 'Run this place?'}
          </p>
          {rejected && (
            <p className="text-[10px] text-[#6E6259] mt-0.5 line-clamp-2">
              {rejected} You can send another claim with more detail.
            </p>
          )}
        </div>
        {view.kind === 'signed_out' ? (
          <Link
            href={`/login?next=/venue/${venueSlug}`}
            className="shrink-0 rounded-full border border-[#C85A32] bg-white px-3 py-1.5 text-[11px] font-bold text-[#A64422]"
          >
            Own this place?
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setOpen(true);
            }}
            className="shrink-0 rounded-full border border-[#C85A32] bg-white px-3 py-1.5 text-[11px] font-bold text-[#A64422] active:scale-95"
          >
            Own this place?
          </button>
        )}
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} label={`Claim ${venueName}`}>
        <form
          className="space-y-4 pt-6"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || !online) return;
            setBusy(true);
            setError(null);
            try {
              const db = createClient();
              await submitVenueClaim(db, venueId, contact.trim(), note.trim());
              setOpen(false);
              setContact('');
              setNote('');
              onToast('Claim sent for review');
              router.refresh();
            } catch (err) {
              setError(claimErrorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#231B16]">
              Claim “{venueName}”
            </h2>
            <p className="text-[11px] text-[#6E6259] mt-1">
              Tell us how to reach the venue and we will review it. Once approved this account becomes
              its owner and can publish the menu.
            </p>
          </div>

          <div>
            <label
              htmlFor="claimContact"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
            >
              Phone, email or handle
            </label>
            <input
              id="claimContact"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              required
              minLength={5}
              maxLength={120}
              placeholder="+91 98765 43210"
              className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
            />
          </div>

          <div>
            <label
              htmlFor="claimNote"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
            >
              Anything that proves it is yours (optional)
            </label>
            <textarea
              id="claimNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="The listing phone number, your Instagram page, the FSSAI number..."
              className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
            />
          </div>

          {error && (
            <p role="alert" className="text-[11px] font-semibold text-[#B83227]">
              {error}
            </p>
          )}
          {!online && (
            <p className="text-[11px] font-semibold text-[#6E6259]">
              You are offline: connect to send the claim.
            </p>
          )}

          <button
            type="submit"
            disabled={busy || !online}
            className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-60"
          >
            {busy ? 'Sending…' : 'Send claim'}
          </button>
        </form>
      </Sheet>
    </div>
  );
}

