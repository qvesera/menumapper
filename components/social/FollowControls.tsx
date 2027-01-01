'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { socialApi, socialErrorMessage } from '@/lib/social';
import { Button, buttonClass } from '@/components/ui/button';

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
      <Link href="/settings" className={buttonClass('secondary', 'sm')}>
        Edit profile
      </Link>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {blocked ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void run(() => socialApi.unblock(db, handle), 'Unblocked')}
          >
            Unblock
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant={follow === 'accepted' ? 'secondary' : 'primary'}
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
            >
              {follow === 'accepted' ? 'Following' : follow === 'pending' ? 'Requested' : 'Follow'}
            </Button>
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
              className="text-[10px] font-semibold text-ink-muted transition-colors duration-150 hover:text-danger disabled:opacity-50"
            >
              Block
            </button>
          </>
        )}
      </div>
      {msg && (
        <p role="status" className="text-[10px] text-ink-muted">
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
      window.alert(socialErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
        Follow requests ({requests.length})
      </h3>
      {requests.map((request) => (
        <div
          key={request.id}
          className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-card px-3 py-2.5 shadow-card"
        >
          <Link href={`/u/${request.handle}`} className="truncate text-xs font-bold text-ink hover:underline">
            {request.display_name}{' '}
            <span className="font-semibold text-ink-muted">@{request.handle}</span>
          </Link>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              disabled={busyId === request.id}
              onClick={() => void respond(request.id, true)}
            >
              Accept
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busyId === request.id}
              onClick={() => void respond(request.id, false)}
            >
              Decline
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
