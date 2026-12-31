'use client';

import { useCallback, useMemo, useState } from 'react';
import { Plus, Minus, Trash2, CheckCircle, CreditCard } from 'lucide-react';
import type { Dish } from '@/lib/repo';
import type { BillItem } from '@/lib/split';
import {
  formatInr,
  computeBillBreakdown,
  computeGst,
  splitTotal,
} from '@/lib/split';
import { TABLE_PEOPLE } from '@/lib/menu';
import { cn } from '@/components/ui/utils';

interface TableItem {
  id: string;
  dishId: string;
  name: string;
  priceMinor: number;
  qty: number;
  addedBy: string;
  splitWith: string[];
}

interface TableTabProps {
  table: {
    roomCode: string;
    members: string[];
    items: TableItem[];
    splitMode: 'equal' | 'per-item' | 'item';
  };
  dishes: Dish[];
  onToast: (message: string) => void;
}

export function TableTab({ table, dishes, onToast }: TableTabProps) {
  const [items, setItems] = useState<TableItem[]>(table.items);
  const [splitMode, setSplitMode] = useState(table.splitMode);
  const [checkedOff, setCheckedOff] = useState<Set<string>>(new Set());

  const subtotal = items.reduce((a, b) => a + b.priceMinor * b.qty, 0);
  const gst = computeGst(subtotal);
  const grandTotal = subtotal + gst;

  const billItems: BillItem[] = items.map((it) => ({
    id: it.id,
    subtotalMinor: it.priceMinor * it.qty,
    sharerIds: it.splitWith.length > 0 ? it.splitWith : [it.addedBy],
  }));
  const bill = computeBillBreakdown(billItems);

  const personTotal = (person: string) =>
    bill.perPerson.find((p) => p.personId === person)?.total ?? 0;

  const handleAdd = useCallback((dish: Dish) => {
    setItems((prev) => {
      const exists = prev.find((i) => i.dishId === dish.id && i.addedBy === 'You');
      if (exists) {
        return prev.map((i) =>
          i.id === exists.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [
        ...prev,
        {
          id: `item_${Date.now()}`,
          dishId: dish.id,
          name: dish.name,
          priceMinor: dish.priceMinor,
          qty: 1,
          addedBy: 'You',
          splitWith: [],
        },
      ];
    });
    onToast(`Added ${dish.name}`);
  }, [onToast]);

  const handleQty = useCallback(
    (itemId: string, delta: number) => {
      setItems((prev) =>
        prev
          .map((i) => {
            if (i.id !== itemId) return i;
            return { ...i, qty: Math.max(0, i.qty + delta) };
          })
          .filter((i) => i.qty > 0)
      );
    },
    []
  );

  const handleRemove = useCallback((itemId: string) => {
    setItems((prev) => prev.filter((i) => i.id !== itemId));
  }, []);

  const handleToggleSplit = useCallback(() => {
    const modes: ('equal' | 'per-item' | 'item')[] = ['equal', 'per-item', 'item'];
    const next = modes[(modes.indexOf(splitMode) + 1) % modes.length];
    setSplitMode(next);
  }, [splitMode]);

  const handleCheckOff = useCallback(() => {
    const ids = items.map((i) => i.dishId);
    setCheckedOff((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });
    onToast('Checked off your dishes');
  }, [items, onToast]);

  const totalQty = items.reduce((a, b) => a + b.qty, 0);

  return (
    <section className="px-4 py-6 space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold tracking-tight">Table</h2>
        <span
          id="navTableBadge"
          className={cn(
            'flex h-6 min-w-[20px] items-center justify-center rounded-full bg-[#C85A32] px-1.5 text-[10px] font-bold text-white',
            totalQty === 0 ? 'hidden' : ''
          )}
        >
          {totalQty}
        </span>
      </div>

      <div className="flex items-center gap-2 px-1 mb-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
          Room {table.roomCode}
        </span>
        <div className="flex-1 h-px bg-[#EBE4DA]" />
        <button
          id="btnToggleSplit"
          type="button"
          className="px-3 py-1.5 rounded-xl text-[11px] font-semibold border border-[#EBE4DA] bg-white text-[#231B16] hover:bg-[#FAF7F2] transition"
          onClick={handleToggleSplit}
        >
          Split: {splitMode}
        </button>
      </div>

      {/* Cart */}
      <div className="space-y-2">
        {items.length === 0 ? (
          <div className="text-center py-10 text-[#6E6259] text-sm">
            Cart is empty. Add dishes from the Menu.
          </div>
        ) : (
          <>
            {items.map((item) => {
              const dish = dishes.find((d) => d.id === item.dishId);
              const isSplit = item.splitWith.length > 0;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-[#EBE4DA]"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-bold text-[#231B16] truncate">
                        {item.name}
                      </span>
                      <span className="rounded-full px-2 py-0.5 text-[9px] font-bold text-[#B83227] bg-[#F9EBE4]">
                        {item.addedBy}
                      </span>
                      {isSplit ? (
                        <span className="rounded-full px-2 py-0.5 text-[9px] font-semibold bg-[#F5EFE6] text-[#785E45]">
                          Split {item.splitWith.length}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-[#6E6259] mt-1">
                      {formatInr(item.priceMinor)} × {item.qty}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Decrease ${item.name}`}
                      onClick={() => handleQty(item.id, -1)}
                      className="w-7 h-7 rounded-full border border-[#EBE4DA] bg-white text-[#231B16] text-xs font-bold active:scale-95"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold text-[#231B16]">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${item.name}`}
                      onClick={() => handleQty(item.id, 1)}
                      className="w-7 h-7 rounded-full border border-[#EBE4DA] bg-white text-[#231B16] text-xs font-bold active:scale-95"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => handleRemove(item.id)}
                      className="w-7 h-7 rounded-full border border-[#EBE4DA] bg-white text-[#B83227] text-xs font-bold active:scale-95"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* Bill breakdown */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA]">
          <span className="text-[11px] text-[#6E6259]">Subtotal</span>
          <span className="text-xs font-bold text-[#231B16]">{formatInr(subtotal)}</span>
        </div>
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EBE4DA]">
          <span className="text-[11px] text-[#6E6259]">GST (5%)</span>
          <span className="text-xs font-bold text-[#231B16]">{formatInr(gst)}</span>
        </div>
        <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white border-2 border-[#C85A32] shadow-sm">
          <span className="text-xs font-bold text-[#231B16]">Total</span>
          <span className="text-sm font-extrabold text-[#A64422]">{formatInr(grandTotal)}</span>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259] px-3">
            Per person
          </h3>
          <div className="grid grid-cols-2 gap-2 px-3">
            {TABLE_PEOPLE.map((person) => {
              const total = personTotal(person);
              return (
                <div
                  key={person}
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white border border-[#EBE4DA]"
                >
                  <span className="text-xs font-bold text-[#231B16]">{person}</span>
                  <span className="text-xs font-bold text-[#A64422]">{formatInr(total)}</span>
                </div>
              );
            })}
            <div className="col-span-2 flex items-center justify-between px-3 py-2 rounded-xl bg-[#F9EBE4] border border-[#F5EFE6]">
              <span className="text-xs font-bold text-[#B83227]">Reconciled total</span>
              <span className="text-xs font-bold text-[#B83227]">
                {formatInr(bill.grandTotalMinor)}
              </span>
            </div>
          </div>
        </div>

        <button
          id="btnCommitTableOrder"
          type="button"
          className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 flex items-center justify-center gap-1.5"
          onClick={handleCheckOff}
          disabled={items.length === 0}
        >
          <CheckCircle className="w-4 h-4" /> Mark my dishes tried
        </button>

        <div className="text-[10px] text-[#6E6259] text-center">
          Estimate only — no payment or order placement. Recalculate on price change.
        </div>
      </div>
    </section>
  );
}
