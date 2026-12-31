export type Money = number; // integer minor units (paise)

export type Dietary = 'veg' | 'nonveg';
export type Allergen = 'dairy' | 'gluten' | 'nuts' | 'soy' | 'eggs' | 'shellfish';
export type MenuStatus = 'draft' | 'published';
export type VenueStatus = 'active' | 'closed';
export type VerificationStatus = 'unverified' | 'verified';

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
  source: 'seed' | 'venue';
  verified: boolean;
}

export interface MenuCategory {
  id: string;
  name: string;
  position: number;
}

export interface MenuVersion {
  id: string;
  menuId: string;
  version: number;
  status: MenuStatus;
  publishedAt: string | null;
  categories: MenuCategory[];
  dishes: Dish[];
}

export interface Venue {
  id: string;
  name: string;
  slug: string;
  area: string;
  cuisine: string;
  currency: string;
  taxRatePercent: number;
  serviceChargeRatePercent: number;
  status: VenueStatus;
  verificationStatus: VerificationStatus;
  imageUrl?: string | null;
}

export interface DishLog {
  id: string;
  userId: string;
  venueId: string;
  dishId: string;
  rating: number | null;
  tags: string[];
  note: string;
  triedAt: string;
  source: 'manual' | 'table';
}

export interface Profile {
  id: string;
  displayName: string;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface SeedData {
  venues: Venue[];
  menus: Record<string, MenuVersion>;
}
