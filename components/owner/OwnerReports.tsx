'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ownerApi, ownerErrorMessage, type OwnerReport } from '@/lib/owner';

const TYPE_LABEL: Record<string, string> = {
  price: 'Wrong price',
  discontinued: 'No longer served',
  other: 'Something else',
};

interface OwnerReportsProps {
  reports: OwnerReport[];
  dishNames: Record<string, string>;
  onToast: (message: string) => void;
}

export function OwnerReports({ reports, dishNames, onToast }: OwnerReportsProps) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [busyId, setBusyId] = useState<string | null>(null);

  const resolve = async (report: OwnerReport, status: 'resolved' | 'dismissed') => {
    if (busyId) return;
    setBusyId(report.id);
    try {
      await ownerApi.resolveReport(db, report.id, status);
      onToast(status === 'resolved' ? 'Report resolved' : 'Report dismissed');
      router.refresh();
    } catch (err) {
      onToast(ownerErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const open = reports.filter((r) => r.status === 'open');
  const closed = reports.filter((r) => r.status !== 'open');

  return (
    <section className="px-4 py-6 space-y-5">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight">Diner reports</h2>
        <p className="text-[11px] text-[#6E6259]">
          Flags raised from the menu. Resolving never edits the menu for you.
        </p>
      </div>

      {reports.length === 0 && (
        <p className="rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] px-4 py-3 text-xs text-[#6E6259]">
          No reports yet.
        </p>
      )}

      {open.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
            Open ({open.length})
          </h3>
          {open.map((r) => (
            <div key={r.id} className="rounded-xl border border-[#EBE4DA] bg-white p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#231B16]">
                  {TYPE_LABEL[r.type] ?? r.type}
                  {r.dish_id ? ` · ${dishNames[r.dish_id] ?? 'dish'}` : ''}
                </span>
                <span className="text-[10px] text-[#6E6259]">
                  {new Date(r.created_at).toLocaleDateString()}
                </span>
              </div>
              {r.note && <p className="text-[11px] text-[#5B4F46]">“{r.note}”</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void resolve(r, 'resolved')}
                  className="rounded-lg bg-[#C85A32] px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-50"
                >
                  Mark resolved
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void resolve(r, 'dismissed')}
                  className="rounded-lg border border-[#EBE4DA] bg-white px-3 py-1.5 text-[10px] font-bold text-[#231B16] disabled:opacity-50"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {closed.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
            Closed ({closed.length})
          </h3>
          {closed.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-[#EBE4DA] bg-[#FAF7F2] p-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#231B16]">
                  {TYPE_LABEL[r.type] ?? r.type}
                  {r.dish_id ? ` · ${dishNames[r.dish_id] ?? 'dish'}` : ''}
                </span>
                <span className="rounded-full bg-[#F5EFE6] text-[#785E45] px-2 py-0.5 text-[9px] font-bold uppercase">
                  {r.status}
                </span>
              </div>
              {r.resolution_note && <p className="text-[10px] text-[#6E6259]">Note: {r.resolution_note}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
