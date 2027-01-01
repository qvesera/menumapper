import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  VerificationCounts,
  VerificationVote,
  VisitedVenue,
  ReportInput,
} from './types';
import type {
  Dish,
  DishLog,
  DishLogInput,
  MenuCategory,
  MenuVersion,
  Profile,
  Repo,
  Venue,
} from './repo';

type Row = Record<string, any>;

function mapVenue(r: Row): Venue {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    area: r.area ?? '',
    cuisine: r.cuisine ?? '',
    city: r.city ?? '',
    kindSlug: r.kind_slug ?? 'restaurant',
    cuisines: Array.isArray(r.venue_cuisines)
      ? (r.venue_cuisines as { cuisine_slug: string }[]).map((c) => c.cuisine_slug)
      : [],
    priceBand: r.price_band ?? null,
    currency: r.currency ?? 'INR',
    taxRatePercent: Number(r.tax_rate_percent ?? 5),
    serviceChargeRatePercent: Number(r.service_charge_rate_percent ?? 0),
    status: r.status,
    verificationStatus: r.verification_status,
    imageUrl: r.image_url ?? null,
    isSample: Boolean(r.is_sample),
  };
}

function mapCategory(r: Row): MenuCategory {
  return { id: r.id, name: r.name, position: r.position ?? 0 };
}

function mapDish(r: Row): Dish {
  return {
    id: r.id,
    name: r.name,
    desc: r.description ?? '',
    priceMinor: Number(r.price_minor ?? 0),
    currency: r.currency ?? 'INR',
    categoryId: r.category_id ?? '',
    dietary: r.dietary,
    allergens: r.allergens ?? [],
    available: Boolean(r.available),
    imageUrl: r.image_url ?? null,
    position: r.position ?? 0,
    badges: r.badges ?? [],
    source: r.source,
    verified: Boolean(r.verified),
    venueDishId: r.venue_dish_id ?? null,
  };
}

function mapLog(r: Row): DishLog {
  return {
    id: r.id,
    userId: r.user_id,
    venueId: r.venue_id,
    dishId: r.dish_id ?? null,
    venueDishId: r.venue_dish_id,
    rating: r.rating ?? null,
    tags: r.tags ?? [],
    note: r.note ?? '',
    triedAt: r.tried_at,
    source: r.source,
    visibility: r.visibility ?? 'private',
    liked: Boolean(r.liked),
  };
}

/**
 * Postgres-backed repo. Uses the request-scoped client, so RLS (auth.uid())
 * is what enforces ownership — never pass someone else's user id.
 */
export class SupabaseRepo implements Repo {
  constructor(private db: SupabaseClient) {}

  async listVenues(): Promise<Venue[]> {
    const { data, error } = await this.db
      .from('venues')
      .select('*, venue_cuisines(cuisine_slug)')
      .eq('status', 'active')
      .order('name');
    if (error) throw error;
    return (data ?? []).map(mapVenue);
  }

  async getVenue(slug: string): Promise<Venue | null> {
    const { data, error } = await this.db
      .from('venues')
      .select('*, venue_cuisines(cuisine_slug)')
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw error;
    return data ? mapVenue(data) : null;
  }

  async getVenueById(id: string): Promise<Venue | null> {
    const { data, error } = await this.db
      .from('venues')
      .select('*, venue_cuisines(cuisine_slug)')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data ? mapVenue(data) : null;
  }

  async getPublishedMenu(venueId: string): Promise<MenuVersion | null> {
    const { data: menu, error: menuError } = await this.db
      .from('menus')
      .select('id')
      .eq('venue_id', venueId)
      .maybeSingle();
    if (menuError) throw menuError;
    if (!menu) return null;

    const { data: version, error: versionError } = await this.db
      .from('menu_versions')
      .select('*')
      .eq('menu_id', menu.id)
      .eq('status', 'published')
      .maybeSingle();
    if (versionError) throw versionError;
    if (!version) return null;

    const [{ data: cats, error: catError }, { data: dishes, error: dishError }] =
      await Promise.all([
        this.db
          .from('categories')
          .select('*')
          .eq('menu_version_id', version.id)
          .order('position'),
        this.db
          .from('dishes')
          .select('*')
          .eq('menu_version_id', version.id)
          .order('position'),
      ]);
    if (catError) throw catError;
    if (dishError) throw dishError;

    return {
      id: version.id,
      venueId,
      version: version.version,
      status: version.status,
      publishedAt: version.published_at,
      staleAt: version.stale_at ?? null,
      categories: (cats ?? []).map(mapCategory),
      dishes: (dishes ?? []).map(mapDish),
    };
  }

  async getDish(venueId: string, dishId: string): Promise<Dish | null> {
    const menu = await this.getPublishedMenu(venueId);
    return menu?.dishes.find((d) => d.id === dishId) ?? null;
  }

