import { describe, it, expect } from 'vitest';
import {
  CUISINES,
  DISH_CATEGORIES,
  MAX_CUISINES,
  PRICE_BANDS,
  VENUE_KINDS,
  cuisineLabel,
  dishCategoryLabel,
  kindLabel,
  priceBandLabel,
} from '../taxonomy';

describe('taxonomy lists', () => {
  it('slugs are unique, snake_case, labels non-empty', () => {
    for (const list of [VENUE_KINDS, CUISINES, DISH_CATEGORIES, PRICE_BANDS]) {
      const slugs = list.map((o) => o.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const o of list) {
        expect(o.slug).toMatch(/^[a-z0-9_]+$/);
        expect(o.label.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('each taxonomy ends with an "other" fallback where expected', () => {
    expect(VENUE_KINDS.some((k) => k.slug === 'other')).toBe(true);
    expect(CUISINES.some((c) => c.slug === 'other')).toBe(true);
    expect(DISH_CATEGORIES.some((c) => c.slug === 'other')).toBe(true);
    expect(DISH_CATEGORIES.some((c) => c.slug === 'starters')).toBe(true);
  });

  it('caps cuisines at 3', () => {
    expect(MAX_CUISINES).toBe(3);
  });
});

describe('labels', () => {
  it('map known slugs to labels', () => {
    expect(kindLabel('cafe')).toBe('Café');
    expect(cuisineLabel('north_indian')).toBe('North Indian');
    expect(dishCategoryLabel('mains')).toBe('Main course');
    expect(priceBandLabel('mid')).toBe('₹₹');
  });

  it('fall back sensibly for unknown/missing slugs', () => {
    expect(kindLabel(null)).toBe('Restaurant');
    expect(dishCategoryLabel(undefined)).toBe('Other');
    expect(priceBandLabel(null)).toBe('');
    expect(cuisineLabel('martian')).toBe('martian');
  });
});
