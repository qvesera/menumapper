'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Heart, Flag } from 'lucide-react';
import { format } from 'date-fns';
import { createClient } from '@/lib/supabase/client';
import { socialApi, socialErrorMessage } from '@/lib/social';
import { cn } from '@/components/ui/utils';

export interface ReviewLog {
  id: string;
  authorId: string;
  authorHandle: string | null;
  authorName: string;
  dishName: string;
  venueName: string;
  venueSlug: string;
  rating: number | null;
  note: string;
  liked: boolean;
  triedAt: string;
  visibility?: string;
  likes: number;
  likedByMe: boolean;
}

interface ReviewCardProps {
  log: ReviewLog;
  viewerId: string | null;
  showVisibility?: boolean;
}

export function ReviewCard({ log, viewerId, showVisibility }: ReviewCardProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const onToast = (m: string) => setMsg(m);

  const toggleLike = async () => {
    if (busy) return;
    if (!viewerId) {
      onToast('Sign in to like reviews');
      return;
    }
    setBusy(true);
    try {
      if (log.likedByMe) await socialApi.unlikeLog(db, log.id);
      else await socialApi.likeLog(db, log.id);
      router.refresh();
    } catch (err) {
      onToast(socialErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const report = async () => {
    if (busy) return;
    if (!viewerId) {
      onToast('Sign in to report content');
      return;
    }
    if (!window.confirm('Report this review to the DishLog team?')) return;
    setBusy(true);
    try {
      await socialApi.report(db, { logId: log.id, reason: 'other' });
      onToast('Reported — thanks');
    } catch (err) {
      onToast(socialErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="rounded-xl bg-white border border-[#EBE4DA] px-3 py-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-bold text-[#231B16] truncate">
          {log.authorHandle ? (
            <Link href={`/u/${log.authorHandle}`} className="hover:underline">
              {log.authorName}
            </Link>
          ) : (
            log.authorName
          )}
          <span className="font-semibold text-[#6E6259]">
            {' '}
            · <Link href={`/venue/${log.venueSlug}`} className="hover:underline">{log.venueName}</Link>
          </span>
        </div>
        <span className="text-[10px] text-[#8C7E73] shrink-0">{format(new Date(log.triedAt), 'd MMM')}</span>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[12px] font-bold text-[#231B16]">{log.dishName}</span>
        {log.rating ? (
          <span className="text-[11px] font-bold text-[#A64422]">★ {log.rating}</span>
        ) : null}
        {log.liked && (
          <Heart className="w-3 h-3 text-[#B83227] fill-[#B83227]" aria-label="Liked by author" />
        )}
        {showVisibility && log.visibility && (
          <span className="rounded-full bg-[#F5EFE6] text-[#785E45] px-2 py-0.5 text-[9px] font-bold uppercase">
            {log.visibility}
          </span>
        )}
      </div>

      {log.note && <p className="text-[11px] text-[#5B4F46] leading-relaxed">“{log.note}”</p>}

      <div className="flex items-center gap-3 pt-0.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void toggleLike()}
          aria-pressed={log.likedByMe}
          className={cn(
            'flex items-center gap-1 text-[10px] font-bold disabled:opacity-50',
            log.likedByMe ? 'text-[#B83227]' : 'text-[#6E6259] hover:text-[#B83227]'
          )}
        >
          <Heart className={cn('w-3 h-3', log.likedByMe && 'fill-[#B83227]')} />
          {log.likes > 0 ? log.likes : 'Like'}
        </button>
        {viewerId && viewerId !== log.authorId && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void report()}
            className="flex items-center gap-1 text-[10px] font-semibold text-[#8C7E73] hover:text-[#B83227] disabled:opacity-50"
          >
            <Flag className="w-3 h-3" /> Report
          </button>
        )}
      </div>
      {msg && (
        <p role="status" className="text-[10px] text-[#6E6259]">
          {msg}
        </p>
      )}
    </article>
  );
}
