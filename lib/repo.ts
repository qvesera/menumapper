import type {
  Venue,
  MenuVersion,
  Dish,
  DishLog,
  Profile,
  SeedData,
  MenuCategory,
  VerificationCounts,
  VerificationVote,
  VisitedVenue,
  ReportInput,
  LogVisibility,
} from './types';
import { computeFreshness } from './verification';

export interface DishLogInput {
  venueId: string;
  /** Stable dish identity; logs key on this. Falls back to dishId in local mode. */
  venueDishId?: string;
  /** Legacy menu-version dish row id. */
  dishId?: string | null;
  rating?: number | null;
  tags?: string[];
  note?: string;
  source?: 'manual' | 'table' | 'import';
  visibility?: LogVisibility;
  liked?: boolean;
}

/** Local-only record shapes (mirror the Postgres tables). */
interface VoteRecord {
  menuVersionId: string;
  userId: string;
  vote: VerificationVote;
  createdAt: string;
}

interface ReportRecord extends ReportInput {
  id: string;
  createdAt: string;
  status: 'open' | 'resolved' | 'dismissed';
}

export interface Repo {
  // Venues
  listVenues(): Promise<Venue[]>;
  getVenue(slug: string): Promise<Venue | null>;
  getVenueById(id: string): Promise<Venue | null>;

  // Menus
  getPublishedMenu(venueId: string): Promise<MenuVersion | null>;
  getDish(venueId: string, dishId: string): Promise<Dish | null>;

  // Dish logs (diner personal log) — keyed by stable venueDishId
  listDishLogs(userId: string, venueId?: string): Promise<DishLog[]>;
  getDishLog(userId: string, venueDishId: string): Promise<DishLog | null>;
  upsertDishLog(userId: string, input: DishLogInput): Promise<DishLog>;
  deleteDishLog(userId: string, venueDishId: string): Promise<void>;

  // Profile
  getProfile(userId: string): Promise<Profile | null>;
  upsertProfile(userId: string, profile: Partial<Profile>): Promise<Profile>;

  // Community menu verification
  getVerificationCounts(menuVersionId: string): Promise<VerificationCounts>;
  getMyVerification(
    menuVersionId: string,
    userId: string
  ): Promise<VerificationVote | null>;
  voteMenuVerification(
    menuVersionId: string,
    userId: string,
    vote: VerificationVote
  ): Promise<void>;

  // Flags / reports
  createReport(input: ReportInput): Promise<void>;

  // Derived history
  listVisitedVenues(userId: string): Promise<VisitedVenue[]>;

  // Seed (local/demo only; no-op on Postgres)
  loadSeed(): Promise<SeedData>;
}

const STORAGE_KEYS = {
  venues: 'dishlog_v1_venues',
  menus: 'dishlog_v1_menus',
  dishLogs: 'dishlog_v1_dish_logs',
  profiles: 'dishlog_v1_profiles',
  verifications: 'dishlog_v1_verifications',
  reports: 'dishlog_v1_reports',
} as const;

function jsonGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function jsonSet<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export class LocalStorageRepo implements Repo {
  private seed: SeedData | null = null;

  async listVenues(): Promise<Venue[]> {
    const data = await this.loadSeed();
    return data.venues.filter((v) => v.status === 'active');
  }

  async getVenue(slug: string): Promise<Venue | null> {
    const data = await this.loadSeed();
    return data.venues.find((v) => v.slug === slug) ?? null;
  }

  async getVenueById(id: string): Promise<Venue | null> {
    const data = await this.loadSeed();
    return data.venues.find((v) => v.id === id) ?? null;
  }

  async getPublishedMenu(venueId: string): Promise<MenuVersion | null> {
    const data = await this.loadSeed();
    const menu = Object.values(data.menus).find(
      (m) => m.venueId === venueId && m.status === 'published'
    );
    return menu ?? null;
  }

  async getDish(venueId: string, dishId: string): Promise<Dish | null> {
    const menu = await this.getPublishedMenu(venueId);
    return menu?.dishes.find((d) => d.id === dishId) ?? null;
  }

  async listDishLogs(userId: string, venueId?: string): Promise<DishLog[]> {
    const logs: DishLog[] = jsonGet(STORAGE_KEYS.dishLogs, []);
    return logs.filter(
      (l) => l.userId === userId && (venueId === undefined || l.venueId === venueId)
    );
  }

  async getDishLog(userId: string, dishKey: string): Promise<DishLog | null> {
    const logs: DishLog[] = jsonGet(STORAGE_KEYS.dishLogs, []);
    return (
      logs.find(
        (l) => l.userId === userId && (l.venueDishId === dishKey || l.dishId === dishKey)
      ) ?? null
    );
  }

  async upsertDishLog(userId: string, input: DishLogInput): Promise<DishLog> {
    const logs: DishLog[] = jsonGet(STORAGE_KEYS.dishLogs, []);
    const vd = input.venueDishId ?? input.dishId ?? '';
    const existing = logs.find(
      (l) =>
        l.userId === userId &&
        (l.venueDishId === vd || (input.dishId != null && l.dishId === input.dishId))
    );
    const now = new Date().toISOString();
    const log: DishLog = existing
      ? {
          ...existing,
          dishId: input.dishId ?? existing.dishId,
          venueDishId: vd || existing.venueDishId,
          rating: input.rating === undefined ? existing.rating : input.rating,
          tags: input.tags ?? existing.tags,
          note: input.note ?? existing.note,
          source: input.source ?? existing.source,
          visibility: input.visibility ?? existing.visibility,
          liked: input.liked ?? existing.liked,
        }
      : {
          id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          userId,
          venueId: input.venueId,
          dishId: input.dishId ?? null,
          venueDishId: vd,
          rating: input.rating ?? null,
          tags: input.tags ?? [],
          note: input.note ?? '',
          triedAt: now,
          source: input.source ?? 'manual',
          visibility: input.visibility ?? 'private',
          liked: input.liked ?? false,
        };
    const next = existing
      ? logs.map((l) => (l.id === log.id ? log : l))
      : [...logs, log];
    jsonSet(STORAGE_KEYS.dishLogs, next);
    return log;
  }

  async deleteDishLog(userId: string, dishKey: string): Promise<void> {
    const logs: DishLog[] = jsonGet(STORAGE_KEYS.dishLogs, []);
    const next = logs.filter(
      (l) => !(l.userId === userId && (l.venueDishId === dishKey || l.dishId === dishKey))
    );
    jsonSet(STORAGE_KEYS.dishLogs, next);
  }

  async getProfile(userId: string): Promise<Profile | null> {
    const profiles: Record<string, Profile> = jsonGet(STORAGE_KEYS.profiles, {});
    return profiles[userId] ?? null;
  }

  async upsertProfile(userId: string, profile: Partial<Profile>): Promise<Profile> {
    const profiles: Record<string, Profile> = jsonGet(STORAGE_KEYS.profiles, {});
    const existing = profiles[userId];
    const next: Profile = {
      id: userId,
      handle: profile.handle ?? existing?.handle ?? `u${userId.replace(/[^a-z0-9]/g, '').slice(0, 12)}`,
      displayName: profile.displayName ?? existing?.displayName ?? 'Guest',
      avatarUrl: profile.avatarUrl ?? existing?.avatarUrl ?? null,
      bio: profile.bio ?? existing?.bio ?? '',
      city: profile.city ?? existing?.city ?? '',
      isPublic: profile.isPublic ?? existing?.isPublic ?? false,
      requireFollowApproval: profile.requireFollowApproval ?? existing?.requireFollowApproval ?? false,
      defaultLogVisibility:
        profile.defaultLogVisibility ?? existing?.defaultLogVisibility ?? 'private',
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    profiles[userId] = next;
    jsonSet(STORAGE_KEYS.profiles, profiles);
    return next;
  }

  async getVerificationCounts(menuVersionId: string): Promise<VerificationCounts> {
    const votes: VoteRecord[] = jsonGet(STORAGE_KEYS.verifications, []);
    const forVersion = votes.filter((v) => v.menuVersionId === menuVersionId);
    const accurateCount = forVersion.filter((v) => v.vote === 'accurate').length;
    const changedCount = forVersion.filter((v) => v.vote === 'changed').length;
    return {
      accurateCount,
      changedCount,
      freshness: computeFreshness(accurateCount, changedCount),
    };
  }

  async getMyVerification(
    menuVersionId: string,
    userId: string
  ): Promise<VerificationVote | null> {
    const votes: VoteRecord[] = jsonGet(STORAGE_KEYS.verifications, []);
    return (
      votes.find((v) => v.menuVersionId === menuVersionId && v.userId === userId)?.vote ??
      null
    );
  }

  async voteMenuVerification(
    menuVersionId: string,
    userId: string,
    vote: VerificationVote
  ): Promise<void> {
    // Mirrors the RLS rule: needs at least one dish log at the menu's venue.
    const data = await this.loadSeed();
    const menu = Object.values(data.menus).find((m) => m.id === menuVersionId);
    if (!menu) throw new Error('Unknown menu version');
    const logs = await this.listDishLogs(userId, menu.venueId);
    if (logs.length === 0) throw new Error('Log a dish here before voting');
    const votes: VoteRecord[] = jsonGet(STORAGE_KEYS.verifications, []);
    const next = votes.filter(
      (v) => !(v.menuVersionId === menuVersionId && v.userId === userId)
    );
    next.push({
      menuVersionId,
      userId,
      vote,
      createdAt: new Date().toISOString(),
    });
    jsonSet(STORAGE_KEYS.verifications, next);
  }

  async createReport(input: ReportInput): Promise<void> {
    const reports: ReportRecord[] = jsonGet(STORAGE_KEYS.reports, []);
    reports.push({
      ...input,
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      status: 'open',
    });
    jsonSet(STORAGE_KEYS.reports, reports);
  }

  async listVisitedVenues(userId: string): Promise<VisitedVenue[]> {
    const logs = await this.listDishLogs(userId);
    if (logs.length === 0) return [];
    const data = await this.loadSeed();
    const byVenue = new Map<string, { count: number; lastTriedAt: string }>();
    for (const l of logs) {
      const cur = byVenue.get(l.venueId);
      if (cur) {
        cur.count += 1;
        if (l.triedAt > cur.lastTriedAt) cur.lastTriedAt = l.triedAt;
      } else {
        byVenue.set(l.venueId, { count: 1, lastTriedAt: l.triedAt });
      }
    }
    return Array.from(byVenue.entries())
      .map(([venueId, agg]) => {
        const venue = data.venues.find((v) => v.id === venueId);
        return venue
          ? { venue, triedCount: agg.count, lastTriedAt: agg.lastTriedAt }
          : null;
      })
      .filter((x): x is VisitedVenue => x !== null)
      .sort((a, b) => (a.lastTriedAt < b.lastTriedAt ? 1 : -1));
  }

  async loadSeed(): Promise<SeedData> {
    if (this.seed) return this.seed;

    const stored = jsonGet<SeedData | null>(STORAGE_KEYS.venues, null);
    if (stored) {
      this.seed = stored;
      return stored;
    }
    this.seed = createSeedData();
    jsonSet(STORAGE_KEYS.venues, this.seed);
    return this.seed;
  }

  reset(): void {
    this.seed = null;
    Object.values(STORAGE_KEYS).forEach((k) => {
      if (typeof window !== 'undefined') window.localStorage.removeItem(k);
    });
  }
}

function createSeedData(): SeedData {
  const venue: Venue = {
    id: 'venue_kora',
    name: 'Kora Bistro',
    slug: 'kora-bistro',
    area: 'Pune, Maharashtra',
    cuisine: 'Indian',
    city: 'Pune',
    kindSlug: 'restaurant',
    cuisines: ['indian'],
    priceBand: null,
    currency: 'INR',
    taxRatePercent: 5,
    serviceChargeRatePercent: 0,
    status: 'active',
    verificationStatus: 'unverified',
    imageUrl: null,
    isSample: true,
  };

  const categories: MenuCategory[] = [
    { id: 'cat_starters', name: 'Starters', position: 1 },
    { id: 'cat_mains', name: 'Mains', position: 2 },
    { id: 'cat_desserts', name: 'Desserts', position: 3 },
  ];

  const dishes: Dish[] = [
    {
      id: 'd1',
      name: 'Paneer Tikka',
      desc: 'Char-grilled cottage cheese with spices',
      priceMinor: 32000,
      currency: 'INR',
      categoryId: 'cat_starters',
      dietary: 'veg',
      allergens: ['dairy'],
      available: true,
      imageUrl: null,
      badges: ['Chef Special'],
      source: 'seed',
      verified: true,
      position: 1,
    },
    {
      id: 'd2',
      name: 'Chicken Tikka',
      desc: 'Tender chicken pieces, smoky grill',
      priceMinor: 42000,
      currency: 'INR',
      categoryId: 'cat_starters',
      dietary: 'nonveg',
      allergens: [],
      available: true,
      imageUrl: null,
      badges: [],
      source: 'seed',
      verified: true,
      position: 2,
    },
    {
      id: 'd3',
      name: 'Dal Makhani',
      desc: 'Slow-cooked black lentils, cream finish',
      priceMinor: 28000,
      currency: 'INR',
      categoryId: 'cat_mains',
      dietary: 'veg',
      allergens: ['dairy'],
      available: true,
      imageUrl: null,
      badges: ['Must Reorder'],
      source: 'seed',
      verified: true,
      position: 1,
    },
    {
      id: 'd4',
      name: 'Butter Chicken',
      desc: 'Tomato-cream gravy, tender chicken',
      priceMinor: 46000,
      currency: 'INR',
      categoryId: 'cat_mains',
      dietary: 'nonveg',
      allergens: ['dairy'],
      available: true,
      imageUrl: null,
      badges: [],
      source: 'seed',
      verified: true,
      position: 2,
    },
    {
      id: 'd5',
      name: 'Paneer Butter Masala',
      desc: 'Cottage cheese in rich tomato gravy',
      priceMinor: 40000,
      currency: 'INR',
      categoryId: 'cat_mains',
      dietary: 'veg',
      allergens: ['dairy'],
      available: true,
      imageUrl: null,
      badges: [],
      source: 'seed',
      verified: true,
      position: 3,
    },
    {
      id: 'd6',
      name: 'Garlic Naan',
      desc: 'Freshly baked with garlic butter',
      priceMinor: 4500,
      currency: 'INR',
      categoryId: 'cat_mains',
      dietary: 'veg',
      allergens: ['gluten', 'dairy'],
      available: true,
      imageUrl: null,
      badges: ['Shareable'],
      source: 'seed',
      verified: true,
      position: 4,
    },
    {
      id: 'd7',
      name: 'Gulab Jamun',
      desc: 'Warm milk-solid dumplings in syrup',
      priceMinor: 14000,
      currency: 'INR',
      categoryId: 'cat_desserts',
      dietary: 'veg',
      allergens: ['dairy'],
      available: true,
      imageUrl: null,
      badges: [],
      source: 'seed',
      verified: true,
      position: 1,
    },
    {
      id: 'd8',
      name: 'Masala Chai',
      desc: 'Spiced tea, served hot',
      priceMinor: 3500,
      currency: 'INR',
      categoryId: 'cat_desserts',
      dietary: 'veg',
      allergens: ['dairy'],
      available: true,
      imageUrl: null,
      badges: [],
      source: 'seed',
      verified: true,
      position: 2,
    },
    {
      id: 'd9',
      name: 'Veg Biryani',
      desc: 'Basmati rice with mixed vegetables',
      priceMinor: 34000,
      currency: 'INR',
      categoryId: 'cat_mains',
      dietary: 'veg',
      allergens: [],
      available: true,
      imageUrl: null,
      badges: [],
      source: 'seed',
      verified: true,
      position: 5,
    },
  ];

  // local mode: stable identity mirrors the dish id
  dishes.forEach((d) => {
    d.venueDishId = `vd_${d.id}`;
  });

  const menu: MenuVersion = {
    id: 'menu_kora_v1',
    venueId: venue.id,
    version: 1,
    status: 'published',
    publishedAt: new Date().toISOString(),
    staleAt: null,
    categories,
    dishes,
  };

  return {
    venues: [venue],
    menus: { [menu.id]: menu },
  };
}

export const repo = new LocalStorageRepo();

export type {
  Venue,
  MenuVersion,
  Dish,
  DishLog,
  Profile,
  SeedData,
  MenuCategory,
  VerificationCounts,
  VerificationVote,
  VisitedVenue,
  ReportInput,
  LogVisibility,
};
export { createSeedData };
