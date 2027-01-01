import type { Dish, DishLog } from './repo';

export type SortKey = 'name' | 'price' | 'position';
export type SortDir = 'asc' | 'desc';
export type FilterStatus = 'all' | 'available' | 'unavailable' | 'veg' | 'nonveg';

export interface DishFilter {
  query: string;
  status: FilterStatus;
  categoryId: string | null;
  dietary: 'all' | 'veg' | 'nonveg';
  sortKey: SortKey;
  sortDir: SortDir;
}

export const DEFAULT_FILTER: DishFilter = {
  query: '',
  status: 'all',
  categoryId: null,
  dietary: 'all',
  sortKey: 'position',
  sortDir: 'asc',
};

export function filterAndSortDishes(dishes: Dish[], filter: DishFilter): Dish[] {
  const q = filter.query.toLowerCase().trim();
  const result = dishes.filter((d) => {
    if (q && !d.name.toLowerCase().includes(q) && !d.desc.toLowerCase().includes(q)) {
      return false;
    }
    if (filter.status === 'available' && !d.available) return false;
    if (filter.status === 'unavailable' && d.available) return false;
    if (filter.status === 'veg' && d.dietary !== 'veg') return false;
    if (filter.status === 'nonveg' && d.dietary !== 'nonveg') return false;
    if (filter.categoryId && d.categoryId !== filter.categoryId) return false;
    if (filter.dietary === 'veg' && d.dietary !== 'veg') return false;
    if (filter.dietary === 'nonveg' && d.dietary !== 'nonveg') return false;
    return true;
  });

  return [...result].sort((a, b) => {
    let cmp = 0;
    if (filter.sortKey === 'name') {
      cmp = a.name.localeCompare(b.name);
    } else if (filter.sortKey === 'price') {
      cmp = a.priceMinor - b.priceMinor;
    } else {
      cmp = a.position - b.position;
    }
    return filter.sortDir === 'desc' ? -cmp : cmp;
  });
}

export function groupByCategory(dishes: Dish[], categories: { id: string; name: string }[]) {
  const byCat = new Map<string, Dish[]>();
  dishes.forEach((d) => {
    const arr = byCat.get(d.categoryId) ?? [];
    arr.push(d);
    byCat.set(d.categoryId, arr);
  });
  return categories
    .map((cat) => ({ category: cat, dishes: byCat.get(cat.id) ?? [] }))
    .filter(({ dishes }) => dishes.length > 0);
}

export function computeProgress(dishes: Dish[], triedIds: Set<string>) {
  const total = dishes.length;
  const tried = dishes.filter((d) => triedIds.has(d.id)).length;
  return { total, tried, percent: total === 0 ? 0 : Math.round((tried / total) * 100) };
}

/** POC menu chips: All, Tried, To Try, 4 stars and up, Veg, Non-Veg. */
export type MenuChip = 'all' | 'tried' | 'untried' | 'top' | 'veg' | 'nonveg';
export type MenuSort = 'menu' | 'rating' | 'price_asc' | 'price_desc';

export interface MenuFilter {
  chip: MenuChip;
  sort: MenuSort;
  query: string;
}

export const DEFAULT_MENU_FILTER: MenuFilter = { chip: 'all', sort: 'menu', query: '' };

export interface MenuChipCounts {
  all: number;
  tried: number;
  untried: number;
  top: number;
  veg: number;
  nonveg: number;
}

export function menuChipCounts(
  dishes: Dish[],
  logs: Map<string, DishLog>
): MenuChipCounts {
  let tried = 0;
  let top = 0;
  let veg = 0;
  let nonveg = 0;
  for (const dish of dishes) {
    const log = logs.get(dish.id);
    if (log) tried += 1;
    if ((log?.rating ?? 0) >= 4) top += 1;
    if (dish.dietary === 'veg') veg += 1;
    else nonveg += 1;
  }
  return { all: dishes.length, tried, untried: dishes.length - tried, top, veg, nonveg };
}

/** POC menu filtering: chips + free text over name, description, tags and note. */
export function filterMenu(
  dishes: Dish[],
  logs: Map<string, DishLog>,
  filter: MenuFilter
): Dish[] {
  const q = filter.query.trim().toLowerCase();
  const out = dishes.filter((dish) => {
    const log = logs.get(dish.id);
    if (filter.chip === 'tried' && !log) return false;
    if (filter.chip === 'untried' && log) return false;
    if (filter.chip === 'top' && (log?.rating ?? 0) < 4) return false;
    if (filter.chip === 'veg' && dish.dietary !== 'veg') return false;
    if (filter.chip === 'nonveg' && dish.dietary !== 'nonveg') return false;
    if (!q) return true;
    const hay = [dish.name, dish.desc, ...(log?.tags ?? []), log?.note ?? ''].join(' ').toLowerCase();
    return hay.includes(q);
  });

  const ratingOf = (dish: Dish) => logs.get(dish.id)?.rating ?? 0;
  if (filter.sort === 'rating') {
    return [...out].sort((a, b) => ratingOf(b) - ratingOf(a) || a.position - b.position);
  }
  if (filter.sort === 'price_asc') {
    return [...out].sort((a, b) => a.priceMinor - b.priceMinor || a.position - b.position);
  }
  if (filter.sort === 'price_desc') {
    return [...out].sort((a, b) => b.priceMinor - a.priceMinor || a.position - b.position);
  }
  return [...out].sort((a, b) => a.position - b.position);
}

/** Average of the viewer's 1-5 ratings on this menu, one decimal, or null. */
export function averageRating(dishes: Dish[], logs: Map<string, DishLog>): number | null {
  const ratings = dishes
    .map((dish) => logs.get(dish.id)?.rating)
    .filter((rating): rating is number => typeof rating === 'number' && rating > 0);
  if (ratings.length === 0) return null;
  const mean = ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
  return Math.round(mean * 10) / 10;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}
