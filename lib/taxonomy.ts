export interface TaxonomyOption {
  slug: string;
  label: string;
}

/** Mirrors the SQL seeds in migration 0013 (check-taxonomy.mjs asserts parity). */
export const VENUE_KINDS: TaxonomyOption[] = [
  { slug: 'restaurant', label: 'Restaurant' },
  { slug: 'cafe', label: 'Café' },
  { slug: 'bakery', label: 'Bakery' },
  { slug: 'dessert_shop', label: 'Dessert shop' },
  { slug: 'bar', label: 'Bar' },
  { slug: 'pub', label: 'Pub' },
  { slug: 'street_food', label: 'Street food' },
  { slug: 'food_truck', label: 'Food truck' },
  { slug: 'cloud_kitchen', label: 'Cloud kitchen' },
  { slug: 'canteen', label: 'Canteen' },
  { slug: 'food_court', label: 'Food court' },
  { slug: 'other', label: 'Other' },
];

export const CUISINES: TaxonomyOption[] = [
  { slug: 'north_indian', label: 'North Indian' },
  { slug: 'south_indian', label: 'South Indian' },
  { slug: 'indian', label: 'Indian' },
  { slug: 'chinese', label: 'Chinese' },
  { slug: 'italian', label: 'Italian' },
  { slug: 'continental', label: 'Continental' },
  { slug: 'pan_asian', label: 'Pan-Asian' },
  { slug: 'middle_eastern', label: 'Middle Eastern' },
  { slug: 'mexican', label: 'Mexican' },
  { slug: 'american', label: 'American' },
  { slug: 'desserts_bakes', label: 'Desserts & bakes' },
  { slug: 'beverages', label: 'Beverages' },
  { slug: 'other', label: 'Other' },
];

export const DISH_CATEGORIES: TaxonomyOption[] = [
  { slug: 'starters', label: 'Starters' },
  { slug: 'soups', label: 'Soups' },
  { slug: 'salads', label: 'Salads' },
  { slug: 'mains', label: 'Main course' },
  { slug: 'breads', label: 'Breads' },
  { slug: 'rice', label: 'Rice & biryani' },
  { slug: 'noodles', label: 'Noodles' },
  { slug: 'sides', label: 'Sides' },
  { slug: 'breakfast', label: 'Breakfast' },
  { slug: 'desserts', label: 'Desserts' },
  { slug: 'beverages', label: 'Beverages' },
  { slug: 'combos', label: 'Combos & thalis' },
  { slug: 'other', label: 'Other' },
];

export const PRICE_BANDS: TaxonomyOption[] = [
  { slug: 'budget', label: '₹' },
  { slug: 'mid', label: '₹₹' },
  { slug: 'premium', label: '₹₹₹' },
];

export const MAX_CUISINES = 3;

function labelOf(list: TaxonomyOption[], slug: string | null | undefined, fallback = ''): string {
  if (!slug) return fallback;
  return list.find((o) => o.slug === slug)?.label ?? slug;
}

export const kindLabel = (slug?: string | null) => labelOf(VENUE_KINDS, slug, 'Restaurant');
export const cuisineLabel = (slug?: string | null) => labelOf(CUISINES, slug);
export const dishCategoryLabel = (slug?: string | null) => labelOf(DISH_CATEGORIES, slug, 'Other');
export const priceBandLabel = (slug?: string | null) => labelOf(PRICE_BANDS, slug);
