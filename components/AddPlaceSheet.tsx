'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { ownerApi, ownerErrorMessage } from '@/lib/owner';
import { CUISINES, MAX_CUISINES, PRICE_BANDS, VENUE_KINDS } from '@/lib/taxonomy';
import { cn } from '@/components/ui/utils';
import { Sheet } from '@/components/sheet';

/** Any signed-in user can add a place. They become its owner, so the owner
 *  console can build and publish the menu for it. */
export function AddPlaceSheet({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const db = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [kind, setKind] = useState('restaurant');
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([]);
  const [priceBand, setPriceBand] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleCuisine = (slug: string) => {
    setSelectedCuisines((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= MAX_CUISINES) return prev;
      return [...prev, slug];
    });
  };

  if (!signedIn) {
    return (
      <Link
        href="/login?next=/venues"
        className="block w-full rounded-xl border border-dashed border-[#C85A32] py-2.5 text-center text-[11px] font-bold text-[#8C4A32]"
      >
        Sign in to add a place
      </Link>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError('Enter a name (2–80 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const venue = await ownerApi.createVenue(db, {
        name: cleanName,
        area: area.trim(),
        city: city.trim(),
        kind,
        cuisines: selectedCuisines,
        priceBand: priceBand || null,
      });
      setOpen(false);
      // New place: open its page so you can suggest the first dish.
      router.push(`/venue/${venue.slug}`);
    } catch (err) {
      setError(ownerErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-xl border border-dashed border-[#C85A32] py-2.5 text-[11px] font-bold text-[#8C4A32] flex items-center justify-center gap-1.5"
      >
        <Plus className="w-3.5 h-3.5" /> Add a place
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} label="Add a place">
        <form onSubmit={submit} className="pt-6 space-y-4">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#231B16]">Add a place</h2>
            <p className="text-[11px] text-[#6E6259] mt-1">
              Anyone can add a place. Ownership claim &amp; verification ships in a later phase —
              for now diners add dishes and other diners confirm them.
            </p>
          </div>

          <div>
            <label
              htmlFor="placeName"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
            >
              Name
            </label>
            <input
              id="placeName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
              placeholder="e.g. Malaka Spice"
              className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label
                htmlFor="placeArea"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
              >
                Area (optional)
              </label>
              <input
                id="placeArea"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                maxLength={80}
                placeholder="Koregaon Park"
                className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
              />
            </div>
            <div className="w-32">
              <label
                htmlFor="placeCity"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
              >
                City
              </label>
              <input
                id="placeCity"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={80}
                placeholder="Pune"
                className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="placeKind"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]"
            >
              Type of place
            </label>
            <select
              id="placeKind"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="mt-2 w-full rounded-xl border border-[#EBE4DA] bg-white px-3 py-2 text-sm text-[#231B16] focus:outline-none focus:ring-2 focus:ring-[#C85A32]"
            >
              {VENUE_KINDS.map((k) => (
                <option key={k.slug} value={k.slug}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
              Cuisines (up to {MAX_CUISINES})
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CUISINES.map((c) => {
                const active = selectedCuisines.includes(c.slug);
                const full = !active && selectedCuisines.length >= MAX_CUISINES;
                return (
                  <button
                    key={c.slug}
                    type="button"
                    aria-pressed={active}
                    disabled={full}
                    onClick={() => toggleCuisine(c.slug)}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-[11px] font-semibold transition',
                      active
                        ? 'bg-[#C85A32] text-white border-[#C85A32]'
                        : 'bg-white text-[#6E6259] border-[#EBE4DA]',
                      full && 'opacity-40'
                    )}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
              Price band (optional)
            </legend>
            <div className="mt-2 flex gap-2">
              {PRICE_BANDS.map((b) => {
                const active = priceBand === b.slug;
                return (
                  <button
                    key={b.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPriceBand(active ? '' : b.slug)}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-[11px] font-bold transition',
                      active
                        ? 'bg-[#C85A32] text-white border-[#C85A32]'
                        : 'bg-white text-[#6E6259] border-[#EBE4DA]'
                    )}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="text-[11px] font-semibold text-[#B83227]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#C85A32] py-3 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-60"
          >
            {busy ? 'Adding…' : 'Add place'}
          </button>
        </form>
      </Sheet>
    </>
  );
}
