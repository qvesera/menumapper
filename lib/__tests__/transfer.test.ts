import { describe, it, expect } from 'vitest';
import { buildExport, parseImport, summarizeImport } from '../transfer';
import type { DishLog } from '../repo';

const log: DishLog = {
  id: 'log_1',
  userId: 'u1',
  venueId: 'v1',
  dishId: 'd1',
  venueDishId: 'vd1',
  rating: 4,
  tags: ['Must Reorder'],
  note: 'good',
  triedAt: '2026-12-01T10:00:00.000Z',
  source: 'manual',
  visibility: 'public',
  liked: true,
};

describe('transfer round-trip', () => {
  it('exports then parses back the same logs', () => {
    const payload = buildExport([log], new Date('2026-12-31T00:00:00.000Z'));
    expect(payload.version).toBe(1);
    expect(payload.logs).toHaveLength(1);

    const parsed = parseImport(JSON.stringify(payload));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.logs[0].dishId).toBe('d1');
      expect(parsed.payload.logs[0].rating).toBe(4);
    }
  });

  it('rejects non-JSON and malformed payloads', () => {
    const notJson = parseImport('nope');
    expect(notJson.ok).toBe(false);

    const badShape = parseImport(JSON.stringify({ version: 1, exportedAt: 'x', logs: [{}] }));
    expect(badShape.ok).toBe(false);

    const badVersion = parseImport(
      JSON.stringify({ version: 2, exportedAt: 'x', logs: [] })
    );
    expect(badVersion.ok).toBe(false);
  });

  it('drops nothing on parse for optional fields', () => {
    const parsed = parseImport(
      JSON.stringify({
        version: 1,
        exportedAt: 'x',
        logs: [{ venueId: 'v1', dishId: 'd1', rating: null, triedAt: 'now' }],
      })
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.logs[0].tags).toEqual([]);
      expect(parsed.payload.logs[0].note).toBe('');
      expect(parsed.payload.logs[0].source).toBe('manual');
      expect(parsed.payload.logs[0].visibility).toBe('private');
      expect(parsed.payload.logs[0].liked).toBe(false);
    }
  });

  it('summarizes known vs unknown dishes', () => {
    const payload = buildExport([log, { ...log, venueDishId: 'vd_gone' }]);
    const summary = summarizeImport(payload, new Set(['vd1']));
    expect(summary).toEqual({ total: 2, known: 1, unknown: 1 });
  });
});
