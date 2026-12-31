import type { Dish } from './repo';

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

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}
