import type { SupabaseClient } from '@supabase/supabase-js';

export interface TableMember {
  id: string;
  display_name: string;
  user_id: string | null;
  joined_at: string;
  last_seen_at: string;
}

export interface TableItem {
  id: string;
  dish_id: string | null;
  name: string;
  price_minor: number;
  qty: number;
  added_by_member_id: string | null;
  split_with_member_ids: string[];
  version: number;
}

export interface BillSnapshotMember {
  member_id: string;
  display_name: string;
  items_minor: number;
  fees_minor: number;
  total_minor: number;
}

export interface BillSnapshot {
  currency: string;
  subtotal_minor: number;
  tax_rate_percent: number;
  tax_minor: number;
  service_rate_percent: number;
  service_minor: number;
  total_minor: number;
  per_member: BillSnapshotMember[];
}

export interface TableSession {
  id: string;
  join_code: string;
  venue_id: string;
  venue_slug: string;
  venue_name: string;
  menu_version_id: string | null;
  status: 'open' | 'closed' | 'expired';
  currency: string;
  tax_rate_percent: number;
  service_charge_rate_percent: number;
  host_member_id: string | null;
  expires_at: string;
  closed_at: string | null;
  bill_snapshot: BillSnapshot | null;
}

export interface TableState {
  session: TableSession;
  members: TableMember[];
  items: TableItem[];
  my_member_id: string | null;
}

export class TableError extends Error {
  constructor(public code: string) {
    super(code);
    this.name = 'TableError';
  }
}

const MESSAGES: Record<string, string> = {
  table_not_found: 'No table with that code.',
  table_closed: 'This table is closed.',
  table_expired: 'This table session expired.',
  table_full: 'This table is full.',
  not_a_member: 'You are not at this table. Join with the code first.',
  not_host: 'Only the host can close the table.',
  conflict: 'Someone else changed that item. Refreshing…',
  invalid_qty: 'Quantity must be between 1 and 99.',
  dish_not_on_menu: 'That dish is not on this menu.',
  dish_unavailable: 'That dish is unavailable.',
  invalid_split_members: 'Split can only include people at this table.',
  auth_required: 'Sign in to save dishes to your log.',
  invalid_device: 'Device id missing — reload the page.',
};

export function tableErrorMessage(code: string): string {
  return MESSAGES[code] ?? 'Something went wrong with the table.';
}

/** Maps a PostgREST/plpgsql error onto a known table error code. */
function mapError(error: unknown): TableError {
  const raw = error as { message?: string } | null;
  const message = raw?.message ?? '';
  const code = Object.keys(MESSAGES).find((k) => message.includes(k));
  return new TableError(code ?? 'unknown');
}

async function call<T>(
  db: SupabaseClient,
  fn: string,
  args: Record<string, unknown>
): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw mapError(error);
  return data as T;
}

export const tableApi = {
  create: (db: SupabaseClient, venueSlug: string, displayName: string, deviceId: string) =>
    call<TableState>(db, 'create_table_session', {
      p_venue_slug: venueSlug,
      p_display_name: displayName,
      p_device_id: deviceId,
    }),

  join: (db: SupabaseClient, code: string, displayName: string, deviceId: string) =>
    call<TableState>(db, 'join_table_session', {
      p_join_code: code,
      p_display_name: displayName,
      p_device_id: deviceId,
    }),

  get: (db: SupabaseClient, code: string, deviceId: string) =>
    call<TableState>(db, 'get_table_session', {
      p_join_code: code,
      p_device_id: deviceId,
    }),

  addItem: (db: SupabaseClient, code: string, deviceId: string, dishId: string) =>
    call<TableState>(db, 'add_table_item', {
      p_join_code: code,
      p_device_id: deviceId,
      p_dish_id: dishId,
      p_qty: 1,
    }),

  updateItem: (
    db: SupabaseClient,
    itemId: string,
    deviceId: string,
    patch: { qty?: number; splitWith?: string[]; expectedVersion?: number }
  ) =>
    call<TableState>(db, 'update_table_item', {
      p_item_id: itemId,
      p_device_id: deviceId,
      p_qty: patch.qty ?? null,
      p_split_with: patch.splitWith ?? null,
      p_expected_version: patch.expectedVersion ?? null,
    }),

  removeItem: (db: SupabaseClient, itemId: string, deviceId: string) =>
    call<TableState>(db, 'remove_table_item', { p_item_id: itemId, p_device_id: deviceId }),

  close: (db: SupabaseClient, code: string, deviceId: string) =>
    call<TableState>(db, 'close_table_session', {
      p_join_code: code,
      p_device_id: deviceId,
    }),

  checkOff: (db: SupabaseClient, code: string, deviceId: string) =>
    call<number>(db, 'table_check_off', {
      p_join_code: code,
      p_device_id: deviceId,
    }),
};

/**
 * Realtime: a tiny broadcast channel per table. Clients ping "changed" after a
 * mutation and everyone else re-reads through get_table_session (RPC-authorized,
 * so no table rows need to be exposed to anon via RLS).
 */
export function subscribeTable(
  db: SupabaseClient,
  sessionId: string,
  onChange: () => void
) {
  const channel = db.channel(`table:${sessionId}`, {
    config: { broadcast: { self: false } },
  });
  channel.on('broadcast', { event: 'changed' }, () => onChange());
  channel.subscribe();

  return {
    notify() {
      void channel.send({ type: 'broadcast', event: 'changed', payload: {} });
    },
    unsubscribe() {
      void db.removeChannel(channel);
    },
  };
}
