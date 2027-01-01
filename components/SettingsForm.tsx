'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { socialApi, socialErrorMessage } from '@/lib/social';
import type { LogVisibility } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/surface';
import { SegmentedControl } from '@/components/ui/segmented-control';

interface SettingsFormProps {
  userId: string;
  handle: string;
  displayName: string;
  bio: string;
  city: string;
  isPublic: boolean;
  requireFollowApproval: boolean;
  defaultLogVisibility: LogVisibility;
  blocks: { handle: string; display_name: string }[];
}

const VISIBILITIES: { id: LogVisibility; label: string }[] = [
  { id: 'private', label: 'Private' },
  { id: 'followers', label: 'Followers' },
  { id: 'public', label: 'Public' },
];

const VISIBILITY_HINT: Record<LogVisibility, string> = {
  private: 'Only you can see new logs.',
  followers: 'Your accepted followers can see new logs.',
  public: 'Anyone signed in can see new logs with your @handle.',
};

export function SettingsForm({
  userId,
  handle,
  displayName,
  bio,
  city,
  isPublic,
  requireFollowApproval,
  defaultLogVisibility,
  blocks,
}: SettingsFormProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [form, setForm] = useState({
    handle,
    displayName,
    bio,
    city,
    isPublic,
    requireFollowApproval,
    defaultLogVisibility,
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(blocks);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const { error } = await db
        .from('profiles')
        .update({
          handle: form.handle.trim().toLowerCase(),
          display_name: form.displayName.trim() || 'Diner',
          bio: form.bio.trim().slice(0, 160),
          city: form.city.trim().slice(0, 80),
          is_public: form.isPublic,
          require_follow_approval: form.requireFollowApproval,
          default_log_visibility: form.defaultLogVisibility,
        })
        .eq('id', userId);
      if (error) throw new Error(error.message);
      setMsg('Saved');
      router.refresh();
    } catch (err) {
      setMsg(socialErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const unblock = async (targetHandle: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await socialApi.unblock(db, targetHandle);
      setBlocked((prev) => prev.filter((b) => b.handle !== targetHandle));
      router.refresh();
    } catch (err) {
      setMsg(socialErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const field =
    'mt-2 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none';
  const label = 'block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted';

  return (
    <div className="space-y-4">
      <form onSubmit={save} className="space-y-4">
        <Card className="space-y-3">
          <h2 className="text-sm font-bold text-ink">Profile</h2>
          <div>
            <label htmlFor="setHandle" className={label}>
              Handle
            </label>
            <div className="mt-2 flex items-center gap-1">
              <span className="text-sm text-ink-muted">@</span>
              <input
                id="setHandle"
                value={form.handle}
                onChange={(e) => setForm({ ...form, handle: e.target.value })}
                maxLength={20}
                pattern="[a-z0-9_]{3,20}"
                required
                className={field}
              />
            </div>
          </div>
          <div>
            <label htmlFor="setName" className={label}>
              Display name
            </label>
            <input
              id="setName"
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              maxLength={80}
              className={field}
            />
          </div>
          <div>
            <label htmlFor="setBio" className={label}>
              Bio
            </label>
            <textarea
              id="setBio"
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              rows={2}
              maxLength={160}
              className={field}
            />
          </div>
          <div>
            <label htmlFor="setCity" className={label}>
              City
            </label>
            <input
              id="setCity"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              maxLength={80}
              className={field}
            />
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-bold text-ink">Privacy</h2>
          <label className="flex items-start gap-3 rounded-xl border border-line bg-white px-3 py-2.5">
            <input
              type="checkbox"
              checked={form.isPublic}
              onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#C85A32]"
            />
            <span>
              <span className="block text-xs font-semibold text-ink">Public profile</span>
              <span className="block text-[10px] text-ink-muted">
                Anyone signed in can see my page and public reviews.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-xl border border-line bg-white px-3 py-2.5">
            <input
              type="checkbox"
              checked={form.requireFollowApproval}
              onChange={(e) => setForm({ ...form, requireFollowApproval: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#C85A32]"
            />
            <span>
              <span className="block text-xs font-semibold text-ink">Require approval</span>
              <span className="block text-[10px] text-ink-muted">New followers wait for my approval.</span>
            </span>
          </label>
          <div>
            <span className={label}>Default visibility for new logs</span>
            <SegmentedControl
              className="mt-2"
              value={form.defaultLogVisibility}
              segments={VISIBILITIES}
              onChange={(id) => setForm({ ...form, defaultLogVisibility: id })}
              label="Default log visibility"
            />
            <p className="mt-2 text-[10px] text-ink-muted">
              {VISIBILITY_HINT[form.defaultLogVisibility]}
            </p>
          </div>
        </Card>

        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Saving…' : 'Save profile'}
        </Button>
        {msg && (
          <p role="status" className="text-center text-[11px] font-semibold text-ink-muted">
            {msg}
          </p>
        )}
      </form>

      <Card className="space-y-2">
        <h2 className="text-sm font-bold text-ink">Blocked accounts ({blocked.length})</h2>
        {blocked.length === 0 ? (
          <p className="text-[11px] text-ink-muted">Nobody blocked.</p>
        ) : (
          blocked.map((b) => (
            <div
              key={b.handle}
              className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2.5"
            >
              <span className="truncate text-xs font-bold text-ink">
                {b.display_name} <span className="font-semibold text-ink-muted">@{b.handle}</span>
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void unblock(b.handle)}
              >
                Unblock
              </Button>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
