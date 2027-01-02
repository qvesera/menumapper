'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Flag, Heart } from 'lucide-react';
import { format } from 'date-fns';
import { createClient } from '@/lib/supabase/client';
import { socialApi, socialErrorMessage } from '@/lib/social';
import { Card } from '@/components/ui/surface';
import { ShareButton } from '@/components/ShareButton';
import { Avatar } from '@/components/ui/avatar';
import { Stars } from '@/components/ui/stars';
import { Tag } from '@/components/ui/chip';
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

/** POC social review card: avatar, author, venue, dish, stars, note, like and report. */
export function ReviewCard({ log, viewerId, showVisibility }: ReviewCardProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const toggleLike = async () => {
    if (busy) return;
    if (!viewerId) {
      setMsg('Sign in to like reviews');
      return;
    }
    setBusy(true);
    try {
      if (log.likedByMe) await socialApi.unlikeLog(db, log.id);
      else await socialApi.likeLog(db, log.id);
      router.refresh();
    } catch (err) {
      setMsg(socialErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const report = async () => {
    if (busy) return;
    if (!viewerId) {
      setMsg('Sign in to report content');
      return;
    }
    if (!window.confirm('Report this review to the DishLog team?')) return;
    setBusy(true);
    try {
      await socialApi.report(db, { logId: log.id, reason: 'other' });
      setMsg('Reported: thanks');
    } catch (err) {
      setMsg(socialErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id={`log-${log.id}`} className="space-y-2 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar name={log.authorName} seed={log.authorHandle ?? log.authorId} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold text-ink">
              {log.authorHandle ? (
                <Link href={`/u/${log.authorHandle}`} className="hover:underline">
                  {log.authorName}
                </Link>
              ) : (
                log.authorName
              )}
              {log.authorHandle && (
                <span className="font-semibold text-ink-muted"> @{log.authorHandle}</span>
              )}
            </p>
            <p className="truncate text-[10px] text-ink-muted">
              {log.venueSlug ? (
                <Link href={`/venue/${log.venueSlug}`} className="hover:underline">
                  {log.venueName}
                </Link>
              ) : (
                log.venueName
              )}
              <span> · {format(new Date(log.triedAt), 'd MMM')}</span>
            </p>
          </div>
        </div>
        {log.rating ? <Stars value={log.rating} /> : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] font-bold text-ink">{log.dishName}</span>
        {log.liked && <Tag tone="accent">Liked it</Tag>}
        {showVisibility && log.visibility && <Tag>{log.visibility}</Tag>}
      </div>

      {log.note && <p className="text-[11px] leading-relaxed text-ink-muted">“{log.note}”</p>}

      <div className="flex items-center gap-3 border-t border-line pt-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void toggleLike()}
          aria-pressed={log.likedByMe}
          className={cn(
            'inline-flex items-center gap-1 text-[10px] font-bold transition-colors duration-150 disabled:opacity-50',
            log.likedByMe ? 'text-danger' : 'text-ink-muted hover:text-danger'
          )}
        >
          <Heart className={cn('h-3 w-3', log.likedByMe && 'fill-danger')} aria-hidden="true" />
          {log.likes > 0 ? log.likes : 'Like'}
        </button>
        {log.authorHandle && (
          <ShareButton
            target={{
              kind: 'review',
              handle: log.authorHandle,
              logId: log.id,
              dishName: log.dishName,
              venueName: log.venueName,
            }}
            label={`Share ${log.authorName}'s review of ${log.dishName}`}
            tone="plain"
            className="tap-target h-6 w-6"
            onToast={setMsg}
          />
        )}
        {viewerId && viewerId !== log.authorId && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void report()}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink-muted transition-colors duration-150 hover:text-danger disabled:opacity-50"
          >
            <Flag className="h-3 w-3" aria-hidden="true" /> Report
          </button>
        )}
      </div>
      {msg && (
        <p role="status" className="text-[10px] text-ink-muted">
          {msg}
        </p>
      )}
    </Card>
  );
}
