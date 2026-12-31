import { describe, it, expect } from 'vitest';
import {
  splitTotal,
  splitItem,
  computeBillBreakdown,
  computeGst,
  toMinorUnits,
  formatInr,
} from '../split';
import {
  filterAndSortDishes,
  groupByCategory,
  computeProgress,
  DEFAULT_FILTER,
} from '../dish-filter';
import { createSeedData } from '../repo';

const seed = createSeedData();
const menu = Object.values(seed.menus).find((m) => m.status === 'published')!;
const dishes = menu.dishes;
const categories = menu.categories;

describe('currency', () => {
  it('toMinorUnits rounds half-up', () => {
    expect(toMinorUnits(10.005)).toBe(1001);
    expect(toMinorUnits(10.004)).toBe(1000);
  });
  it('formatInr shows 2 decimals', () => {
    expect(formatInr(12345)).toBe('₹123.45');
    expect(formatInr(100)).toBe('₹1.00');
  });
});

describe('splitTotal', () => {
  it('sums exactly to total', () => {
    const out = splitTotal(1000, 3);
    expect(out.length).toBe(3);
    expect(out.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(out).toEqual([334, 333, 333]);
  });
  it('handles remainder zero', () => {
    expect(splitTotal(100, 4)).toEqual([25, 25, 25, 25]);
  });
  it('returns [] for zero people', () => {
    expect(splitTotal(100, 0)).toEqual([]);
  });
});

describe('computeBillBreakdown', () => {
  it('per-person totals reconcile to grand total', () => {
    const items = [
      { id: 'i1', subtotalMinor: 30000, sharerIds: ['a', 'b'] },
      { id: 'i2', subtotalMinor: 70000, sharerIds: ['a', 'b', 'c'] },
    ];
    const bill = computeBillBreakdown(items);
    const sum = bill.perPerson.reduce((a, b) => a + b.totalMinor, 0);
    expect(sum).toBe(bill.grandTotalMinor);
    expect(bill.taxMinor).toBe(5000);
    expect(bill.subtotalMinor).toBe(100000);
  });
  it('single payer falls back', () => {
    const bill = computeBillBreakdown([{ id: 'i1', subtotalMinor: 10000, sharerIds: [] }]);
    expect(bill.perPerson.length).toBe(1);
    expect(bill.perPerson[0].totalMinor).toBe(10500);
  });
  it('computeGst rounds to minor units', () => {
    expect(computeGst(10000)).toBe(500);
    expect(computeGst(3333)).toBe(167);
  });
  it('allocates service charge and custom tax across members', () => {
    const bill = computeBillBreakdown(
      [
        { id: 'i1', subtotalMinor: 78000, sharerIds: ['host'] },
        { id: 'i2', subtotalMinor: 14000, sharerIds: ['host', 'guest'] },
      ],
      { taxRatePercent: 5, serviceChargeRatePercent: 10 }
    );
    // subtotal 92000 -> tax 4600, service 9200
    expect(bill.subtotalMinor).toBe(92000);
    expect(bill.taxMinor).toBe(4600);
    expect(bill.serviceMinor).toBe(9200);
    expect(bill.grandTotalMinor).toBe(105800);
    const sum = bill.perPerson.reduce((a, b) => a + b.totalMinor, 0);
    expect(sum).toBe(bill.grandTotalMinor);
    const host = bill.perPerson.find((p) => p.personId === 'host')!;
    expect(host.itemsMinor).toBe(85000);
    // fees follow item share: 13800 * 85000 / 92000 = 12750
    expect(host.feesMinor).toBe(12750);
  });
  it('reconciles odd amounts to the paisa', () => {
    const items = [
      { id: 'i1', subtotalMinor: 3333, sharerIds: ['a', 'b', 'c'] },
      { id: 'i2', subtotalMinor: 1, sharerIds: ['a', 'b'] },
      { id: 'i3', subtotalMinor: 999, sharerIds: ['c'] },
    ];
    const bill = computeBillBreakdown(items, { taxRatePercent: 5, serviceChargeRatePercent: 5 });
    const sum = bill.perPerson.reduce((a, b) => a + b.totalMinor, 0);
    expect(sum).toBe(bill.grandTotalMinor);
    expect(bill.subtotalMinor).toBe(4333);
  });
});

describe('filterAndSortDishes', () => {
  it('filters by query and status', () => {
    const out = filterAndSortDishes(dishes, {
      ...DEFAULT_FILTER,
      query: 'paneer',
      status: 'all',
      categoryId: null,
      dietary: 'all',
    });
    expect(out.every((d) => d.name.toLowerCase().includes('paneer'))).toBe(true);
  });
  it('sorts by name desc', () => {
    const out = filterAndSortDishes(dishes, {
      ...DEFAULT_FILTER,
      sortKey: 'name',
      sortDir: 'desc',
    });
    const names = out.map((d) => d.name);
    expect(names).toEqual([...names].sort().reverse());
  });
  it('groups by category', () => {
    const grouped = groupByCategory(dishes, categories);
    expect(grouped.length).toBeGreaterThan(0);
    const allIds = grouped.flatMap((g) => g.dishes.map((d) => d.id));
    expect(allIds.length).toBe(dishes.length);
  });
  it('computeProgress percent', () => {
    const tried = new Set(['d1', 'd2']);
    expect(computeProgress(dishes, tried).percent).toBe(22); // 2/9 = 22
  });
});
