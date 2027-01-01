'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { createClient } from '@/lib/supabase/client';
import { ownerApi, ownerErrorMessage, type OwnerReport } from '@/lib/owner';
import { filterReports, reportCounts, type ReportFilter } from '@/lib/owner-view';
import { Card, EmptyState } from '@/components/ui/surface';
import { Chip, Tag } from '@/components/ui/chip';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/sheet';

const TYPE_LABEL: Record<string, string> = {
  price: 'Wrong price',
  discontinued: 'No longer served',
  other: 'Something else',
};

const FILTERS: { id: ReportFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'closed', label: 'Closed' },
];

interface OwnerReportsProps {
  reports: OwnerReport[];
  dishNames: Record<string, string>;
  onToast: (message: string) => void;
}

/** Diner reports inbox: filter chips, resolve with an optional note, dismiss. */
export function OwnerReports({ reports, dishNames, onToast }: OwnerReportsProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReportFilter>('all');
  const [resolving, setResolving] = useState<OwnerReport | null>(null);
  const [note, setNote] = useState('');

  const counts = reportCounts(reports);
  // Open work first inside All, newest first within each group.
  const visible = [...filterReports(reports, filter)].sort(
    (a, b) => Number(b.status === 'open') - Number(a.status === 'open')
  );

  const decide = async (report: OwnerReport, status: 'resolved' | 'dismissed', resolutionNote?: string) => {
    if (busyId) return;
    setBusyId(report.id);
    try {
      await ownerApi.resolveReport(db, report.id, status, resolutionNote);
      onToast(status === 'resolved' ? 'Report resolved' : 'Report dismissed');
      router.refresh();
    } catch (err) {
      onToast(ownerErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-3.5 px-4 py-4">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-ink">Diner reports</h2>
        <p className="mt-0.5 text-[11px] text-ink-muted">
          {counts.open} open · {counts.closed} closed. Reports come from the flag button on a menu
          dish. Resolving never edits the menu for you.
        </p>
      </div>

      <div className="flex items-center gap-1.5">
        {FILTERS.map((option) => (
          <Chip
            key={option.id}
            active={filter === option.id}
            count={counts[option.id]}
            onClick={() => setFilter(option.id)}
          >
            {option.label}
          </Chip>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={filter === 'open' ? 'No open reports' : filter === 'closed' ? 'Nothing closed yet' : 'No reports yet'}
          body="When a diner flags a price or a dish that is no longer served, it lands here."
        />
      ) : (
        <div className="space-y-2.5">
          {visible.map((report) => {
            const isOpen = report.status === 'open';
            const dishName = report.dish_id ? dishNames[report.dish_id] : null;
            return (
              <Card key={report.id} className={isOpen ? 'space-y-2' : 'space-y-1.5 bg-cream'}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink">
                      {TYPE_LABEL[report.type] ?? report.type}
                      {dishName ? ` · ${dishName}` : ''}
                    </p>
                    <p className="mt-0.5 text-[10px] text-ink-muted">
                      {format(new Date(report.created_at), 'd MMM yyyy')}
                    </p>
                  </div>
                  {!isOpen && <Tag tone={report.status === 'resolved' ? 'verified' : 'neutral'}>{report.status}</Tag>}
                </div>

                {report.note && <p className="text-[11px] leading-relaxed text-[#5B4F46]">“{report.note}”</p>}

                {report.resolution_note && (
                  <p className="text-[10px] text-ink-muted">Your note: {report.resolution_note}</p>
                )}

                {isOpen && (
                  <div className="flex gap-2 border-t border-[#F2ECE3] pt-2">
                    <Button
                      size="sm"
                      disabled={busyId === report.id}
                      onClick={() => {
                        setNote('');
                        setResolving(report);
                      }}
                    >
                      Resolve
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busyId === report.id}
                      onClick={() => void decide(report, 'dismissed')}
                    >
                      Dismiss
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Sheet
        open={Boolean(resolving)}
        onClose={() => setResolving(null)}
        label="Resolve report"
      >
        <div className="space-y-4 pt-6">
          <h2 className="text-base font-extrabold tracking-tight text-ink">Resolve this report?</h2>
          <p className="text-xs leading-relaxed text-ink-muted">
            {resolving ? TYPE_LABEL[resolving.type] ?? resolving.type : ''}
            {resolving?.dish_id && dishNames[resolving.dish_id]
              ? ` · ${dishNames[resolving.dish_id]}`
              : ''}
            . Closing a report does not change the menu: edit the draft and publish if something needs
            fixing.
          </p>
          <div>
            <label
              htmlFor="reportNote"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted"
            >
              Note for your records (optional)
            </label>
            <textarea
              id="reportNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="e.g. Confirmed with the kitchen, updating the draft"
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setResolving(null)}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              disabled={Boolean(busyId)}
              onClick={() => {
                const target = resolving;
                setResolving(null);
                if (target) void decide(target, 'resolved', note.trim() || undefined);
              }}
            >
              Mark resolved
            </Button>
          </div>
        </div>
      </Sheet>
    </section>
  );
}
