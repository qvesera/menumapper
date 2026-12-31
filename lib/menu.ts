import type { Dish, MenuCategory, MenuVersion } from './repo';

export type Dietary = Dish['dietary'];
export type Allergen = Dish['allergens'][number];

export interface DishBadge {
  label: string;
}

export interface QuickTag {
  id: string;
  label: string;
  color: string;
}

export const QUICK_TAGS: QuickTag[] = [
  { id: 'must-reorder', label: 'Must Reorder', color: 'bg-[#F5EFE6] text-[#785E45]' },
  { id: 'great-value', label: 'Great Value', color: 'bg-[#F5EFE6] text-[#785E45]' },
  { id: 'too-spicy', label: 'Too Spicy', color: 'bg-[#F9EBE4] text-[#B34B26]' },
  { id: 'ask-mild', label: 'Ask Mild', color: 'bg-[#F9EBE4] text-[#B34B26]' },
  { id: 'skip-next-time', label: 'Skip Next Time', color: 'bg-[#F9EBE4] text-[#B34B26]' },
  { id: 'shareable', label: 'Shareable', color: 'bg-[#F5EFE6] text-[#785E45]' },
];

export const TABLE_PEOPLE = ['You', 'Aarav', 'Meera'];

export const DEFAULT_MENU: MenuVersion = {
  id: 'menu_seed_1',
  menuId: 'venue_kora',
  version: 1,
  status: 'published',
  publishedAt: new Date().toISOString(),
  categories: [
    { id: 'cat_starters', name: 'Starters', position: 1 },
    { id: 'cat_mains', name: 'Mains', position: 2 },
    { id: 'cat_desserts', name: 'Desserts', position: 3 },
  ],
  dishes: [],
};

export const SAMPLE_VENUE = {
  id: 'venue_kora',
  name: 'Kora Bistro',
  slug: 'kora-bistro',
  area: 'Pune, Maharashtra',
  cuisine: 'Indian',
  currency: 'INR',
  taxRatePercent: 5,
  serviceChargeRatePercent: 0,
  status: 'active' as const,
  verificationStatus: 'unverified' as const,
};

export type { Dish, MenuCategory };
