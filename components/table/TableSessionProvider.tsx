'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createClient } from '@/lib/supabase/client';
import { SupabaseRepo } from '@/lib/supabase-repo';
import { getDeviceId } from '@/lib/device';
import {
  tableApi,
  subscribeTable,
  tableErrorMessage,
  TableError,
  type TableItem,
  type TableState,
} from '@/lib/table';
import { computeBillBreakdown } from '@/lib/split';
import type { Dish } from '@/lib/repo';

const STORAGE_PREFIX = 'dishlog_table_v1_';
const ONLINE_WINDOW_MS = 90_000;

/** Presence window used by the member stack (last_seen_at inside it counts as live). */
export function isRecent(iso: string): boolean {
  return Date.now() - new Date(iso).getTime() < ONLINE_WINDOW_MS;
}

export interface BillView {
  sealed: boolean;
  subtotal: number;
  tax: number;
  service: number;
  total: number;
  taxRate: number;
  serviceRate: number;
  perMember: { id: string; name: string; items: number; fees: number; total: number }[];
}

export interface TableSessionValue {
  deviceId: string;
  code: string | null;
  state: TableState | null;
  dishes: Dish[];
  busy: boolean;
  myMemberId: string | null;
  isHost: boolean;
  isOpen: boolean;
  bill: BillView | null;
  canCreate: boolean;
  onToast: (message: string) => void;
  create: (displayName: string) => Promise<void>;
  join: (inputCode: string, displayName: string) => Promise<void>;
  addDish: (dishId: string) => Promise<boolean>;
  updateQty: (item: TableItem, qty: number) => Promise<void>;
  updateSplit: (item: TableItem, memberIds: string[]) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  checkOff: () => Promise<void>;
  closeTable: () => Promise<void>;
  leave: () => void;
}

const TableContext = createContext<TableSessionValue | null>(null);

export function useTableSession(): TableSessionValue {
  const value = useContext(TableContext);
  if (!value) throw new Error('useTableSession must be used inside TableSessionProvider');
  return value;
}

interface ProviderProps {
  venueSlug?: string;
  initialCode?: string;
  dishes?: Dish[];
  viewer: { id: string; email: string; displayName: string } | null;
  online: boolean;
  onToast: (message: string) => void;
  children: React.ReactNode;
}

/** One live table session per screen: shared by the table view, the menu card
 *  "+ Table" action and the bottom-nav badge. */