  async listDishLogs(userId: string, venueId?: string): Promise<DishLog[]> {
    let query = this.db.from('user_dish_logs').select('*').eq('user_id', userId);
    if (venueId) query = query.eq('venue_id', venueId);
    const { data, error } = await query.order('tried_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapLog);
  }

  async getDishLog(userId: string, venueDishId: string): Promise<DishLog | null> {
    const { data, error } = await this.db
      .from('user_dish_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('venue_dish_id', venueDishId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapLog(data) : null;
  }

  async upsertDishLog(userId: string, input: DishLogInput): Promise<DishLog> {
    // Logs key on the stable dish identity so republishing a menu keeps them.
    const vd = input.venueDishId ?? input.dishId ?? '';
    if (!vd) throw new Error('venueDishId is required');

    const existing = await this.getDishLog(userId, vd);
    const row = {
      user_id: userId,
      venue_id: input.venueId,
      venue_dish_id: vd,
      dish_id: input.dishId === undefined ? existing?.dishId ?? null : input.dishId,
      rating: input.rating === undefined ? existing?.rating ?? null : input.rating,
      tags: input.tags === undefined ? existing?.tags ?? [] : input.tags,
      note: input.note === undefined ? existing?.note ?? '' : input.note,
      source: input.source ?? existing?.source ?? 'manual',
      visibility: input.visibility ?? existing?.visibility ?? 'private',
      liked: input.liked ?? existing?.liked ?? false,
      tried_at: existing?.triedAt ?? new Date().toISOString(),
    };
    const { data, error } = await this.db
      .from('user_dish_logs')
      .upsert(row, { onConflict: 'user_id,venue_dish_id' })
      .select()
      .single();
    if (error) throw error;
    return mapLog(data);
  }

  async deleteDishLog(userId: string, venueDishId: string): Promise<void> {
    const { error } = await this.db
      .from('user_dish_logs')
      .delete()
      .eq('user_id', userId)
      .eq('venue_dish_id', venueDishId);
    if (error) throw error;
  }

  async getProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await this.db
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      id: data.id,
      handle: data.handle,
      displayName: data.display_name,
      avatarUrl: data.avatar_url ?? null,
      bio: data.bio ?? '',
      city: data.city ?? '',
      isPublic: Boolean(data.is_public),
      requireFollowApproval: Boolean(data.require_follow_approval),
      defaultLogVisibility: data.default_log_visibility ?? 'private',
      createdAt: data.created_at,
    };
  }

  async upsertProfile(userId: string, profile: Partial<Profile>): Promise<Profile> {
    const existing = await this.getProfile(userId);
    const { data, error } = await this.db
      .from('profiles')
      .upsert({
        id: userId,
        handle:
          profile.handle ??
          existing?.handle ??
          `u${userId.replace(/[^a-z0-9]/g, '').slice(0, 12)}`,
        display_name: profile.displayName ?? existing?.displayName ?? 'Diner',
        avatar_url: profile.avatarUrl ?? existing?.avatarUrl ?? null,
        bio: profile.bio ?? existing?.bio ?? '',
        city: profile.city ?? existing?.city ?? '',
        is_public: profile.isPublic ?? existing?.isPublic ?? false,
        require_follow_approval:
          profile.requireFollowApproval ?? existing?.requireFollowApproval ?? false,
        default_log_visibility:
          profile.defaultLogVisibility ?? existing?.defaultLogVisibility ?? 'private',
      })
      .select()
      .single();
    if (error) throw error;
    return {
      id: data.id,
      handle: data.handle,
      displayName: data.display_name,
      avatarUrl: data.avatar_url ?? null,
      bio: data.bio ?? '',
      city: data.city ?? '',
      isPublic: Boolean(data.is_public),
      requireFollowApproval: Boolean(data.require_follow_approval),
      defaultLogVisibility: data.default_log_visibility ?? 'private',
      createdAt: data.created_at,
    };
  }

  async loadSeed() {
    return { venues: [], menus: {} };
  }

  // ---- Phase 2 additions -------------------------------------------------

  async getVerificationCounts(menuVersionId: string): Promise<VerificationCounts> {
    const { data, error } = await this.db
      .from('menu_version_verification_counts')
      .select('*')
      .eq('menu_version_id', menuVersionId)
      .maybeSingle();
    if (error) throw error;
    return {
      accurateCount: data?.accurate_count ?? 0,
      changedCount: data?.changed_count ?? 0,
      freshness: data?.freshness ?? 'unverified',
    };
  }

  async getMyVerification(
    menuVersionId: string,
    userId: string
  ): Promise<VerificationVote | null> {
    const { data, error } = await this.db
      .from('menu_version_verifications')
      .select('vote')
      .eq('menu_version_id', menuVersionId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return (data?.vote as VerificationVote | undefined) ?? null;
  }

  async voteMenuVerification(
    menuVersionId: string,
    userId: string,
    vote: VerificationVote
  ): Promise<void> {
    const { error } = await this.db
      .from('menu_version_verifications')
      .upsert(
        { menu_version_id: menuVersionId, user_id: userId, vote },
        { onConflict: 'menu_version_id,user_id' }
      );
    if (error) throw error;
  }

  async createReport(input: ReportInput): Promise<void> {
    const { error } = await this.db.from('reports').insert({
      venue_id: input.venueId,
      dish_id: input.dishId ?? null,
      reporter_id: input.reporterId,
      type: input.type,
      note: input.note ?? '',
    });
    if (error) throw error;
  }

  async listVisitedVenues(userId: string): Promise<VisitedVenue[]> {
    const { data, error } = await this.db
      .from('user_dish_logs')
      .select('venue_id, tried_at')
      .eq('user_id', userId)
      .order('tried_at', { ascending: false });
    if (error) throw error;
    const rows = data ?? [];
    if (rows.length === 0) return [];

    const byVenue = new Map<string, { count: number; lastTriedAt: string }>();
    for (const r of rows) {
      const cur = byVenue.get(r.venue_id);
      if (cur) cur.count += 1;
      else byVenue.set(r.venue_id, { count: 1, lastTriedAt: r.tried_at });
    }

    const { data: venues, error: venueError } = await this.db
      .from('venues')
      .select('*')
      .in('id', Array.from(byVenue.keys()));
    if (venueError) throw venueError;

    return (venues ?? [])
      .map((v) => {
        const agg = byVenue.get(v.id)!;
        return {
          venue: mapVenue(v),
          triedCount: agg.count,
          lastTriedAt: agg.lastTriedAt,
        };
      })
      .sort((a, b) => (a.lastTriedAt < b.lastTriedAt ? 1 : -1));
  }
}
