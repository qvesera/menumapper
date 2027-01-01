import { z } from 'zod';
import type { DishLog } from './repo';

export const EXPORT_VERSION = 1;

export const exportLogSchema = z.object({
  venueId: z.string().min(1),
  venueDishId: z.string().optional(),
  dishId: z.string().nullable().optional(),
  rating: z.number().int().min(1).max(5).nullable(),
  tags: z.array(z.string()).default([]),
  note: z.string().default(''),
  triedAt: z.string(),
  source: z.enum(['manual', 'table', 'import']).default('manual'),
  visibility: z.enum(['private', 'followers', 'public']).default('private'),
  liked: z.boolean().default(false),
});

export const exportPayloadSchema = z.object({
  version: z.literal(EXPORT_VERSION),
  exportedAt: z.string(),
  logs: z.array(exportLogSchema),
});

export type ExportLog = z.infer<typeof exportLogSchema>;
export type ExportPayload = z.infer<typeof exportPayloadSchema>;

export function buildExport(logs: DishLog[], now: Date = new Date()): ExportPayload {
  return {
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    logs: logs.map((l) => ({
      venueId: l.venueId,
      venueDishId: l.venueDishId,
      dishId: l.dishId,
      rating: l.rating,
      tags: l.tags,
      note: l.note,
      triedAt: l.triedAt,
      source: l.source,
      visibility: l.visibility,
      liked: l.liked,
    })),
  };
}

export function parseImport(
  text: string
): { ok: true; payload: ExportPayload } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File is not valid JSON' };
  }
  const parsed = exportPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue ? `${issue.path.join('.') || 'file'}: ${issue.message}` : 'Invalid export file',
    };
  }
  return { ok: true, payload: parsed.data };
}

export interface ImportSummary {
  total: number;
  known: number;
  unknown: number;
}

/** Dry-run: how many imported logs match a dish currently on the menu. */
export function summarizeImport(
  payload: ExportPayload,
  knownVenueDishIds: Set<string>
): ImportSummary {
  const known = payload.logs.filter(
    (l) => Boolean(l.venueDishId) && knownVenueDishIds.has(l.venueDishId as string)
  ).length;
  return { total: payload.logs.length, known, unknown: payload.logs.length - known };
}