export function TableSessionProvider({
  venueSlug,
  initialCode,
  dishes: dishesProp,
  viewer,
  online,
  onToast,
  children,
}: ProviderProps) {
  const db = useMemo(() => createClient(), []);
  const [deviceId, setDeviceId] = useState('');
  const [code, setCode] = useState<string | null>(initialCode ?? null);
  const [state, setState] = useState<TableState | null>(null);
  const [dishes, setDishes] = useState<Dish[]>(dishesProp ?? []);
  const [busy, setBusy] = useState(false);
  const channelRef = useRef<{ notify(): void; unsubscribe(): void } | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (dishesProp && dishesProp.length > 0) setDishes(dishesProp);
  }, [dishesProp]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDeviceId(getDeviceId());
  }, []);

  useEffect(() => {
    if (initialCode || !venueSlug) return;
    const stored = window.localStorage.getItem(STORAGE_PREFIX + venueSlug);
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [code, deviceId, refresh]);

  useEffect(() => {
    if (!state || dishes.length > 0) return;
    new SupabaseRepo(db)
      .getPublishedMenu(state.session.venue_id)
      .then((menu) => {
        if (menu) setDishes(menu.dishes);
      })
      .catch(() => {});
  }, [state, dishes.length, db]);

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

  useEffect(() => {
    if (!code || !deviceId) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) void refresh();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [code, deviceId, refresh]);

  const run = useCallback(
    async (fn: () => Promise<unknown>): Promise<TableState | number | undefined> => {
      if (busy) return undefined;
      if (!online) {
        onToast('Offline: table changes need a connection');
        return undefined;
      }
      setBusy(true);
      try {
        const result = (await fn()) as TableState | number;
        channelRef.current?.notify();
        return result;
      } catch (err) {
        if (err instanceof TableError) {
          onToast(tableErrorMessage(err.code));
          if (err.code === 'conflict' || err.code === 'not_a_member') await refresh();
        } else {
          onToast(err instanceof Error ? err.message : 'Something went wrong');
        }
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [busy, online, onToast, refresh]
  );

  const openSession = useCallback(
    async (mode: 'create' | 'join', displayName: string, inputCode?: string) => {
      if (!online) {
        onToast('Offline: table changes need a connection');
        return;
      }
      if (mode === 'join' && (inputCode ?? '').trim().length !== 6) {
        onToast('Enter the 6-character table code');
        return;
      }
      setBusy(true);
      try {
        const next =
          mode === 'create'
            ? await tableApi.create(db, venueSlug ?? '', displayName, deviceId)
            : await tableApi.join(db, (inputCode ?? '').trim().toUpperCase(), displayName, deviceId);
        setState(next);
        setCode(next.session.join_code);
        if (venueSlug) window.localStorage.setItem(STORAGE_PREFIX + venueSlug, next.session.join_code);
      } catch (err) {
        if (err instanceof TableError) onToast(tableErrorMessage(err.code));
        else onToast(err instanceof Error ? err.message : 'Could not open the table');
      } finally {
        setBusy(false);
      }
    },
    [db, deviceId, online, onToast, venueSlug]
  );

  const create = useCallback(
    (displayName: string) => openSession('create', displayName),
    [openSession]
  );
  const join = useCallback(
    (inputCode: string, displayName: string) => openSession('join', displayName, inputCode),
    [openSession]
  );

  const joinCode = state?.session.join_code ?? code;

  const addDish = useCallback(
    async (dishId: string): Promise<boolean> => {
      if (!joinCode) {
        onToast('Start or join a table first');
        return false;
      }
      const res = await run(() => tableApi.addItem(db, joinCode, deviceId, dishId));
      if (res && typeof res !== 'number') {
        setState(res);
        return true;
      }
      return false;
    },
    [db, deviceId, joinCode, onToast, run]
  );

  const updateQty = useCallback(
    async (item: TableItem, qty: number) => {
      if (qty < 1) {
        const res = await run(() => tableApi.removeItem(db, item.id, deviceId));
        if (res && typeof res !== 'number') setState(res);
        return;
      }
      const res = await run(() =>
        tableApi.updateItem(db, item.id, deviceId, { qty, expectedVersion: item.version })
      );
      if (res && typeof res !== 'number') setState(res);
    },
    [db, deviceId, run]
  );

  const updateSplit = useCallback(
    async (item: TableItem, memberIds: string[]) => {
      const res = await run(() =>
        tableApi.updateItem(db, item.id, deviceId, {
          splitWith: memberIds,
          expectedVersion: item.version,
        })
      );
      if (res && typeof res !== 'number') setState(res);
    },
    [db, deviceId, run]
  );

  const removeItem = useCallback(
    async (itemId: string) => {
      const res = await run(() => tableApi.removeItem(db, itemId, deviceId));
      if (res && typeof res !== 'number') setState(res);
    },
    [db, deviceId, run]
  );

  const checkOff = useCallback(async () => {
    if (!joinCode) return;
    const res = await run(() => tableApi.checkOff(db, joinCode, deviceId));
    if (typeof res === 'number') {
      onToast(
        res > 0
          ? `Added ${res} dish${res === 1 ? '' : 'es'} to your log`
          : 'Those dishes are already in your log'
      );
      await refresh();
    }
  }, [db, deviceId, joinCode, onToast, refresh, run]);

  const closeTable = useCallback(async () => {
    if (!joinCode) return;
    const res = await run(() => tableApi.close(db, joinCode, deviceId));
    if (res && typeof res !== 'number') setState(res);
  }, [db, deviceId, joinCode, run]);

  const leave = useCallback(() => {
    setState(null);
    setCode(initialCode ?? null);
    if (venueSlug) window.localStorage.removeItem(STORAGE_PREFIX + venueSlug);
  }, [initialCode, venueSlug]);

  const myMemberId = state?.my_member_id ?? null;
  const isHost = Boolean(state && myMemberId && state.session.host_member_id === myMemberId);
  const isOpen = state?.session.status === 'open';

  const bill = useMemo<BillView | null>(() => {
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

  const value = useMemo<TableSessionValue>(
    () => ({
      deviceId,
      code,
      state,
      dishes,
      busy,
      myMemberId,
      isHost,
      isOpen,
      bill,
      canCreate: Boolean(venueSlug),
      onToast,
      create,
      join,
      addDish,
      updateQty,
      updateSplit,
      removeItem,
      checkOff,
      closeTable,
      leave,
    }),
    [
      deviceId,
      code,
      state,
      dishes,
      busy,
      myMemberId,
      isHost,
      isOpen,
      bill,
      venueSlug,
      onToast,
      create,
      join,
      addDish,
      updateQty,
      updateSplit,
      removeItem,
      checkOff,
      closeTable,
      leave,
    ]
  );

  return <TableContext.Provider value={value}>{children}</TableContext.Provider>;
}
