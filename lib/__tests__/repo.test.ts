import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LocalStorageRepo, createSeedData } from '../repo';

// Mock localStorage since tests run in node
const store: Record<string, string> = {};
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = v; },
  removeItem: (k: string) => { delete store[k]; },
  clear: () => { Object.keys(store).forEach((k) => delete store[k]); },
} as unknown as Storage);
vi.stubGlobal('window', { localStorage } as unknown as Window & typeof globalThis);

describe('LocalStorageRepo', () => {
  let repo: LocalStorageRepo;

  beforeEach(() => {
    repo = new LocalStorageRepo();
    repo.reset();
  });

  it('lists active venues', async () => {
    const venues = await repo.listVenues();
    expect(venues.length).toBeGreaterThan(0);
    expect(venues.every((v) => v.status === 'active')).toBe(true);
  });

  it('gets venue by slug', async () => {
    const v = await repo.getVenue('kora-bistro');
    expect(v?.name).toBe('Kora Bistro');
    expect(await repo.getVenue('nope')).toBeNull();
  });

  it('gets published menu with dishes', async () => {
    const menu = await repo.getPublishedMenu('venue_kora');
    expect(menu?.status).toBe('published');
    expect(menu?.dishes.length).toBe(9);
  });

  it('persists and retrieves dish logs across instances', async () => {
    const userId = 'u1';
    await repo.upsertDishLog(userId, {
      venueId: 'venue_kora',
      dishId: 'd1',
      rating: 5,
      tags: ['Must Reorder'],
      note: 'Great',
      source: 'manual',
    });

    const logs = await repo.listDishLogs(userId, 'venue_kora');
    expect(logs.length).toBe(1);
    expect(logs[0].rating).toBe(5);
    expect(logs[0].tags).toEqual(['Must Reorder']);
    expect(logs[0].note).toBe('Great');

    // New repo instance reads same storage
    const repo2 = new LocalStorageRepo();
    const got = await repo2.getDishLog(userId, 'd1');
    expect(got?.rating).toBe(5);
  });

  it('upsert updates existing log instead of duplicating', async () => {
    const userId = 'u1';
    await repo.upsertDishLog(userId, {
      venueId: 'venue_kora',
      dishId: 'd1',
      rating: 3,
      tags: [],
      note: 'a',
      source: 'manual',
    });
    await repo.upsertDishLog(userId, {
      venueId: 'venue_kora',
      dishId: 'd1',
      rating: 5,
      tags: ['Too Spicy'],
      note: 'b',
      source: 'manual',
    });
    const logs = await repo.listDishLogs(userId, 'venue_kora');
    expect(logs.length).toBe(1);
    expect(logs[0].rating).toBe(5);
    expect(logs[0].tags).toEqual(['Too Spicy']);
  });

  it('deleteDishLog removes the log', async () => {
    const userId = 'u1';
    await repo.upsertDishLog(userId, {
      venueId: 'venue_kora',
      dishId: 'd1',
      rating: 4,
      tags: [],
      note: '',
      source: 'manual',
    });
    await repo.deleteDishLog(userId, 'd1');
    expect(await repo.getDishLog(userId, 'd1')).toBeNull();
  });

  it('listDishLogs filters by venue', async () => {
    await repo.upsertDishLog('u1', { venueId: 'venue_kora', dishId: 'd1', rating: 4, tags: [], note: '', source: 'manual' });
    const logs = await repo.listDishLogs('u1', 'other_venue');
    expect(logs.length).toBe(0);
  });

  it('profile upsert and get', async () => {
    const p = await repo.upsertProfile('u1', { displayName: 'RK' });
    expect(p.displayName).toBe('RK');
    const got = await repo.getProfile('u1');
    expect(got?.displayName).toBe('RK');
    expect(await repo.getProfile('nope')).toBeNull();
  });

  it('seed data is deterministic', async () => {
    const seed = createSeedData();
    const menu = Object.values(seed.menus).find((m) => m.status === 'published')!;
    expect(menu.dishes.length).toBe(9);
    expect(seed.venues.length).toBe(1);
    expect(seed.venues[0].slug).toBe('kora-bistro');
  });
});
