'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { Camera, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  createScanJob,
  processScanJob,
  resolveScanJob,
  scanErrorMessage,
  signedScanUrl,
  uploadScanImages,
  validateScanFile,
  MAX_SCAN_IMAGES,
  type ScanJob,
} from '@/lib/scan/client';
import { groupScans } from '@/lib/owner-view';
import { formatMenuPrice } from '@/lib/split';
import { Card, EmptyState } from '@/components/ui/surface';
import { Tag, type TagTone } from '@/components/ui/chip';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/sheet';

const STATUS: Record<string, { label: string; tone: TagTone }> = {
  queued: { label: 'Queued', tone: 'neutral' },
  processing: { label: 'Processing', tone: 'neutral' },
  needs_review: { label: 'Needs review', tone: 'accent' },
  failed: { label: 'No text extracted', tone: 'accent' },
  approved: { label: 'Approved', tone: 'verified' },
  rejected: { label: 'Rejected', tone: 'neutral' },
};

interface OwnerScansProps {
  jobs: ScanJob[];
  venueId: string;
  viewerId: string;
  onToast: (message: string) => void;
}

/** Scans inbox: request a scan, review extracted dishes, approve into the draft. */
export function OwnerScans({ jobs, venueId, viewerId, onToast }: OwnerScansProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [approving, setApproving] = useState<ScanJob | null>(null);

  const { pending, history } = groupScans(jobs);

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

  const requestScan = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const imagePaths = files.length > 0 ? await uploadScanImages(db, viewerId, files) : [];
      const jobId = await createScanJob(db, {
        venueId,
        kind: 'owner_menu',
        imagePaths,
        note: note.trim(),
      });
      await processScanJob(jobId).catch(() => {});
      setNote('');
      setFiles([]);
      setRequestOpen(false);
      onToast('Scan queued: review it below');
      router.refresh();
    } catch (err) {
      onToast(scanErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const renderCard = (job: ScanJob, isPending: boolean) => {
    const items = job.extracted?.items ?? [];
    const status = STATUS[job.status] ?? { label: job.status, tone: 'neutral' as TagTone };
    return (
      <Card key={job.id} className={isPending ? 'space-y-2' : 'space-y-1.5 bg-cream'}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold text-ink">
              {job.kind === 'owner_menu' ? 'Menu scan' : 'Missing dish request'}
            </p>
            <p className="mt-0.5 text-[10px] text-ink-muted">
              {format(new Date(job.created_at), 'd MMM, HH:mm')}
              {job.image_paths.length > 0
                ? ` · ${job.image_paths.length} photo${job.image_paths.length === 1 ? '' : 's'}`
                : ''}
              {job.extracted?.provider && job.extracted.provider !== 'seed'
                ? ` · OCR: ${job.extracted.provider}`
                : ''}
            </p>
          </div>
          <Tag tone={status.tone}>{status.label}</Tag>
        </div>

        {job.review_note && <p className="text-[11px] text-[#5B4F46]">“{job.review_note}”</p>}

        {items.length > 0 && (
          <ul className="space-y-1 rounded-xl border border-line bg-white px-3 py-2">
            {items.slice(0, 5).map((item, index) => (
              <li key={index} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-semibold text-ink">{item.name}</span>
                {typeof item.price_minor === 'number' && (
                  <span className="shrink-0 tabular-nums text-ink-muted">
                    {formatMenuPrice(item.price_minor)}
                  </span>
                )}
              </li>
            ))}
            {items.length > 5 && (
              <li className="text-[10px] text-ink-muted">+{items.length - 5} more</li>
            )}
          </ul>
        )}

        {job.image_paths.length > 0 && (
          <Button size="sm" variant="secondary" onClick={() => void openPhoto(job.image_paths[0])}>
            <Camera className="h-3.5 w-3.5" aria-hidden="true" /> View photo
          </Button>
        )}

        {isPending ? (
          <div className="flex gap-2 border-t border-[#F2ECE3] pt-2">
            <Button
              size="sm"
              disabled={busyId === job.id}
              onClick={() => {
                if (items.length > 0) setApproving(job);
                else void decide(job, 'approved');
              }}
            >
              {items.length > 0 ? 'Approve and add to draft' : 'Approve'}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busyId === job.id}
              onClick={() => void decide(job, 'rejected')}
            >
              Reject
            </Button>
          </div>
        ) : null}
      </Card>
    );
  };

  return (
    <section className="space-y-3.5 px-4 py-4">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-ink">Scans</h2>
        <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
          Scan a printed menu or review missing-dish requests from diners. Approving adds items to
          your draft, and nothing changes for diners until you publish.
        </p>
      </div>

      <Button className="w-full" onClick={() => setRequestOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden="true" /> Request a scan
      </Button>

      <div className="space-y-2.5">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
          Needs review ({pending.length})
        </h3>
        {pending.length === 0 ? (
          <p className="text-[11px] text-ink-muted">Nothing waiting for review.</p>
        ) : (
          pending.map((job) => renderCard(job, true))
        )}
      </div>

      {history.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
            History ({history.length})
          </h3>
          {history.map((job) => renderCard(job, false))}
        </div>
      )}

      {jobs.length === 0 && (
        <EmptyState
          title="No scans yet"
          body="Request a scan with a photo of your printed menu, or wait for diners to suggest missing dishes."
        />
      )}

      <Sheet open={requestOpen} onClose={() => setRequestOpen(false)} label="Request a scan">
        <form className="space-y-3 pt-6" onSubmit={requestScan}>
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-ink">Request a menu scan</h2>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Attach up to {MAX_SCAN_IMAGES} photos of the printed menu or specials board. Extracted
              dishes land here for review, then go to your draft.
            </p>
          </div>
          <div>
            <label htmlFor="scanNote" className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              What are we looking at? (optional)
            </label>
            <textarea
              id="scanNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="e.g. New printed menu from this week"
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>
          <label className="block">
            <span className="sr-only">Attach menu photos</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={(e) => {
                const next: File[] = [];
                for (const file of Array.from(e.target.files ?? [])) {
                  const problem = validateScanFile(file);
                  if (problem) {
                    onToast(problem);
                    continue;
                  }
                  next.push(file);
                }
                setFiles(next.slice(0, MAX_SCAN_IMAGES));
                e.target.value = '';
              }}
            />
            <span className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-accent py-2.5 text-[11px] font-bold text-[#8C4A32]">
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              {files.length > 0
                ? `${files.length} photo${files.length === 1 ? '' : 's'} attached`
                : 'Attach menu photos (optional)'}
            </span>
          </label>
          <p className="text-[10px] text-ink-muted">
            JPEG, PNG or WebP, up to 5 MB each, {MAX_SCAN_IMAGES} max.
          </p>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Queuing…' : 'Queue scan'}
          </Button>
        </form>
      </Sheet>

      <Sheet
        open={Boolean(approving)}
        onClose={() => setApproving(null)}
        label="Approve scan"
      >
        <div className="space-y-4 pt-6">
          <h2 className="text-base font-extrabold tracking-tight text-ink">
            Add these dishes to your draft?
          </h2>
          <ul className="space-y-1 rounded-xl border border-line bg-cream px-3 py-2">
            {(approving?.extracted?.items ?? []).map((item, index) => (
              <li key={index} className="text-[11px] font-semibold text-ink">
                {item.name}
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-muted">
            They go to the draft menu. Diners do not see them until you publish.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setApproving(null)}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              disabled={Boolean(busyId)}
              onClick={() => {
                const target = approving;
                setApproving(null);
                if (target) void decide(target, 'approved');
              }}
            >
              Approve
            </Button>
          </div>
        </div>
      </Sheet>
    </section>
  );
}
