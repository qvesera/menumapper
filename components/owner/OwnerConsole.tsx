'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import type { DraftCategory, DraftDish, OwnerReport, OwnerStats } from '@/lib/owner';
import type { ScanJob } from '@/lib/scan/client';
import { freshnessLabel } from '@/lib/verification';
import { attentionItems, type OwnerTab } from '@/lib/owner-view';
import { Toast } from '@/components/toast';
import { OwnerMenuEditor } from '@/components/owner/OwnerMenuEditor';
import { OwnerReports } from '@/components/owner/OwnerReports';
import { OwnerScans } from '@/components/owner/OwnerScans';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { Card, StatCard } from '@/components/ui/surface';
import { Tag } from '@/components/ui/chip';
import { Button, buttonClass } from '@/components/ui/button';
import { SegmentedControl, type Segment } from '@/components/ui/segmented-control';

const TAB_SEGMENTS: Segment<OwnerTab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'menu', label: 'Menu' },
  { id: 'reports', label: 'Reports' },
  { id: 'scans', label: 'Scans' },
];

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

/** Owner workspace: attention-first overview plus menu, reports and scans tabs. */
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
  const [tab, setTab] = useState<OwnerTab>('overview');
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((message: string) => setToast(message), []);

  const openReports = reports.filter((report) => report.status === 'open').length;
  const pendingScans = scanJobs.filter((job) =>
    ['queued', 'processing', 'needs_review', 'failed'].includes(job.status)
  ).length;
  const verification = stats?.verification ?? {
    accurate: 0,
    changed: 0,
    freshness: 'unverified' as const,
  };
  const dinerChecks = verification.accurate + verification.changed;
  const publishedDishes = publishedVersion?.dishes ?? stats?.published_dishes ?? 0;
  const attention = attentionItems({
    openReports,
    pendingScans,
    hasDraft: Boolean(draft),
    draftDishes: draft?.dishes.length ?? 0,
    hasPublished: Boolean(publishedVersion),
    publishedDishes,
    stale: Boolean(stats?.stale),
  });

  return (
    <AppShell
      nav={false}
      header={
        <AppBar
          backHref="/owner"
          backLabel="Back to owner console"
          title={venue.name}
          right={<Tag tone="accent">{role}</Tag>}
        />
      }
    >
      <div className="px-4 pt-4">
        <SegmentedControl
          value={tab}
          segments={TAB_SEGMENTS.map((segment) => ({
            ...segment,
            count:
              segment.id === 'reports' && openReports > 0
                ? openReports
                : segment.id === 'scans' && pendingScans > 0
                  ? pendingScans
                  : segment.id === 'menu' && draft
                    ? '•'
                    : undefined,
          }))}
          onChange={setTab}
          label="Owner views"
        />
      </div>

      <main>
        {tab === 'overview' && (
          <section className="space-y-3.5 px-4 py-4">
            {attention.length === 0 ? (
              <Card className="space-y-1">
                <p className="text-sm font-bold text-ink">Nothing needs your attention</p>
                <p className="text-[11px] leading-relaxed text-ink-muted">
                  Your menu is live, no diner reports are waiting and no scans need review.
                </p>
              </Card>
            ) : (
              <Card className="space-y-2.5">
                <h2 className="text-sm font-bold text-ink">Needs attention</h2>
                {attention.map((item) => (
                  <div key={item.id} className="rounded-xl border border-line bg-cream p-3">
                    <div className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className={
                          item.tone === 'warn'
                            ? 'mt-1 h-2 w-2 shrink-0 rounded-full bg-accent'
                            : 'mt-1 h-2 w-2 shrink-0 rounded-full bg-[#C9BDB0]'
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-ink">{item.title}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 pl-4">
                      <Button
                        size="sm"
                        variant={item.tone === 'warn' ? 'primary' : 'secondary'}
                        onClick={() => setTab(item.tab)}
                      >
                        {item.action}
                      </Button>
                    </div>
                  </div>
                ))}
              </Card>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <StatCard label="Published dishes" value={publishedDishes} className="text-left" />
              <StatCard
                label="Draft dishes"
                value={draft ? draft.dishes.length : 'None'}
                tone={draft ? 'accent' : 'ink'}
                className="text-left"
              />
              <StatCard label="Diner checks" value={dinerChecks} className="text-left" />
              <StatCard label="Open tables" value={stats?.open_tables ?? 0} className="text-left" />
            </div>

            <Card className="space-y-2">
              <h2 className="text-sm font-bold text-ink">Live for diners</h2>
              {publishedVersion ? (
                <p className="text-xs text-ink">
                  Version {publishedVersion.version} · {publishedVersion.dishes} dishes
                  {publishedVersion.publishedAt
                    ? ` · published ${format(new Date(publishedVersion.publishedAt), 'd MMM yyyy')}`
                    : ''}
                </p>
              ) : (
                <p className="text-xs text-ink-muted">Nothing published yet.</p>
              )}
              <p className="text-[11px] text-ink-muted">
                {freshnessLabel(verification.freshness, {
                  accurateCount: verification.accurate,
                  changedCount: verification.changed,
                })}
                {` · ${verification.accurate} accurate, ${verification.changed} changed`}
                {stats?.stale ? ' · flagged out of date by diners' : ''}
              </p>
              <div className="pt-1">
                <Link href={`/venue/${venue.slug}`} className={buttonClass('secondary', 'sm')}>
                  View public page
                </Link>
              </div>
            </Card>
          </section>
        )}

        {tab === 'menu' && (
          <OwnerMenuEditor
            venueId={venue.id}
            venueSlug={venue.slug}
            draft={draft}
            publishedVersion={publishedVersion}
            onToast={showToast}
          />
        )}

        {tab === 'reports' && (
          <OwnerReports reports={reports} dishNames={dishNames} onToast={showToast} />
        )}

        {tab === 'scans' && (
          <OwnerScans jobs={scanJobs} venueId={venue.id} viewerId={viewerId} onToast={showToast} />
        )}
      </main>

      <Toast open={toast !== null} message={toast ?? ''} onClose={() => setToast(null)} />
    </AppShell>
  );
}
