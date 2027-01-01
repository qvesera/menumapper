'use client';

import { useState } from 'react';
import { CheckCircle, Copy, Lock, Minus, Plus, Share2, Trash2, Users } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { isRecent, useTableSession } from '@/components/table/TableSessionProvider';
import { Sheet } from '@/components/sheet';
import { formatInr, previewEqualSplit, previewPerItemSplit } from '@/lib/split';
import { shareOrCopy, sharePayload, type SharePayload } from '@/lib/share';
import { Avatar } from '@/components/ui/avatar';
import { avatarTone } from '@/lib/avatar';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/surface';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { cn } from '@/components/ui/utils';
import type { TableItem } from '@/lib/table';

type SplitMode = 'equal' | 'per_item' | 'per_item_split';

const MODE_HINT: Record<SplitMode, string> = {
  equal: 'Entire bill (items + fees) split equally.',
  per_item: 'Each person pays for what they ordered, fees split equally.',
  per_item_split: 'Pay your own items, your share of split dishes, fees split equally.',
};

/** POC shared table: room card with QR, shared cart with inline splits, bill card. */
export function TableTab() {
  const table = useTableSession();
  const { state, dishes, busy, myMemberId, isOpen, isHost, canCreate, bill, onToast } = table;
  const [name, setName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [dishSearch, setDishSearch] = useState('');
  const [mode, setMode] = useState<SplitMode>('per_item_split');

  const shareUrl =
    table.code && typeof window !== 'undefined'
      ? `${window.location.origin}/table/${table.code}`
      : '';

  if (!state) {
    return (
      <section className="space-y-4 px-4 py-5">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-ink">Shared table</h2>
          <p className="mt-1 text-[11px] text-ink-muted">
            Coordinate a cart with the people at your table. Estimate only, no orders or payments.
          </p>
        </div>

        <Card className="space-y-3">
          <div>
            <label
              htmlFor="tableDisplayName"
              className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted"
            >
              Your name at the table
            </label>
            <input
              id="tableDisplayName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aarav"
              maxLength={40}
              className="mt-2 w-full rounded-xl border border-line bg-card px-3 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>
          {canCreate && (
            <Button className="w-full" disabled={busy || !table.deviceId} onClick={() => void table.create(name || 'Guest')}>
              <Users className="h-4 w-4" aria-hidden="true" /> Start a table here
            </Button>
          )}
        </Card>

        <div className="flex items-center gap-2">
          <div className="h-px flex-1 bg-line" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">or join</span>
          <div className="h-px flex-1 bg-line" />
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void table.join(joinCode, name || 'Guest');
          }}
        >
          <input
            aria-label="Table code"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
            placeholder="CODE"
            autoCapitalize="characters"
            className="flex-1 rounded-xl border border-line bg-card px-3 py-2.5 text-sm font-bold uppercase tracking-[0.2em] text-ink focus:border-accent focus:outline-none"
          />
          <Button type="submit" variant="secondary" disabled={busy || !table.deviceId || joinCode.trim().length !== 6}>
            Join
          </Button>
        </form>
      </section>
    );
  }

  const { session, members, items } = state;
  const totalQty = items.reduce((sum, item) => sum + item.qty, 0);
  const memberIds = members.map((member) => member.id);
  const nameOf = (id: string | null) => members.find((member) => member.id === id)?.display_name ?? 'Guest';
  const dishOf = (item: TableItem) =>
    dishes.find((dish) => dish.id === item.dish_id) ?? dishes.find((dish) => dish.name === item.name);
  const sharersOf = (item: TableItem) =>
    item.split_with_member_ids.length > 0
      ? item.split_with_member_ids
      : item.added_by_member_id
        ? [item.added_by_member_id]
        : [];

  const feesTotal = bill ? bill.tax + bill.service : 0;
  const rows = !bill
    ? []
    : bill.sealed
      ? bill.perMember.map((person) => ({
          id: person.id,
          name: person.name,
          total: person.total,
          formula: `Items ${formatInr(person.items)} + fees ${formatInr(person.fees)}`,
        }))
      : mode === 'equal'
        ? previewEqualSplit(memberIds, bill.subtotal, feesTotal).map((row) => ({
            id: row.personId,
            name: nameOf(row.personId),
            total: row.totalMinor,
            formula: `Bill ÷ ${memberIds.length} (${formatInr(row.itemsMinor)} + ${formatInr(row.feesMinor)} fees)`,
          }))
        : mode === 'per_item'
          ? previewPerItemSplit(
              memberIds,
              items.map((item) => ({
                id: item.id,
                subtotalMinor: item.price_minor * item.qty,
                payerId: item.added_by_member_id ?? memberIds[0] ?? '',
              })),
              feesTotal
            ).map((row) => ({
              id: row.personId,
              name: nameOf(row.personId),
              total: row.totalMinor,
              formula: `Own ${formatInr(row.itemsMinor)} + fees ${formatInr(row.feesMinor)}`,
            }))
          : bill.perMember.map((person) => ({
              id: person.id,
              name: person.name,
              total: person.total,
              formula: `Items ${formatInr(person.items)} + fees ${formatInr(person.fees)}`,
            }));

  const pickerDishes = dishes.filter(
    (dish) =>
      dish.available &&
      dish.name.toLowerCase().includes(dishSearch.trim().toLowerCase())
  );

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl || session.join_code);
      onToast('Invite link copied');
    } catch {
      onToast('Could not copy: select the link above');
    }
  };

  /** Native sheet where it exists, copy where it does not (lib/share.ts decides). */
  const shareInvite = async () => {
    const nav = navigator as Navigator & { share?: (data: SharePayload) => Promise<void> };
    const outcome = await shareOrCopy(
      sharePayload({ kind: 'table', code: session.join_code }, window.location.origin),
      {
        share: typeof nav.share === 'function' ? (data) => nav.share!(data) : undefined,
        clipboard: nav.clipboard,
      }
    );
    if (outcome === 'copied') onToast('Invite link copied');
    else if (outcome === 'unavailable') onToast('Could not share: copy the link above');
  };

  return (
    <section className="space-y-3.5 px-4 py-4">
      <Card className="border-0 bg-hero p-4 text-hero-ink shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div
              className={cn(
                'mb-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                isOpen ? 'bg-emerald-500/20 text-emerald-300' : 'bg-card/10 text-white/80'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isOpen ? 'animate-pulse bg-emerald-400' : 'bg-card/50'
                )}
              />
              {isOpen ? 'Live table sync active' : session.status === 'closed' ? 'Table closed' : 'Table expired'}
            </div>
            <h2 className="text-base font-bold">
              Room code: <span className="tracking-widest text-[#F5A888]">{session.join_code}</span>
            </h2>
            <p className="mt-0.5 text-[11px] text-white/70">
              Nearby diners scan the QR to add dishes to one shared table cart.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void copyInvite()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-card/10 px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 hover:bg-card/20"
              >
                <Copy className="h-3 w-3" aria-hidden="true" /> Copy join link
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-card/10 px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 hover:bg-card/20"
              >
                <Share2 className="h-3 w-3" aria-hidden="true" /> Invite
              </button>
              <button
                type="button"
                onClick={() => table.leave()}
                className="rounded-lg px-2 py-1 text-[11px] font-medium text-white/70 transition-colors duration-150 hover:text-white"
              >
                Leave
              </button>
            </div>
          </div>
          <div className="shrink-0 rounded-xl bg-card p-2">
            <QRCodeSVG value={shareUrl || `dishlog:${session.join_code}`} size={68} aria-label="Table QR code" />
          </div>
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex -space-x-2">
              {members.slice(0, 3).map((member) => (
                <Avatar
                  key={member.id}
                  name={member.display_name}
                  seed={member.id}
                  size="sm"
                  className="ring-2 ring-ink"
                />
              ))}
            </div>
            <span className="truncate text-[11px] text-white/80">
              {members.map((member) => (member.id === myMemberId ? 'You' : member.display_name)).join(', ')}
            </span>
          </div>
          <span className="shrink-0 text-[10px] text-white/60">
            {members.filter((member) => isRecent(member.last_seen_at)).length} live
          </span>
        </div>
      </Card>

      <Card>
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-sm font-bold text-ink">Shared table order</h3>
          <span className="text-[11px] font-semibold tabular-nums text-ink-muted">
            {totalQty} item{totalQty === 1 ? '' : 's'}
          </span>
        </div>
        {items.length === 0 ? (
          <p className="py-4 text-center text-xs text-ink-muted">
            Your shared table order is empty. Add dishes from this menu below or from the Menu tab.
          </p>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => {
              const dish = dishOf(item);
              const isMine = item.added_by_member_id === myMemberId;
              const activePeople = sharersOf(item);
              const allMembers = activePeople.length === members.length;
              return (
                <div key={item.id} className="rounded-xl border border-line bg-cream px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {dish && (
                          <span
                            className={dish.dietary === 'veg' ? 'veg-mark' : 'nonveg-mark'}
                            aria-label={dish.dietary === 'veg' ? 'Vegetarian' : 'Non-vegetarian'}
                          />
                        )}
                        <p className="truncate text-xs font-bold text-ink">{item.name}</p>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[9px] font-bold text-white',
                            avatarTone(item.added_by_member_id ?? item.name)
                          )}
                        >
                          {isMine ? 'You' : nameOf(item.added_by_member_id)}
                        </span>
                        <span className="text-[11px] font-semibold tabular-nums text-ink-muted">
                          {formatInr(item.price_minor * item.qty)}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 rounded-lg border border-line bg-card px-1 py-0.5">
                      <IconButton
                        label={`Decrease ${item.name}`}
                        tone="plain"
                        disabled={busy || !isOpen}
                        onClick={() => void table.updateQty(item, item.qty - 1)}
                        className="h-8 w-8"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </IconButton>
                      <span className="w-4 text-center text-xs font-bold tabular-nums">{item.qty}</span>
                      <IconButton
                        label={`Increase ${item.name}`}
                        tone="plain"
                        disabled={busy || !isOpen}
                        onClick={() => void table.updateQty(item, item.qty + 1)}
                        className="h-8 w-8 text-accent"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </IconButton>
                    </div>
                  </div>

                  {isOpen && members.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="mr-0.5 text-[10px] font-medium text-ink-muted">Split:</span>
                        {members.map((member) => {
                          const selected = activePeople.includes(member.id);
                          return (
                            <button
                              key={member.id}
                              type="button"
                              aria-pressed={selected}
                              disabled={busy}
                              onClick={() => {
                                const next = selected
                                  ? activePeople.filter((id) => id !== member.id)
                                  : [...activePeople, member.id];
                                if (next.length === 0) {
                                  onToast('At least 1 person must cover this item.');
                                  return;
                                }
                                void table.updateSplit(item, next);
                              }}
                              className={cn(
                                'tap-target rounded-full border px-2 py-0.5 text-[10px] font-bold transition-colors duration-150',
                                selected
                                  ? 'border-selected bg-selected text-selected-ink'
                                  : 'border-line bg-card text-ink-muted hover:border-accent'
                              )}
                            >
                              {member.id === myMemberId ? 'You' : member.display_name}
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void table.updateSplit(item, allMembers ? [] : memberIds)}
                        className="text-[10px] font-semibold text-accent hover:underline"
                      >
                        {allMembers ? `Only ${isMine ? 'You' : nameOf(item.added_by_member_id)}` : `All ${members.length}`}
                      </button>
                    </div>
                  )}

                  {isOpen && isMine && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void table.removeItem(item.id)}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-danger hover:underline disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" /> Remove
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {isOpen && (
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-accent py-2.5 text-xs font-bold text-accent-dark"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add a dish
          </button>
        )}
      </Card>

      {bill && (
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Subtotal</span>
            <span className="font-semibold tabular-nums text-ink">{formatInr(bill.subtotal)}</span>
          </div>
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Tax ({bill.taxRate}%)</span>
            <span className="font-semibold tabular-nums text-ink">{formatInr(bill.tax)}</span>
          </div>
          {bill.service > 0 && (
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Service ({bill.serviceRate}%)</span>
              <span className="font-semibold tabular-nums text-ink">{formatInr(bill.service)}</span>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-line pt-2 text-sm font-bold text-ink">
            <span>Total</span>
            <span className="tabular-nums">{formatInr(bill.total)}</span>
          </div>

          {!bill.sealed && (
            <div className="pt-1">
              <p className="mb-1.5 text-[11px] font-semibold text-ink-muted">How to split the bill?</p>
              <SegmentedControl
                value={mode}
                segments={[
                  { id: 'equal', label: 'Equal' },
                  { id: 'per_item', label: 'Per Item' },
                  { id: 'per_item_split', label: 'Item Split' },
                ]}
                onChange={setMode}
                label="Split mode"
              />
              <p className="mt-1.5 text-[10px] leading-snug text-ink-muted">{MODE_HINT[mode]}</p>
            </div>
          )}

          <div className="space-y-1.5">
            {rows.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-cream px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar name={row.name} seed={row.id} size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold leading-tight text-ink">
                      {row.name}
                      {row.id === myMemberId ? ' (you)' : ''}
                    </p>
                    <p className="truncate text-[10px] text-ink-muted">{row.formula}</p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-extrabold tabular-nums text-accent">
                  {formatInr(row.total)}
                </span>
              </div>
            ))}
          </div>

          <p className="text-center text-[10px] text-ink-muted">
            {bill.sealed
              ? 'Bill snapshot saved when the host closed the table.'
              : mode === 'per_item_split'
                ? 'Estimate only: no orders or payments. Prices are snapshotted when a dish is added.'
                : 'Display estimate: the sealed snapshot uses per-item sharer splits.'}
          </p>
        </Card>
      )}

      <div className="space-y-2">
        <Button
          className="w-full"
          disabled={busy || items.length === 0 || !isOpen}
          onClick={() => void table.checkOff()}
        >
          <CheckCircle className="h-4 w-4" aria-hidden="true" /> Check off all ordered dishes in my log
        </Button>
        {isHost && isOpen && (
          <Button
            variant="secondary"
            className="w-full"
            disabled={busy}
            onClick={() => void table.closeTable()}
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Close table &amp; seal bill
          </Button>
        )}
      </div>

      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} label="Add a dish">
        <div className="space-y-3 pt-6">
          <h3 className="text-base font-extrabold tracking-tight text-ink">Add a dish</h3>
          <input
            type="search"
            value={dishSearch}
            onChange={(e) => setDishSearch(e.target.value)}
            placeholder="Search the menu…"
            aria-label="Search the menu"
            className="w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
          <div className="max-h-[50vh] space-y-1.5 overflow-y-auto">
            {pickerDishes.map((dish) => (
              <button
                key={dish.id}
                type="button"
                onClick={() => {
                  setPickerOpen(false);
                  void table.addDish(dish.id);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-card px-3 py-2.5 text-left transition-colors duration-150 hover:bg-cream"
              >
                <span className="truncate text-xs font-bold text-ink">{dish.name}</span>
                <span className="shrink-0 text-[11px] font-bold tabular-nums text-accent-dark">
                  {formatInr(dish.priceMinor)}
                </span>
              </button>
            ))}
            {pickerDishes.length === 0 && (
              <p className="text-[11px] text-ink-muted">
                {dishes.length === 0 ? 'Menu not loaded yet.' : 'No dishes match that search.'}
              </p>
            )}
          </div>
        </div>
      </Sheet>

      <Sheet open={shareOpen} onClose={() => setShareOpen(false)} label="Invite to table">
        <div className="space-y-4 pt-6 text-center">
          <h3 className="text-base font-extrabold tracking-tight text-ink">Invite to table</h3>
          {shareUrl && (
            <div className="mx-auto w-fit rounded-2xl bg-card p-3 ring-1 ring-line">
              <QRCodeSVG value={shareUrl} size={168} />
            </div>
          )}
          <p className="text-sm font-extrabold tracking-[0.3em] text-ink">{session.join_code}</p>
          {shareUrl && (
            <code className="block break-all rounded-xl bg-cream px-3 py-2 text-[10px] text-ink-muted">
              {shareUrl}
            </code>
          )}
          <Button className="w-full" onClick={() => void shareInvite()}>
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" /> Share invite
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => void copyInvite()}>
            Copy link
          </Button>
          <p className="text-[10px] text-ink-muted">
            Scan the QR or open the link to join without an account. The room code is the only secret.
          </p>
        </div>
      </Sheet>
    </section>
  );
}
