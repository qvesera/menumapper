import type { SupabaseClient } from '@supabase/supabase-js';

export const SCAN_BUCKET = 'scan-images';
export const MAX_SCAN_IMAGES = 5;
export const MAX_SCAN_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export type ScanKind = 'owner_menu' | 'diner_request';
export type ScanStatus = 'queued' | 'processing' | 'needs_review' | 'approved' | 'rejected' | 'failed';

export interface ScanJob {
  id: string;
  venue_id: string | null;
  requested_by: string;
  kind: ScanKind;
  image_paths: string[];
  status: ScanStatus;
  extracted: { items?: { name: string; description?: string; price_minor?: number; dietary?: string }[]; provider?: string } | null;
  confidence: number | null;
  reviewer_id: string | null;
  review_note: string | null;
  created_at: string;
}

/** Client-side upload guard (the bucket enforces type + 5 MB too). */
export function validateScanFile(file: { type: string; size: number }): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return 'Only JPEG, PNG or WebP images are allowed.';
  if (file.size > MAX_SCAN_IMAGE_BYTES) return 'Image is larger than 5 MB.';
  return null;
}

const MESSAGES: Record<string, string> = {
  auth_required: 'Sign in first.',
  venue_not_found: 'Venue not found.',
  not_venue_member: 'Only the venue owner or a manager can do that.',
  invalid_image_path: 'Those images belong to someone else.',
  too_many_images: 'At most 5 images per request.',
  note_or_image_required: 'Add a note or a photo.',
  rate_limited: 'Too many scan requests in the last hour — try again later.',
  invalid_kind: 'Unknown scan kind.',
  invalid_status: 'Unknown scan status.',
  not_allowed: 'You cannot touch that scan job.',
  scan_job_not_found: 'That scan job no longer exists.',
  already_resolved: 'That request was already reviewed.',
  invalid_name: 'Enter the dish name.',
  invalid_price: 'That price looks wrong.',
  invalid_dietary: 'Pick veg or non-veg.',
};

export function scanErrorMessage(err: unknown): string {
  const raw = (err as { message?: string } | null)?.message ?? '';
  const code = Object.keys(MESSAGES).find((k) => raw.includes(k));
  if (code) return MESSAGES[code];
  return raw || 'Something went wrong.';
}

export async function uploadScanImages(
  db: SupabaseClient,
  userId: string,
  files: File[]
): Promise<string[]> {
  const paths: string[] = [];
  for (const file of files.slice(0, MAX_SCAN_IMAGES)) {
    const problem = validateScanFile(file);
    if (problem) throw new Error(problem);
    const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await db.storage.from(SCAN_BUCKET).upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (error) throw new Error(error.message);
    paths.push(path);
  }
  return paths;
}

export async function createScanJob(
  db: SupabaseClient,
  input: { venueId: string; kind: ScanKind; imagePaths: string[]; note?: string }
): Promise<string> {
  const { data, error } = await db.rpc('create_scan_job', {
    p_venue_id: input.venueId,
    p_kind: input.kind,
    p_image_paths: input.imagePaths,
    p_note: input.note ?? null,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

/** Diner types the dish details manually (no OCR involved). */
export async function createDishRequest(
  db: SupabaseClient,
  input: {
    venueId: string;
    name: string;
    priceMinor: number | null;
    dietary: 'veg' | 'nonveg';
    note?: string;
    imagePaths?: string[];
  }
): Promise<string> {
  const { data, error } = await db.rpc('create_dish_request', {
    p_venue_id: input.venueId,
    p_name: input.name,
    p_price_minor: input.priceMinor,
    p_dietary: input.dietary,
    p_note: input.note ?? null,
    p_image_paths: input.imagePaths ?? [],
  });
  if (error) throw new Error(error.message);
  return data as string;
}

/** Runs the configured extraction provider server-side and stores the result. */
export async function processScanJob(jobId: string): Promise<void> {
  const res = await fetch('/api/scan/process', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scanJobId: jobId }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || 'Scan processing failed');
  }
}

export async function resolveScanJob(
  db: SupabaseClient,
  jobId: string,
  status: 'approved' | 'rejected',
  note?: string
): Promise<{ added_to_draft: number }> {
  const { data, error } = await db.rpc('resolve_scan_job', {
    p_scan_job_id: jobId,
    p_status: status,
    p_note: note ?? null,
  });
  if (error) throw new Error(error.message);
  return data as { added_to_draft: number };
}

export async function signedScanUrl(db: SupabaseClient, path: string): Promise<string | null> {
  const { data, error } = await db.storage.from(SCAN_BUCKET).createSignedUrl(path, 120);
  if (error) return null;
  return data?.signedUrl ?? null;
}
