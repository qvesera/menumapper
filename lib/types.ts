export type Money = number; // integer minor units (paise)
export type LogVisibility = 'private' | 'followers' | 'public';

export type Dietary = 'veg' | 'nonveg';
export type Allergen = 'dairy' | 'gluten' | 'nuts' | 'soy' | 'eggs' | 'shellfish';
export type MenuStatus = 'draft' | 'published' | 'archived';
export type VenueStatus = 'active' | 'closed';
export type VerificationStatus = 'unverified' | 'verified';

/** Community menu-currency vote. */
export type VerificationVote = 'accurate' | 'changed';
export type MenuFreshness = 'unverified' | 'fresh' | 'stale';

export interface VerificationCounts {
  accurateCount: number;
  changedCount: number;
  freshness: MenuFreshness;
}

export interface VisitedVenue {
  venue: Venue;
  triedCount: number;
  lastTriedAt: string;
}

export interface ReportInput {
  venueId: string;
  dishId?: string | null;
  reporterId: string;
  type: 'price' | 'discontinued' | 'other';
  note?: string;
}

export interface Dish {
  id: string;
  name: string;
  desc: string;
  priceMinor: Money;
  currency: string;
  categoryId: string;
  dietary: Dietary;
  allergens: Allergen[];
  available: boolean;
  imageUrl?: string | null;
  position: number;
  badges: string[];
  source: 'seed' | 'venue' | 'scan';
  verified: boolean;
  /** Stable dish identity across menu versions (venue_dishes.id). */
  venueDishId?: string | null;
}

export interface MenuCategory {
  id: string;
  name: string;
  position: number;
}

export interface MenuVersion {
  id: string;
  venueId: string;
  version: number;
  status: MenuStatus;
  publishedAt: string | null;
  staleAt?: string | null;
  categories: MenuCategory[];
  dishes: Dish[];
}

export interface Venue {
  id: string;
  name: string;
  slug: string;
  area: string;
  cuisine: string;
  city?: string;
  kindSlug?: string;
  cuisines?: string[];
  priceBand?: string | null;
  currency: string;
  taxRatePercent: number;
  serviceChargeRatePercent: number;
  status: VenueStatus;
  verificationStatus: VerificationStatus;
  imageUrl?: string | null;
  isSample?: boolean;
}

export interface DishLog {
  id: string;
  userId: string;
  venueId: string;
  /** Legacy per-version dish row id (may lag behind republishes). */
  dishId: string | null;
  /** Stable dish identity (venue_dishes.id) — the key for logs. */
  venueDishId: string;
  rating: number | null;
  tags: string[];
  note: string;
  triedAt: string;
  source: 'manual' | 'table' | 'import';
  visibility: LogVisibility;
  liked: boolean;
}

export interface Profile {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  bio: string;
  city: string;
  isPublic: boolean;
  requireFollowApproval: boolean;
  defaultLogVisibility: LogVisibility;
  createdAt: string;
}

export interface SeedData {
  venues: Venue[];
  menus: Record<string, MenuVersion>;
}

