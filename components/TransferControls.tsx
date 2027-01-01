'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Upload } from 'lucide-react';
import type { Dish, DishLog } from '@/lib/repo';
import { buildExport, parseImport, summarizeImport, type ExportPayload, type ImportSummary } from '@/lib/transfer';
import { createClient } from '@/lib/supabase/client';
import { SupabaseRepo } from '@/lib/supabase-repo';

interface TransferControlsProps {
  dishes: Dish[];
  dishLogs: Map<string, DishLog>;
  viewerId: string;
  online: boolean;
  onToast: (message: string) => void;
}

export function TransferControls({ dishes, dishLogs, viewerId, online, onToast }: TransferControlsProps) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ payload: ExportPayload; summary: ImportSummary } | null>(null);
  const [busy, setBusy] = useState(false);

  const knownIds = new Set(
    dishes.map((d) => d.venueDishId).filter((v): v is string => Boolean(v))
  );

  const handleExport = () => {
    const logs = Array.from(dishLogs.values());
    const payload = buildExport(logs);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dishlog-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Exported ${logs.length} log${logs.length === 1 ? '' : 's'}`);
  };

  const handleFile = async (file: File) => {
    const text = await file.text();
    const result = parseImport(text);
    if (!result.ok) {
      onToast(result.error);
      return;
    }
    setPending({
      payload: result.payload,
      summary: summarizeImport(result.payload, knownIds),
    });
  };

  const applyImport = async () => {
    if (!pending || busy) return;
    setBusy(true);
    const repo = new SupabaseRepo(createClient());
    let applied = 0;
    try {
      for (const log of pending.payload.logs) {
        if (!log.venueDishId || !knownIds.has(log.venueDishId)) continue;
        await repo.upsertDishLog(viewerId, {
          venueId: log.venueId,
          venueDishId: log.venueDishId,
          dishId: log.dishId ?? null,
          rating: log.rating,
          tags: log.tags,
          note: log.note,
          source: 'import',
        });
        applied += 1;
      }
      onToast(`Imported ${applied} log${applied === 1 ? '' : 's'}`);
      setPending(null);
      router.refresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
        Your data
      </h3>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleExport}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#EBE4DA] bg-white py-2.5 text-[11px] font-bold text-[#231B16] hover:bg-[#FAF7F2]"
        >
          <Download className="w-3.5 h-3.5" /> Export JSON
        </button>
        <button
          type="button"
          disabled={!online}
          onClick={() => fileRef.current?.click()}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#EBE4DA] bg-white py-2.5 text-[11px] font-bold text-[#231B16] hover:bg-[#FAF7F2] disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5" /> Import JSON
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleFile(file);
        }}
      />

      {pending && (
        <div className="rounded-xl border border-[#EBE4DA] bg-[#FAF7F2] p-3 space-y-2">
          <p className="text-[11px] font-semibold text-[#231B16]">
            Found {pending.summary.total} log{pending.summary.total === 1 ? '' : 's'}.
            {pending.summary.unknown > 0 &&
              ` ${pending.summary.unknown} reference dishes not on this menu and will be skipped.`}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || pending.summary.known === 0 || !online}
              onClick={applyImport}
              className="flex-1 rounded-xl bg-[#C85A32] py-2.5 text-[11px] font-bold text-white disabled:opacity-50"
            >
              {busy ? 'Importing…' : `Import ${pending.summary.known} log${pending.summary.known === 1 ? '' : 's'}`}
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              className="rounded-xl border border-[#EBE4DA] bg-white px-3 py-2.5 text-[11px] font-bold text-[#231B16]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
