import { describe, expect, it } from 'vitest';
import { previewEqualSplit, previewPerItemSplit } from '@/lib/split';

describe('split mode previews', () => {
  it('equal split reconciles to the total', () => {
    const rows = previewEqualSplit(['a', 'b', 'c'], 10000, 500);
    expect(rows).toHaveLength(3);
    expect(rows.reduce((sum, r) => sum + r.totalMinor, 0)).toBe(10500);
    expect(rows.every((r) => r.totalMinor === 3500)).toBe(true);
  });

  it('per item split bills each payer and shares fees equally', () => {
    const rows = previewPerItemSplit(
      ['you', 'aarav', 'meera'],
      [
        { id: 'i1', subtotalMinor: 5000, payerId: 'you' },
        { id: 'i2', subtotalMinor: 3000, payerId: 'aarav' },
      ],
      400
    );
    const by = Object.fromEntries(rows.map((r) => [r.personId, r]));
    expect(by.you.itemsMinor).toBe(5000);
    expect(by.aarav.itemsMinor).toBe(3000);
    expect(by.meera.itemsMinor).toBe(0);
    expect(rows.reduce((sum, r) => sum + r.totalMinor, 0)).toBe(8400);
    // fees 400 across 3 -> 134, 133, 133 in some order, never lost
    expect(rows.reduce((sum, r) => sum + r.feesMinor, 0)).toBe(400);
  });

  it('handles empty member lists', () => {
    expect(previewEqualSplit([], 1000, 100)).toEqual([]);
    expect(previewPerItemSplit([], [], 100)).toEqual([]);
  });
});
