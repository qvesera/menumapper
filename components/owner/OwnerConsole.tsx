'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Store } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { DraftCategory, DraftDish, OwnerReport, OwnerStats } from '@/lib/owner';
import { freshnessLabel } from '@/lib/verification';
import { Toast } from '@/components/toast';
import { OwnerMenuEditor } from '@/components/owner/OwnerMenuEditor';
import { OwnerReports } from '@/components/owner/OwnerReports';
import { OwnerScans } from '@/components/owner/OwnerScans';
import {
  createScanJob,
  processScanJob,
  scanErrorMessage,
  uploadScanImages,
  validateScanFile,
  type ScanJob,
} from '@/lib/scan/client';
import { cn } from '@/components/ui/utils';

type Tab = 'overview' | 'menu' | 'reports' | 'scans';

interface OwnerConsoleProps {
  venue: { id: string; name: string; slug: string; area: string };
  role: string;
  stats: OwnerStats | null;
  draft: { versionId: string; categories: DraftCategory[]; dishes: DraftDish[] } | null;
  reports: OwnerReport[];
  dishNames: Record<string, string>;
  scanJobs: ScanJob[];
  viewerId: string;
  publishedVersion: { version: number; dishes: number; publishedAt: string | null } | null;
}

export function OwnerConsole({
  venue,
  role,
  stats,
  draft,
  reports,
  dishNames,
  scanJobs,
  viewerId,
  publishedVersion,
}: OwnerConsoleProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<Tab>('overview');
  const [toast, setToast] = useState<string | null>(null);
  const [scanNote, setScanNote] = useState('');
  const [scanFiles, setScanFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const showToast = useCallback((message: string) => setToast(message), []);
  const openReports = reports.filter((r) => r.status === 'open').length;
  const pendingScans = scanJobs.filter((j) =>
    ['queued', 'processing', 'needs_review', 'failed'].includes(j.status)
  ).length;
  const verification = stats?.verification ?? {
    accurate: 0,
    changed: 0,
    freshness: 'unverified' as const,
  };

  const requestScan = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const imagePaths = scanFiles.length > 0 ? await uploadScanImages(db, viewerId, scanFiles) : [];
      const jobId = await createScanJob(db, {
        venueId: venue.id,
        kind: 'owner_menu',
        imagePaths,
        note: scanNote.trim(),
      });
      await processScanJob(jobId).catch(() => {});
      setScanNote('');
      setScanFiles([]);
      showToast('Scan queued — review it in the Scans tab');
      router.refresh();
    } catch (err) {
      showToast(scanErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const cards: { label: string; value: string | number; tone?: 'warn' }[] = [
    { label: 'Published dishes', value: stats?.published_dishes ?? 0 },
    { label: 'Draft dishes', value: draft ? draft.dishes.length : '—' },
    { label: 'Open reports', value: openReports, tone: openReports > 0 ? 'warn' : undefined },
    { label: 'Open tables', value: stats?.open_tables ?? 0 },
    { label: 'Pending scans', value: stats?.pending_scans ?? 0 },
  ];

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <header className="flex items-center gap-2 px-4 py-3 border-b border-[#EBE4DA] bg-[#FAF7F2]">
        <Link href="/owner" className="flex items-center gap-1 text-[#6E6259]" aria-label="Back to owner console">
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <Store className="w-4 h-4 text-[#C85A32]" />
        <span className="flex-1 text-[12px] font-extrabold tracking-tight text-[#231B16] truncate">
          {venue.name}
        </span>
        <span className="rounded-full bg-[#F9EBE4] text-[#A64422] px-2 py-0.5 text-[10px] font-bold uppercase">
          {role}
        </span>
      </header>

      <nav className="flex border-b border-[#EBE4DA] bg-[#FAF7F2]">
        {(
          [
            ['overview', 'Overview'],
            ['menu', `Menu${draft ? ' •' : ''}`],
            ['reports', `Reports${openReports > 0 ? ` (${openReports})` : ''}`],
            ['scans', `Scans${pendingScans > 0 ? ` (${pendingScans})` : ''}`],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => setTab(id)}
            className={cn(
              'flex-1 px-3 py-3 text-xs font-bold tracking-tight transition',
              tab === id
                ? 'text-[#C85A32] border-b-2 border-[#C85A32] bg-[#F9EBE4]'
                : 'text-[#6E6259] border-b-2 border-transparent'
            )}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className="flex-1 overflow-y-auto pb-24">
        {tab === 'overview' && (
          <section className="px-4 py-6 space-y-5">
            <div className="grid grid-cols-2 gap-3">
              {cards.map((c) => (
                <div key={c.label} className="rounded-xl bg-white border border-[#EBE4DA] px-4 py-3">
                  <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E6259]">
                    {c.label}
                  </h3>
                  <p
                    className={cn(
                      'mt-1 text-base font-extrabold',
                      c.tone === 'warn' ? 'text-[#B83227]' : 'text-[#231B16]'
                    )}
                  >
                    {c.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-white border border-[#EBE4DA] p-4 space-y-2">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E6259]">
                Menu freshness
              </h3>
              <p className="text-xs font-bold text-[#231B16]">
                {freshnessLabel(verification.freshness, {
                  accurateCount: verification.accurate,
                  changedCount: verification.changed,
                })}
              </p>
              <p className="text-[10px] text-[#6E6259]">
                {verification.accurate} accurate · {verification.changed} changed
                {stats?.stale ? ' · flagged stale by diners — republish to clear' : ''}
              </p>
            </div>

            <div className="rounded-xl bg-white border border-[#EBE4DA] p-4 space-y-2">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E6259]">
                Published menu
              </h3>
              {publishedVersion ? (
                <p className="text-xs text-[#231B16]">
                  Version {publishedVersion.version} · {publishedVersion.dishes} dishes
                  {publishedVersion.publishedAt
                    ? ` · published ${new Date(publishedVersion.publishedAt).toLocaleDateString()}`
                    : ''}
                </p>
              ) : (
                <p className="text-xs text-[#6E6259]">Nothing published yet.</p>
              )}
            </div>

            <div className="rounded-xl bg-white border border-[#EBE4DA] p-4 space-y-3">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E6259]">
                Scan intake
              </h3>
              <p className="text-[11px] text-[#6E6259]">
                Queue a menu scan for this venue. The OCR pipeline ships in Phase 5 — this records the request.
              </p>
              <textarea
                value={scanNote}
                onChange={(e) => setScanNote(e.target.value)}
                rows={2}
                maxLength={300}
                placeholder="e.g. New printed menu from this week"
                className="w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
              />
              <label className="inline-block">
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
                        showToast(problem);
                        continue;
                      }
                      next.push(file);
                    }
                    setScanFiles(next.slice(0, 5));
                    e.target.value = '';
                  }}
                />
                <span className="inline-block cursor-pointer rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-[11px] font-bold text-[#231B16] hover:bg-[#FAF7F2]">
                  {scanFiles.length > 0
                    ? `${scanFiles.length} photo${scanFiles.length === 1 ? '' : 's'} attached`
                    : 'Attach menu photos (optional)'}
                </span>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void requestScan()}
                className="rounded-xl bg-[#C85A32] px-4 py-2.5 text-[11px] font-bold text-white disabled:opacity-60"
              >
                Queue scan request
              </button>
            </div>
          </section>
        )}

        {tab === 'menu' && (
          <OwnerMenuEditor venueId={venue.id} draft={draft} onToast={showToast} />
        )}

        {tab === 'reports' && (
          <OwnerReports reports={reports} dishNames={dishNames} onToast={showToast} />
        )}

        {tab === 'scans' && <OwnerScans jobs={scanJobs} onToast={showToast} />}
      </main>

      <Toast open={toast !== null} message={toast ?? ''} onClose={() => setToast(null)} />
    </div>
  );
}
