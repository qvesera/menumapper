import { describe, expect, it } from 'vitest';
import {
  attentionItems,
  draftSummary,
  filterReports,
  groupScans,
  reportCounts,
} from '@/lib/owner-view';
import type { OwnerReport } from '@/lib/owner';
import type { ScanJob } from '@/lib/scan/client';

const baseAttention = {
  openReports: 0,
  pendingScans: 0,
  hasDraft: false,
  draftDishes: 0,
  hasPublished: true,
  publishedDishes: 9,
  stale: false,
};

describe('attentionItems', () => {
  it('is empty when nothing is waiting', () => {
    expect(attentionItems(baseAttention)).toEqual([]);
  });

  it('lists reports, scans, stale flag and draft, each pointing at its tab', () => {
    const items = attentionItems({
      ...baseAttention,
      openReports: 2,
      pendingScans: 1,
      hasDraft: true,
      draftDishes: 10,
      stale: true,
    });
    expect(items.map((item) => item.id)).toEqual(['reports', 'scans', 'stale', 'draft']);
    expect(items.map((item) => item.tab)).toEqual(['reports', 'scans', 'menu', 'menu']);
    expect(items[0].title).toBe('2 diner reports waiting');
    expect(items[1].title).toBe('1 scan needs review');
    expect(items[3].detail).toContain('10 dishes');
  });

  it('asks for a first menu when nothing is published or drafted', () => {
    const items = attentionItems({ ...baseAttention, hasPublished: false, publishedDishes: 0 });
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('start');
  });
});

describe('reports', () => {
  const report = (id: string, status: OwnerReport['status']): OwnerReport => ({
    id,
    dish_id: null,
    type: 'price',
    note: '',
    status,
    created_at: '2027-01-01T10:00:00Z',
    resolved_at: null,
    resolution_note: null,
  });
  const reports = [report('a', 'open'), report('b', 'resolved'), report('c', 'dismissed'), report('d', 'open')];

  it('counts and filters open and closed', () => {
    expect(reportCounts(reports)).toEqual({ all: 4, open: 2, closed: 2 });
    expect(filterReports(reports, 'open').map((r) => r.id)).toEqual(['a', 'd']);
    expect(filterReports(reports, 'closed').map((r) => r.id)).toEqual(['b', 'c']);
    expect(filterReports(reports, 'all')).toHaveLength(4);
  });
});

describe('scans', () => {
  const job = (id: string, status: ScanJob['status']): ScanJob => ({
    id,
    venue_id: 'v1',
    requested_by: 'u1',
    kind: 'owner_menu',
    image_paths: [],
    status,
    extracted: null,
    confidence: null,
    reviewer_id: null,
    review_note: null,
    created_at: '2027-01-01T10:00:00Z',
  });

  it('splits pending work from history', () => {
    const groups = groupScans([
      job('a', 'needs_review'),
      job('b', 'approved'),
      job('c', 'failed'),
      job('d', 'rejected'),
      job('e', 'queued'),
    ]);
    expect(groups.pending.map((j) => j.id)).toEqual(['a', 'c', 'e']);
    expect(groups.history.map((j) => j.id)).toEqual(['b', 'd']);
  });
});

describe('draftSummary', () => {
  it('returns null without a draft and counts uncategorised dishes', () => {
    expect(draftSummary(null)).toBeNull();
    const summary = draftSummary({
      categories: [{ id: 'c1' }],
      dishes: [
        { category_id: 'c1', available: true },
        { category_id: null, available: true },
        { category_id: 'gone', available: false },
      ],
    });
    expect(summary).toEqual({ categories: 1, dishes: 3, available: 2, uncategorised: 2 });
  });
});

import { swapWithNeighbour } from '@/lib/owner-view';

describe('swapWithNeighbour', () => {
  const items = [
    { id: 'a', position: 1 },
    { id: 'b', position: 2 },
    { id: 'c', position: 3 },
  ];

  it('swaps the positions of adjacent rows', () => {
    expect(swapWithNeighbour(items, 1, -1)).toEqual({
      first: { id: 'b', position: 1 },
      second: { id: 'a', position: 2 },
    });
    expect(swapWithNeighbour(items, 0, 1)).toEqual({
      first: { id: 'a', position: 2 },
      second: { id: 'b', position: 1 },
    });
  });

  it('refuses to move past the ends', () => {
    expect(swapWithNeighbour(items, 0, -1)).toBeNull();
    expect(swapWithNeighbour(items, 2, 1)).toBeNull();
  });

  it('breaks ties so the pair still changes order', () => {
    const tied = [
      { id: 'a', position: 1 },
      { id: 'b', position: 1 },
    ];
    expect(swapWithNeighbour(tied, 0, 1)).toEqual({
      first: { id: 'a', position: 2 },
      second: { id: 'b', position: 1 },
    });
  });
});
