'use client';

import { useMemo, useRef, useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  createScanJob,
  processScanJob,
  scanErrorMessage,
  uploadScanImages,
  validateScanFile,
  MAX_SCAN_IMAGES,
} from '@/lib/scan/client';
import { Sheet } from '@/components/sheet';

interface DinerMissingDishProps {
  venueId: string;
  viewer: { id: string } | null;
  online: boolean;
  onToast: (message: string) => void;
}

/** Diner side of the scan pipeline: report a missing dish with a note + photo.
 *  The request never changes the live menu; the owner reviews it. */
export function DinerMissingDish({ venueId, viewer, online, onToast }: DinerMissingDishProps) {
  const db = useMemo(() => createClient(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const pickFiles = (list: FileList | null) => {
    if (!list) return;
    const next: File[] = [];
    for (const file of Array.from(list)) {
      const problem = validateScanFile(file);
      if (problem) {
        onToast(problem);
        continue;
      }
      next.push(file);
    }
    setFiles(next.slice(0, MAX_SCAN_IMAGES));
  };

  const submit = async () => {
    if (!viewer) {
      onToast('Sign in to request a missing dish');
      return;
    }
    if (!online) {
      onToast('Offline — requests need a connection');
      return;
    }
    if (!note.trim() && files.length === 0) {
      onToast('Add a note or a photo');
      return;
    }
    setBusy(true);
    try {
      const imagePaths = files.length > 0 ? await uploadScanImages(db, viewer.id, files) : [];
      const jobId = await createScanJob(db, {
        venueId,
        kind: 'diner_request',
        imagePaths,
        note: note.trim(),
      });
      // Best-effort extraction; the owner can review with or without OCR.
      await processScanJob(jobId).catch(() => {});
      setOpen(false);
      setNote('');
      setFiles([]);
      onToast('Sent to the venue owner for review');
    } catch (err) {
      onToast(scanErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="px-4 pb-4">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full rounded-xl border border-dashed border-[#C85A32] py-2.5 text-[11px] font-bold text-[#8C4A32] flex items-center justify-center gap-1.5"
        >
          <UtensilsCrossed className="w-3.5 h-3.5" /> Missing a dish on this menu?
        </button>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} label="Request a missing dish">
        <div className="pt-6 space-y-4">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#231B16]">
              Request a missing dish
            </h2>
            <p className="text-[11px] text-[#6E6259] mt-1">
              Goes to the venue owner for review. The menu stays unchanged until they publish.
            </p>
          </div>

          <div>
            <label
              htmlFor="missingDishNote"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
            >
              What is missing?
            </label>
            <textarea
              id="missingDishNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="Dish name, price, where it is on the menu…"
              className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
            />
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full rounded-xl border border-[#EBE4DA] bg-white py-2.5 text-[11px] font-bold text-[#231B16]"
            >
              {files.length > 0 ? `${files.length} photo${files.length === 1 ? '' : 's'} attached` : 'Attach a photo (optional)'}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              multiple
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
              onChange={(e) => {
                pickFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <p className="text-[10px] text-[#6E6259]">JPEG/PNG/WebP, up to 5 MB each, {MAX_SCAN_IMAGES} max.</p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-60"
          >
            {busy ? 'Sending…' : 'Send to owner'}
          </button>
        </div>
      </Sheet>
    </>
  );
}
