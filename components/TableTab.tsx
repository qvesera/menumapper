'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Minus, Trash2, Users, CheckCircle, Lock, Share2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { createClient } from '@/lib/supabase/client';
import { SupabaseRepo } from '@/lib/supabase-repo';
import { getDeviceId } from '@/lib/device';
import {
  tableApi,
  subscribeTable,
  tableErrorMessage,
  TableError,
  type TableState,
} from '@/lib/table';
import { computeBillBreakdown, formatInr } from '@/lib/split';
import { Sheet } from '@/components/sheet';
import { cn } from '@/components/ui/utils';
import type { Dish } from '@/lib/repo';

const STORAGE_PREFIX = 'dishlog_table_v1_';
const ONLINE_WINDOW_MS = 90_000;

export interface TableTabProps {
  venueSlug?: string;
  initialCode?: string;
  dishes?: Dish[];
  viewer: { id: string; email: string; displayName: string } | null;
  online: boolean;
  onToast: (message: string) => void;
}

function isRecent(iso: string): boolean {
  return Date.now() - new Date(iso).getTime() < ONLINE_WINDOW_MS;
}

export function TableTab({
  venueSlug,
  initialCode,
  dishes: dishesProp,
  viewer,
  online,
  onToast,
}: TableTabProps) {
  const db = useMemo(() => createClient(), []);
  const [deviceId, setDeviceId] = useState('');
  const [code, setCode] = useState<string | null>(initialCode ?? null);
  const [state, setState] = useState<TableState | null>(null);
  const [dishes, setDishes] = useState<Dish[]>(dishesProp ?? []);
  const [name, setName] = useState(viewer?.displayName || '');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [splitItemId, setSplitItemId] = useState<string | null>(null);
  const channelRef = useRef<{ notify(): void; unsubscribe(): void } | null>(null);

  useEffect(() => {
    setDeviceId(getDeviceId());
  }, []);

  // Restore the table this browser was last at (venue page only).
  useEffect(() => {
    if (initialCode || !venueSlug) return;
    const stored = window.localStorage.getItem(STORAGE_PREFIX + venueSlug);
    if (stored) setCode(stored);
  }, [initialCode, venueSlug]);

  const refresh = useCallback(async () => {
    if (!code || !deviceId) return;
    try {
      const next = await tableApi.get(db, code, deviceId);
      setState(next);
      if (venueSlug) window.localStorage.setItem(STORAGE_PREFIX + venueSlug, code);
    } catch (err) {
      if (err instanceof TableError && err.code === 'table_not_found') {
        setState(null);
        setCode(null);
        if (venueSlug) window.localStorage.removeItem(STORAGE_PREFIX + venueSlug);
        onToast(tableErrorMessage('table_not_found'));
      }
    }
  }, [code, deviceId, db, venueSlug, onToast]);

  useEffect(() => {
    if (!code || !deviceId) return;
    void refresh();
  }, [code, deviceId, refresh]);

  // Load the menu for the add-dish picker when the caller did not pass dishes.
  useEffect(() => {
    if (!state || dishes.length > 0) return;
    new SupabaseRepo(db)
      .getPublishedMenu(state.session.venue_id)
      .then((menu) => {
        if (menu) setDishes(menu.dishes);
      })
      .catch(() => {});
  }, [state, dishes.length, db]);

  // Realtime: ping on change, everyone re-reads through the RPC.
  useEffect(() => {
    const sessionId = state?.session.id;
    if (!sessionId) return;
    const channel = subscribeTable(db, sessionId, () => {
      void refresh();
    });
    channelRef.current = channel;
    return () => {
      channel.unsubscribe();
      channelRef.current = null;
    };
  }, [state?.session.id, db, refresh]);

  // Presence heartbeat while the tab is open.
  useEffect(() => {
    if (!code || !deviceId) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) void refresh();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [code, deviceId, refresh]);

  const run = useCallback(
    async (fn: () => Promise<TableState | number>) => {
      if (busy) return;
      if (!online) {
        onToast('Offline — table changes need a connection');
        return;
      }
      setBusy(true);
      try {
        const res = await fn();
        if (typeof res === 'number') {
          onToast(
            res > 0
              ? `Added ${res} dish${res === 1 ? '' : 'es'} to your log`
              : 'Those dishes are already in your log'
          );
          await refresh();
        } else {
          setState(res);
        }
        channelRef.current?.notify();
      } catch (err) {
        if (err instanceof TableError) {
          onToast(tableErrorMessage(err.code));
          if (err.code === 'conflict' || err.code === 'not_a_member') await refresh();
        } else {
          onToast(err instanceof Error ? err.message : 'Something went wrong');
        }
      } finally {
        setBusy(false);
      }
    },
    [busy, online, onToast, refresh]
  );

  const startOrJoin = useCallback(
    async (mode: 'create' | 'join') => {
      if (!deviceId) return;
      if (!online) {
        onToast('Offline — table changes need a connection');
        return;
      }
      if (mode === 'join' && joinCode.trim().length !== 6) {
        onToast('Enter the 6-character table code');
        return;
      }
      setBusy(true);
      try {
        const next =
          mode === 'create'
            ? await tableApi.create(db, venueSlug ?? '', name, deviceId)
            : await tableApi.join(db, joinCode.trim().toUpperCase(), name, deviceId);
        setState(next);
        setCode(next.session.join_code);
        if (venueSlug) {
          window.localStorage.setItem(STORAGE_PREFIX + venueSlug, next.session.join_code);
        }
      } catch (err) {
        if (err instanceof TableError) onToast(tableErrorMessage(err.code));
        else onToast(err instanceof Error ? err.message : 'Could not open the table');
      } finally {
        setBusy(false);
      }
    },
    [deviceId, online, joinCode, venueSlug, db, name, onToast]
  );

  const leave = useCallback(() => {
    setState(null);
    setCode(initialCode ?? null);
    if (venueSlug) window.localStorage.removeItem(STORAGE_PREFIX + venueSlug);
  }, [initialCode, venueSlug]);

  const myMemberId = state?.my_member_id ?? null;
  const isHost = Boolean(state && myMemberId && state.session.host_member_id === myMemberId);
  const isOpen = state?.session.status === 'open';

  const bill = useMemo(() => {
    if (!state) return null;
    const snap = state.session.bill_snapshot;
    const nameOf = (id: string | null) =>
      state.members.find((m) => m.id === id)?.display_name ?? 'Guest';
    if (snap) {
      return {
        sealed: true,
        subtotal: snap.subtotal_minor,
        tax: snap.tax_minor,
        service: snap.service_minor,
        total: snap.total_minor,
        taxRate: snap.tax_rate_percent,
        serviceRate: snap.service_rate_percent,
        perMember: snap.per_member.map((m) => ({
          id: m.member_id,
          name: m.display_name,
          items: m.items_minor,
          fees: m.fees_minor,
          total: m.total_minor,
        })),
      };
    }
    const breakdown = computeBillBreakdown(
      state.items.map((i) => ({
        id: i.id,
        subtotalMinor: i.price_minor * i.qty,
        sharerIds:
          i.split_with_member_ids.length > 0
            ? i.split_with_member_ids
            : i.added_by_member_id
              ? [i.added_by_member_id]
              : [],
      })),
      {
        taxRatePercent: state.session.tax_rate_percent,
        serviceChargeRatePercent: state.session.service_charge_rate_percent,
      }
    );
    return {
      sealed: false,
      subtotal: breakdown.subtotalMinor,
      tax: breakdown.taxMinor,
      service: breakdown.serviceMinor,
      total: breakdown.grandTotalMinor,
      taxRate: state.session.tax_rate_percent,
      serviceRate: state.session.service_charge_rate_percent,
      perMember: breakdown.perPerson.map((p) => ({
        id: p.personId,
        name: nameOf(p.personId),
        items: p.itemsMinor,
        fees: p.feesMinor,
        total: p.totalMinor,
      })),
    };
  }, [state]);

  const splitItem = splitItemId ? state?.items.find((i) => i.id === splitItemId) ?? null : null;
  const [shareOpen, setShareOpen] = useState(false);

  const shareUrl = code && typeof window !== 'undefined' ? `${window.location.origin}/table/${code}` : '';

  if (!state) {
    return (
      <section className="px-4 py-6 space-y-5">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Shared table</h2>
          <p className="text-[11px] text-[#6E6259] mt-1">
            Coordinate a cart with the people at your table. Estimate only — no orders or payments.
          </p>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="tableDisplayName"
            className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
          >
            Your name at the table
          </label>
          <input
            id="tableDisplayName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={viewer?.displayName || 'Guest'}
            maxLength={40}
            className="w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2.5 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
          />
        </div>

        {venueSlug && (
          <button
            type="button"
            disabled={busy || !deviceId}
            onClick={() => void startOrJoin('create')}
            className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <Users className="w-4 h-4" /> Start a table here
          </button>
        )}

        <div className="flex items-center gap-2">
          <div className="flex-1 h-px bg-[#EBE4DA]" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6E6259]">or join</span>
          <div className="flex-1 h-px bg-[#EBE4DA]" />
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void startOrJoin('join');
          }}
        >
          <input
            aria-label="Table code"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
            placeholder="CODE"
            autoCapitalize="characters"
            className="flex-1 rounded-xl border border-[#EBE4DA] bg-white px-3 py-2.5 text-sm font-bold tracking-[0.2em] text-[#231B16] uppercase focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
          />
          <button
            type="submit"
            disabled={busy || !deviceId || joinCode.trim().length !== 6}
            className="rounded-xl border border-[#EBE4DA] bg-white px-4 py-2.5 text-xs font-bold text-[#231B16] active:scale-95 disabled:opacity-50"
          >
            Join
          </button>
        </form>

        {initialCode && code && (
          <p className="text-[11px] text-[#6E6259]">
            Joining table <span className="font-bold text-[#231B16]">{code}</span>… enter your name and press Join.
          </p>
        )}
      </section>
    );
  }

  const members = state.members;
  const items = state.items;

  return (
    <section className="px-4 py-6 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">
            Room <span className="tracking-[0.2em]">{state.session.join_code}</span>
          </h2>
          <p className="text-[11px] text-[#6E6259]">
            {isOpen ? 'Open' : state.session.status === 'closed' ? 'Closed' : 'Expired'} ·
            {' '}{members.length} at table
            {state.session.venue_name ? ` · ${state.session.venue_name}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="flex h-8 items-center gap-1 rounded-full border border-[#EBE4DA] bg-white px-3 text-[11px] font-bold text-[#231B16]"
          >
            <Share2 className="w-3.5 h-3.5" /> Invite
          </button>
          <button
            type="button"
            onClick={leave}
            className="flex h-8 items-center rounded-full border border-[#EBE4DA] bg-white px-3 text-[11px] font-bold text-[#6E6259]"
          >
            Leave
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {members.map((m) => (
          <span
            key={m.id}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold',
              isRecent(m.last_seen_at) ? 'bg-[#F9EBE4] text-[#A64422]' : 'bg-[#F5EFE6] text-[#785E45]'
            )}
            title={isRecent(m.last_seen_at) ? 'Active now' : 'Away'}
          >
            <span
              className={cn(
                'w-1.5 h-1.5 rounded-full',
                isRecent(m.last_seen_at) ? 'bg-[#C85A32]' : 'bg-[#C9BDB0]'
              )}
            />
            {m.display_name}
            {m.id === myMemberId ? ' (you)' : ''}
            {m.id === state.session.host_member_id ? ' · host' : ''}
          </span>
        ))}
      </div>

      {/* Cart */}
      <div className="space-y-2">
        {items.length === 0 ? (
          <div className="text-center py-8 text-[#6E6259] text-sm">
            No dishes yet. Add what you want from this menu.
          </div>
        ) : (
          items.map((item) => {
            const adder = members.find((m) => m.id === item.added_by_member_id);
            const isMine = item.added_by_member_id === myMemberId;
            const splitCount = item.split_with_member_ids.length;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-[#EBE4DA]"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-bold text-[#231B16] truncate">{item.name}</span>
                    <span className="rounded-full px-2 py-0.5 text-[9px] font-bold text-[#B83227] bg-[#F9EBE4]">
                      {isMine ? 'You' : adder?.display_name ?? 'Guest'}
                    </span>
                    {splitCount > 0 && (
                      <span className="rounded-full px-2 py-0.5 text-[9px] font-semibold bg-[#F5EFE6] text-[#785E45]">
                        Split {splitCount}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#6E6259] mt-1">
                    {formatInr(item.price_minor)} × {item.qty} = {formatInr(item.price_minor * item.qty)}
                  </p>
                </div>
                {isOpen && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Decrease ${item.name}`}
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          tableApi.updateItem(db, item.id, deviceId, {
                            qty: item.qty - 1,
                            expectedVersion: item.version,
                          })
                        )
                      }
                      className="w-7 h-7 rounded-full border border-[#EBE4DA] bg-white text-[#231B16] flex items-center justify-center active:scale-95"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold text-[#231B16]">{item.qty}</span>
                    <button
                      type="button"
                      aria-label={`Increase ${item.name}`}
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          tableApi.updateItem(db, item.id, deviceId, {
                            qty: item.qty + 1,
                            expectedVersion: item.version,
                          })
                        )
                      }
                      className="w-7 h-7 rounded-full border border-[#EBE4DA] bg-white text-[#231B16] flex items-center justify-center active:scale-95"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Split ${item.name}`}
                      onClick={() => setSplitItemId(item.id)}
                      className="w-7 h-7 rounded-full border border-[#EBE4DA] bg-white text-[#231B16] flex items-center justify-center active:scale-95"
                    >
                      <Users className="w-3 h-3" />
                    </button>
                    {isMine && (
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        disabled={busy}
                        onClick={() => void run(() => tableApi.removeItem(db, item.id, deviceId))}
                        className="w-7 h-7 rounded-full border border-[#EBE4DA] bg-white text-[#B83227] flex items-center justify-center active:scale-95"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {isOpen && (
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="w-full rounded-xl border border-dashed border-[#C85A32] py-2.5 text-xs font-bold text-[#8C4A32] flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add a dish
        </button>
      )}

      {/* Bill */}
      {bill && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA]">
            <span className="text-[11px] text-[#6E6259]">Subtotal</span>
            <span className="text-xs font-bold text-[#231B16]">{formatInr(bill.subtotal)}</span>
          </div>
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA]">
            <span className="text-[11px] text-[#6E6259]">Tax ({bill.taxRate}%)</span>
            <span className="text-xs font-bold text-[#231B16]">{formatInr(bill.tax)}</span>
          </div>
          {bill.service > 0 && (
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA]">
              <span className="text-[11px] text-[#6E6259]">Service ({bill.serviceRate}%)</span>
              <span className="text-xs font-bold text-[#231B16]">{formatInr(bill.service)}</span>
            </div>
          )}
          <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white border-2 border-[#C85A32] shadow-sm">
            <span className="text-xs font-bold text-[#231B16]">Total</span>
            <span className="text-sm font-extrabold text-[#A64422]">{formatInr(bill.total)}</span>
          </div>

          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259] px-3 pt-1">
            Per person
          </h3>
          <div className="grid grid-cols-2 gap-2 px-3">
            {bill.perMember.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white border border-[#EBE4DA]"
              >
                <span className="text-xs font-bold text-[#231B16] truncate">
                  {p.name}
                  {p.id === myMemberId ? ' (you)' : ''}
                </span>
                <span className="text-xs font-bold text-[#A64422]">{formatInr(p.total)}</span>
              </div>
            ))}
            <div className="col-span-2 flex items-center justify-between px-3 py-2 rounded-xl bg-[#F9EBE4] border border-[#F5EFE6]">
              <span className="text-xs font-bold text-[#B83227]">
                {bill.sealed ? 'Sealed total' : 'Reconciled estimate'}
              </span>
              <span className="text-xs font-bold text-[#B83227]">{formatInr(bill.total)}</span>
            </div>
          </div>
          <p className="text-[10px] text-[#6E6259] text-center">
            {bill.sealed
              ? 'Bill snapshot saved when the host closed the table.'
              : 'Estimate only — no orders or payments. Prices are snapshotted when a dish is added.'}
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="space-y-2">
        <button
          type="button"
          disabled={busy || items.length === 0 || !online}
          onClick={() =>
            void run(() => tableApi.checkOff(db, state.session.join_code, deviceId))
          }
          className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          <CheckCircle className="w-4 h-4" /> Mark my dishes tried
        </button>
        {!viewer && (
          <p className="text-[10px] text-[#6E6259] text-center">
            <a href="/login" className="font-semibold text-[#8C4A32] underline">
              Sign in
            </a>{' '}
            to save these dishes to your own log.
          </p>
        )}
        {isHost && isOpen && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(() => tableApi.close(db, state.session.join_code, deviceId))
            }
            className="w-full rounded-xl border border-[#EBE4DA] bg-white py-2.5 text-[11px] font-bold text-[#231B16] flex items-center justify-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5" /> Close table &amp; seal bill
          </button>
        )}
      </div>

      {/* Add-dish picker */}
      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} label="Add a dish">
        <div className="pt-6 space-y-3">
          <h3 className="text-base font-extrabold tracking-tight text-[#231B16]">Add a dish</h3>
          <div className="max-h-[50vh] overflow-y-auto space-y-1.5">
            {dishes
              .filter((d) => d.available)
              .map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setPickerOpen(false);
                    void run(() =>
                      tableApi.addItem(db, state.session.join_code, deviceId, d.id)
                    );
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#EBE4DA] bg-white text-left hover:bg-[#FAF7F2]"
                >
                  <span className="text-xs font-bold text-[#231B16] truncate">{d.name}</span>
                  <span className="text-[11px] font-bold text-[#A64422]">
                    {formatInr(d.priceMinor)}
                  </span>
                </button>
              ))}
            {dishes.length === 0 && (
              <p className="text-[11px] text-[#6E6259]">Menu not loaded yet.</p>
            )}
          </div>
        </div>
      </Sheet>

      {/* Split editor */}
      <Sheet
        open={Boolean(splitItem)}
        onClose={() => setSplitItemId(null)}
        label={splitItem ? `Split ${splitItem.name}` : 'Split item'}
      >
        {splitItem && (
          <form
            className="pt-6 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const ids = members.map((m) => m.id).filter((id) => fd.get(`member_${id}`));
              const target = splitItem;
              setSplitItemId(null);
              void run(() =>
                tableApi.updateItem(db, target.id, deviceId, {
                  splitWith: ids,
                  expectedVersion: target.version,
                })
              );
            }}
          >
            <h3 className="text-base font-extrabold tracking-tight text-[#231B16]">
              Split “{splitItem.name}”
            </h3>
            <p className="text-[11px] text-[#6E6259]">
              Pick who shares this dish. Nobody selected = paid by the person who added it.
            </p>
            <div className="space-y-1.5">
              {members.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[#EBE4DA] bg-white text-xs font-semibold text-[#231B16]"
                >
                  <input
                    type="checkbox"
                    name={`member_${m.id}`}
                    defaultChecked={splitItem.split_with_member_ids.includes(m.id)}
                    className="accent-[#C85A32]"
                  />
                  {m.display_name}
                  {m.id === myMemberId ? ' (you)' : ''}
                </label>
              ))}
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95"
            >
              Save split
            </button>
          </form>
        )}
      </Sheet>

      {/* Invite / QR */}
      <Sheet open={shareOpen} onClose={() => setShareOpen(false)} label="Invite to table">
        <div className="pt-6 space-y-4 text-center">
          <h3 className="text-base font-extrabold tracking-tight text-[#231B16]">Invite to table</h3>
          {shareUrl && <QRCodeSVG value={shareUrl} size={168} className="mx-auto" />}
          <p className="text-sm font-extrabold tracking-[0.3em] text-[#231B16]">
            {state.session.join_code}
          </p>
          {shareUrl && (
            <code className="block break-all rounded-xl bg-[#FAF7F2] px-3 py-2 text-[10px] text-[#6E6259]">
              {shareUrl}
            </code>
          )}
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(shareUrl);
                onToast('Invite link copied');
              } catch {
                onToast('Could not copy — select the link above');
              }
            }}
            className="w-full rounded-xl border border-[#EBE4DA] bg-white py-2.5 text-[11px] font-bold text-[#231B16]"
          >
            Copy link
          </button>
          <p className="text-[10px] text-[#6E6259]">
            Scan the QR or open the link to join without an account. The room code is the only secret.
          </p>
        </div>
      </Sheet>
    </section>
  );
}


