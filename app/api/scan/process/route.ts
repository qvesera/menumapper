import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getProvider } from '@/lib/scan/provider';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Runs the configured scan provider against a queued job and stores the
 * result. Uses the caller's session, so storage/RLS rules apply; the job
 * always lands in review — nothing here touches the published menu.
 */
export async function POST(request: Request) {
  let scanJobId: unknown;
  try {
    ({ scanJobId } = (await request.json()) as { scanJobId?: unknown });
  } catch {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }
  if (typeof scanJobId !== 'string' || !UUID_RE.test(scanJobId)) {
    return NextResponse.json({ error: 'invalid_scan_job_id' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ error: 'auth_required' }, { status: 401 });
  }

  const { data: job, error: jobError } = await supabase
    .from('scan_jobs')
    .select('id, kind, image_paths, review_note, status')
    .eq('id', scanJobId)
    .maybeSingle();
  if (jobError || !job) {
    return NextResponse.json({ error: 'scan_job_not_found' }, { status: 404 });
  }

  const provider = getProvider();
  let status: 'needs_review' | 'failed' = 'needs_review';
  let items: unknown[] = [];
  let confidence: number | null = null;

  try {
    if (provider.name !== 'manual' && (job.image_paths as string[])?.length) {
      const images: { dataUrl: string }[] = [];
      for (const path of job.image_paths as string[]) {
        const { data: blob, error: dlError } = await supabase.storage
          .from('scan-images')
          .download(path);
        if (dlError || !blob) continue;
        const buffer = Buffer.from(await blob.arrayBuffer());
        images.push({ dataUrl: `data:${blob.type || 'image/jpeg'};base64,${buffer.toString('base64')}` });
      }
      if (images.length > 0) {
        const extraction = await provider.extract({ images, note: job.review_note });
        items = extraction.items;
        confidence = extraction.confidence;
      }
    }
  } catch {
    status = 'failed';
  }

  const { data: result, error: submitError } = await supabase.rpc('submit_scan_result', {
    p_scan_job_id: scanJobId,
    p_extracted: { items, provider: provider.name },
    p_confidence: confidence,
    p_status: status,
  });
  if (submitError) {
    return NextResponse.json({ error: submitError.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, provider: provider.name, result });
}
