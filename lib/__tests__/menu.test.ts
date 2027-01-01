import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MENU_FILTER,
  averageRating,
  filterMenu,
  menuChipCounts,
} from '@/lib/dish-filter';
import { formatMenuPrice } from '@/lib/split';
import { createSeedData, type DishLog } from '@/lib/repo';

const seed = createSeedData();
const menu = Object.values(seed.menus).find((m) => m.status === 'published')!;
const dishes = menu.dishes;

function log(partial: Partial<DishLog> & { id: string }): DishLog {
  return {
    userId: 'u1',
    venueId: 'v1',
    dishId: partial.id,
    venueDishId: `vd_${partial.id}`,
    rating: null,
    tags: [],
    note: '',
    triedAt: '2026-12-01T10:00:00Z',
    source: 'manual',
    visibility: 'private',
    liked: false,
    ...partial,
  };
}

const logs = new Map<string, DishLog>([
  ['d1', log({ id: 'd1', rating: 5, tags: ['Must Reorder'], note: 'great char' })],
  ['d3', log({ id: 'd3', rating: 3, note: 'too creamy' })],
]);

describe('filterMenu', () => {
  it('filters by tried, untried and top rated chips', () => {
    expect(filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, chip: 'tried' }).map((d) => d.id)).toEqual([
      'd1',
      'd3',
    ]);
    expect(
      filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, chip: 'untried' }).some((d) => d.id === 'd1')
    ).toBe(false);
    expect(filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, chip: 'top' }).map((d) => d.id)).toEqual([
      'd1',
    ]);
  });

  it('filters veg and non-veg', () => {
    const veg = filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, chip: 'veg' });
    const nonveg = filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, chip: 'nonveg' });
    expect(veg.every((d) => d.dietary === 'veg')).toBe(true);
    expect(nonveg.every((d) => d.dietary === 'nonveg')).toBe(true);
    expect(veg.length + nonveg.length).toBe(dishes.length);
  });

  it('searches name, tags and notes', () => {
    expect(filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, query: 'must reorder' }).map((d) => d.id)).toEqual([
      'd1',
    ]);
    expect(filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, query: 'creamy' }).map((d) => d.id)).toEqual([
      'd3',
    ]);
    expect(filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, query: 'paneer' }).length).toBeGreaterThan(0);
  });

  it('sorts by my rating and price', () => {
    const byRating = filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, sort: 'rating' });
    expect(byRating[0].id).toBe('d1');
    expect(byRating[1].id).toBe('d3');
    const cheap = filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, sort: 'price_asc' });
    const prices = cheap.map((d) => d.priceMinor);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const dear = filterMenu(dishes, logs, { ...DEFAULT_MENU_FILTER, sort: 'price_desc' });
    expect(dear[0].priceMinor).toBeGreaterThanOrEqual(dear[dear.length - 1].priceMinor);
  });
});

describe('menu stats', () => {
  it('counts chips', () => {
    expect(menuChipCounts(dishes, logs)).toEqual({
      all: 9,
      tried: 2,
      untried: 7,
      top: 1,
      veg: 7,
      nonveg: 2,
    });
  });

  it('averages the viewer ratings', () => {
    expect(averageRating(dishes, logs)).toBe(4);
    expect(averageRating(dishes, new Map())).toBeNull();
  });

  it('formats menu prices without a zero tail', () => {
    expect(formatMenuPrice(32000)).toBe('₹320');
    expect(formatMenuPrice(32050)).toBe('₹320.50');
  });
});
