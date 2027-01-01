'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  resolveScanJob,
  scanErrorMessage,
  signedScanUrl,
  type ScanJob,
} from '@/lib/scan/client';
import { cn } from '@/components/ui/utils';

const STATUS_LABEL: Record<string, string> = {
  queued: 'Queued',
  processing: 'Processing',
  needs_review: 'Needs review',
  approved: 'Approved',
  rejected: 'Rejected',
  failed: 'No text extracted',
};

interface OwnerScansProps {
  jobs: ScanJob[];
  onToast: (message: string) => void;
}

export function OwnerScans({ jobs, onToast }: OwnerScansProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busyId, setBusyId] = useState<string | null>(null);

  const openPhoto = async (path: string) => {
    const url = await signedScanUrl(db, path);
    if (!url) {
      onToast('Could not open the photo');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const decide = async (job: ScanJob, status: 'approved' | 'rejected') => {
    if (busyId) return;
    setBusyId(job.id);
    try {
      const res = await resolveScanJob(db, job.id, status);
      if (status === 'approved' && res.added_to_draft > 0) {
        onToast(`Added ${res.added_to_draft} dish${res.added_to_draft === 1 ? '' : 'es'} to the draft`);
      } else {
        onToast(status === 'approved' ? 'Approved' : 'Rejected');
      }
      router.refresh();
    } catch (err) {
      onToast(scanErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="px-4 py-6 space-y-4">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight">Scans &amp; requests</h2>
        <p className="text-[11px] text-[#6E6259]">
          Owner menu scans and diner “missing dish” requests. Approving adds items to your draft, 
          nothing changes for diners until you publish.
        </p>
      </div>

      {jobs.length === 0 && (
        <p className="rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] px-4 py-3 text-xs text-[#6E6259]">
          Nothing queued yet.
        </p>
      )}

      {jobs.map((job) => {
        const items = job.extracted?.items ?? [];
        const pending = ['queued', 'processing', 'needs_review', 'failed'].includes(job.status);
        return (
          <div key={job.id} className="rounded-xl border border-[#EBE4DA] bg-white p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
                {job.kind === 'owner_menu' ? 'Menu scan' : 'Missing dish'}
              </span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[9px] font-bold uppercase',
                  job.status === 'approved' && 'bg-[#E7F3EA] text-[#1E7E45]',
                  job.status === 'rejected' && 'bg-[#F5EFE6] text-[#785E45]',
                  (job.status === 'needs_review' || job.status === 'failed') && 'bg-[#F9EBE4] text-[#A64422]',
                  (job.status === 'queued' || job.status === 'processing') && 'bg-[#FAF7F2] text-[#6E6259]'
                )}
              >
                {STATUS_LABEL[job.status] ?? job.status}
              </span>
            </div>

            {job.review_note && <p className="text-[11px] text-[#5B4F46]">“{job.review_note}”</p>}

            <p className="text-[10px] text-[#6E6259]">
              {new Date(job.created_at).toLocaleString()} · {job.image_paths.length} photo
              {job.image_paths.length === 1 ? '' : 's'}
              {job.extracted?.provider ? ` · OCR: ${job.extracted.provider}` : ''}
            </p>

            {items.length > 0 && (
              <ul className="ml-4 list-disc text-[11px] text-[#231B16] space-y-0.5">
                {items.slice(0, 8).map((item, idx) => (
                  <li key={idx}>{item.name}</li>
                ))}
                {items.length > 8 && <li>+{items.length - 8} more</li>}
              </ul>
            )}

            {job.image_paths.length > 0 && (
              <button
                type="button"
                onClick={() => void openPhoto(job.image_paths[0])}
                className="text-[10px] font-bold text-[#8C4A32] underline"
              >
                View photo
              </button>
            )}

            {pending ? (
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyId === job.id}
                  onClick={() => void decide(job, 'approved')}
                  className="rounded-lg bg-[#C85A32] px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-50"
                >
                  {items.length > 0 ? 'Approve → add to draft' : 'Approve'}
                </button>
                <button
                  type="button"
                  disabled={busyId === job.id}
                  onClick={() => void decide(job, 'rejected')}
                  className="rounded-lg border border-[#EBE4DA] bg-white px-3 py-1.5 text-[10px] font-bold text-[#231B16] disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            ) : (
              <p className="text-[10px] text-[#6E6259]">
                {job.status === 'approved' ? 'Approved' : 'Rejected'}
                {job.review_note ? ` · ${job.review_note}` : ''}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}
