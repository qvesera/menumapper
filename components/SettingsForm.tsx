'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { socialApi, socialErrorMessage } from '@/lib/social';
import type { LogVisibility } from '@/lib/types';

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

const VISIBILITIES: LogVisibility[] = ['private', 'followers', 'public'];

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
    'mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]';
  const label = 'block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]';

  return (
    <div className="space-y-6">
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor="setHandle" className={label}>
            Handle
          </label>
          <div className="mt-2 flex items-center gap-1">
            <span className="text-sm text-[#6E6259]">@</span>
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

        <label className="flex items-center gap-2 text-xs font-semibold text-[#231B16]">
          <input
            type="checkbox"
            checked={form.isPublic}
            onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
            className="accent-[#C85A32]"
          />
          Public profile — anyone signed in can see my page and public reviews
        </label>

        <label className="flex items-center gap-2 text-xs font-semibold text-[#231B16]">
          <input
            type="checkbox"
            checked={form.requireFollowApproval}
            onChange={(e) => setForm({ ...form, requireFollowApproval: e.target.checked })}
            className="accent-[#C85A32]"
          />
          Require approval for new followers
        </label>

        <div>
          <label htmlFor="setVisibility" className={label}>
            Default visibility for new logs
          </label>
          <select
            id="setVisibility"
            value={form.defaultLogVisibility}
            onChange={(e) =>
              setForm({ ...form, defaultLogVisibility: e.target.value as LogVisibility })
            }
            className={field}
          >
            {VISIBILITIES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-60"
        >
          {busy ? 'Saving…' : 'Save profile'}
        </button>
        {msg && (
          <p role="status" className="text-[11px] text-center font-semibold text-[#6E6259]">
            {msg}
          </p>
        )}
      </form>

      <section className="space-y-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
          Blocked accounts ({blocked.length})
        </h2>
        {blocked.length === 0 ? (
          <p className="text-[11px] text-[#6E6259]">Nobody blocked.</p>
        ) : (
          blocked.map((b) => (
            <div
              key={b.handle}
              className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#EBE4DA] px-3 py-2.5"
            >
              <span className="text-xs font-bold text-[#231B16]">
                {b.display_name} <span className="font-semibold text-[#6E6259]">@{b.handle}</span>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void unblock(b.handle)}
                className="rounded-lg border border-[#EBE4DA] bg-white px-3 py-1.5 text-[10px] font-bold text-[#231B16] disabled:opacity-50"
              >
                Unblock
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
