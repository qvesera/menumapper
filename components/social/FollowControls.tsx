'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { socialApi, socialErrorMessage } from '@/lib/social';
import { cn } from '@/components/ui/utils';

interface FollowControlsProps {
  handle: string;
  follow: 'accepted' | 'pending' | null;
  blocked: boolean;
  isSelf: boolean;
}

export function FollowControls({ handle, follow, blocked, isSelf }: FollowControlsProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>, message?: string) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (message) setMsg(message);
      router.refresh();
    } catch (err) {
      setMsg(socialErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (isSelf) {
    return (
      <Link
        href="/settings"
        className="rounded-xl border border-[#EBE4DA] bg-white px-3 py-1.5 text-[11px] font-bold text-[#231B16]"
      >
        Edit profile
      </Link>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {blocked ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => socialApi.unblock(db, handle), 'Unblocked')}
            className="rounded-xl border border-[#EBE4DA] bg-white px-3 py-1.5 text-[11px] font-bold text-[#231B16] disabled:opacity-50"
          >
            Unblock
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (follow) {
                  void run(
                    () => socialApi.unfollow(db, handle),
                    follow === 'pending' ? 'Request cancelled' : 'Unfollowed'
                  );
                } else {
                  void run(async () => {
                    const status = await socialApi.follow(db, handle);
                    setMsg(status === 'pending' ? 'Follow request sent' : 'Following');
                  });
                }
              }}
              className={cn(
                'rounded-xl px-3 py-1.5 text-[11px] font-bold disabled:opacity-50',
                follow === 'accepted'
                  ? 'border border-[#EBE4DA] bg-white text-[#231B16]'
                  : follow === 'pending'
                    ? 'border border-[#EBE4DA] bg-[#FAF7F2] text-[#6E6259]'
                    : 'bg-[#C85A32] text-white'
              )}
            >
              {follow === 'accepted' ? 'Following' : follow === 'pending' ? 'Requested' : 'Follow'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    `Block @${handle}? They will not be able to follow you or see your profile.`
                  )
                ) {
                  void run(() => socialApi.block(db, handle), 'Blocked');
                }
              }}
              className="text-[10px] font-semibold text-[#8C7E73] hover:text-[#B83227] disabled:opacity-50"
            >
              Block
            </button>
          </>
        )}
      </div>
      {msg && (
        <p role="status" className="text-[10px] text-[#6E6259]">
          {msg}
        </p>
      )}
    </div>
  );
}

interface RequestActionsProps {
  requests: { id: string; handle: string; display_name: string }[];
}

export function RequestActions({ requests }: RequestActionsProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (requests.length === 0) return null;

  const respond = async (id: string, accept: boolean) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await socialApi.respondRequest(db, id, accept);
      router.refresh();
    } catch (err) {
      // surface through button label fallback: no toast here
      window.alert(socialErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
        Follow requests ({requests.length})
      </h3>
      {requests.map((r) => (
        <div
          key={r.id}
          className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#EBE4DA] px-3 py-2.5"
        >
          <Link href={`/u/${r.handle}`} className="text-xs font-bold text-[#231B16] hover:underline">
            {r.display_name} <span className="font-semibold text-[#6E6259]">@{r.handle}</span>
          </Link>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busyId === r.id}
              onClick={() => void respond(r.id, true)}
              className="rounded-lg bg-[#C85A32] px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-50"
            >
              Accept
            </button>
            <button
              type="button"
              disabled={busyId === r.id}
              onClick={() => void respond(r.id, false)}
              className="rounded-lg border border-[#EBE4DA] bg-white px-3 py-1.5 text-[10px] font-bold text-[#231B16] disabled:opacity-50"
            >
              Decline
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
