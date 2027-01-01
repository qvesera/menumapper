import type { SupabaseClient } from '@supabase/supabase-js';

export interface OwnerVerification {
  accurate: number;
  changed: number;
  freshness: 'unverified' | 'fresh' | 'stale';
}

export interface OwnerStats {
  venue_id: string;
  published_version_id: string | null;
  draft_version_id: string | null;
  published_dishes: number;
  draft_dishes: number;
  open_reports: number;
  open_tables: number;
  pending_scans: number;
  stale: boolean;
  verification: OwnerVerification;
}

export interface OwnerReport {
  id: string;
  dish_id: string | null;
  type: 'price' | 'discontinued' | 'other';
  note: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
  resolved_at: string | null;
  resolution_note: string | null;
}

export interface DraftCategory {
  id: string;
  name: string;
  position: number;
  category_slug: string | null;
}

export interface DraftDish {
  id: string;
  name: string;
  description: string;
  price_minor: number;
  dietary: 'veg' | 'nonveg';
  available: boolean;
  category_id: string | null;
  category_slug: string | null;
  position: number;
}

export interface DraftMenu {
  versionId: string;
  categories: DraftCategory[];
  dishes: DraftDish[];
}

const MESSAGES: Record<string, string> = {
  not_venue_member: 'You are not an owner or manager of this venue.',
  not_a_draft: 'That menu version is not a draft.',
  invalid_status: 'Unknown report status.',
  report_not_found: 'That report no longer exists.',
  menu_version_not_found: 'That menu version no longer exists.',
  auth_required: 'Sign in first.',
  invalid_name: 'Enter a name (2–80 characters).',
  invalid_area: 'Area is too long (max 80 characters).',
  invalid_cuisine: 'Cuisine is too long (max 40 characters).',
  invalid_currency: 'Currency must be a 3-letter code.',
  invalid_tax_rate: 'Tax rate must be between 0 and 50%.',
  too_many_venues: 'You already added 5 places in the last 24 hours, try again later.',
  invalid_kind: 'Pick a place type from the list.',
  invalid_price_band: 'Pick a price band from the list.',
  invalid_city: 'City is too long (max 80 characters).',
  too_many_cuisines: 'Pick at most 3 cuisines.',
  invalid_category: 'Pick a category from the list.',
};

export interface CreatedVenue {
  id: string;
  slug: string;
  name: string;
}

export function ownerErrorMessage(err: unknown): string {
  const raw = (err as { message?: string } | null)?.message ?? '';
  const code = Object.keys(MESSAGES).find((k) => raw.includes(k));
  if (code) return MESSAGES[code];
  return raw || 'Something went wrong.';
}

async function rpc<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const ownerApi = {
  /** Any signed-in user can add a place; they become its owner. */
  createVenue: (
    db: SupabaseClient,
    input: {
      name: string;
      area?: string;
      city?: string;
      kind?: string;
      cuisines?: string[];
      priceBand?: string | null;
      taxRatePercent?: number;
    }
  ) =>
    rpc<CreatedVenue>(db, 'create_venue', {
      p_name: input.name,
      p_area: input.area ?? '',
      p_city: input.city ?? '',
      p_kind: input.kind ?? 'restaurant',
      p_cuisines: input.cuisines ?? [],
      p_price_band: input.priceBand ?? null,
      p_tax_rate_percent: input.taxRatePercent ?? 5,
    }),

  stats: (db: SupabaseClient, venueId: string) =>
    rpc<OwnerStats>(db, 'owner_venue_stats', { p_venue_id: venueId }),

  ensureDraft: (db: SupabaseClient, venueId: string) =>
    rpc<string>(db, 'ensure_menu_draft', { p_venue_id: venueId }),

  publish: (db: SupabaseClient, versionId: string) =>
    rpc<{ id: string; version: number }>(db, 'publish_menu_version', {
      p_menu_version_id: versionId,
    }),

  resolveReport: (db: SupabaseClient, reportId: string, status: 'resolved' | 'dismissed', note?: string) =>
    rpc<{ id: string; status: string }>(db, 'resolve_report', {
      p_report_id: reportId,
      p_status: status,
      p_note: note ?? null,
    }),

  requestScan: (db: SupabaseClient, venueId: string, note: string) =>
    rpc<string>(db, 'request_owner_scan', { p_venue_id: venueId, p_note: note }),

  async loadDraft(db: SupabaseClient, versionId: string): Promise<DraftMenu> {
    const [{ data: cats, error: catErr }, { data: dishes, error: dishErr }] = await Promise.all([
      db
        .from('categories')
        .select('id, name, position, category_slug')
        .eq('menu_version_id', versionId)
        .order('position'),
      db
        .from('dishes')
        .select('id, name, description, price_minor, dietary, available, category_id, category_slug, position')
        .eq('menu_version_id', versionId)
        .order('position'),
    ]);
    if (catErr) throw new Error(catErr.message);
    if (dishErr) throw new Error(dishErr.message);
    return {
      versionId,
      categories: (cats ?? []) as DraftCategory[],
      dishes: (dishes ?? []) as DraftDish[],
    };
  },

  async createCategory(
    db: SupabaseClient,
    versionId: string,
    name: string,
    position: number,
    categorySlug?: string | null
  ) {
    const { error } = await db.from('categories').insert({
      menu_version_id: versionId,
      name,
      position,
      category_slug: categorySlug ?? null,
    });
    if (error) throw new Error(error.message);
  },

  async renameCategory(db: SupabaseClient, id: string, name: string) {
    const { error } = await db.from('categories').update({ name }).eq('id', id);
    if (error) throw new Error(error.message);
  },

  async updateCategory(db: SupabaseClient, id: string, patch: { name?: string; position?: number }) {
    const { error } = await db.from('categories').update(patch).eq('id', id);
    if (error) throw new Error(error.message);
  },

  async deleteCategory(db: SupabaseClient, id: string) {
    const { error } = await db.from('categories').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },

  async createDish(db: SupabaseClient, versionId: string, dish: Partial<DraftDish> & { name: string; price_minor: number }) {
    const { error } = await db.from('dishes').insert({
      menu_version_id: versionId,
      name: dish.name,
      description: dish.description ?? '',
      price_minor: dish.price_minor,
      currency: 'INR',
      dietary: dish.dietary ?? 'veg',
      available: dish.available ?? true,
      category_id: dish.category_id ?? null,
      category_slug: dish.category_slug ?? null,
      position: dish.position ?? 0,
      source: 'venue',
    });
    if (error) throw new Error(error.message);
  },

  async updateDish(db: SupabaseClient, id: string, patch: Partial<DraftDish>) {
    const { error } = await db.from('dishes').update(patch).eq('id', id);
    if (error) throw new Error(error.message);
  },

  async deleteDish(db: SupabaseClient, id: string) {
    const { error } = await db.from('dishes').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },
};
