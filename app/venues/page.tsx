import Link from 'next/link';
import { repo, type Venue } from '@/lib/repo';
import { MapPin, Utensils, Clock } from 'lucide-react';

export const dynamic = 'force-dynamic';

const CUISINE_ICONS: Record<string, React.ReactNode> = {
  Indian: <Utensils className="w-4 h-4" />,
  default: <MapPin className="w-4 h-4" />,
};

export default async function VenuesPage() {
  const venues: Venue[] = await repo.listVenues();

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <header className="relative h-44 w-full overflow-hidden bg-[#2F231C]">
        <div className="absolute inset-0 bg-gradient-to-t from-[#1E1510]/85 via-[#1E1510]/30 to-transparent" />
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 pt-3.5">
          <div className="flex items-center gap-1.5 rounded-full bg-white/90 backdrop-blur px-2.5 py-1 shadow-sm">
            <MapPin className="w-3.5 h-3.5 text-[#C85A32]" />
            <span className="text-[11px] font-bold tracking-tight text-[#231B16]">DishLog</span>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto pb-24 px-4 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold tracking-tight">Discover</h2>
          <span className="text-xs font-bold text-[#6E6259]">
            {venues.length} venue{venues.length !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="space-y-3">
          {venues.length === 0 ? (
            <div className="text-center py-12 text-[#6E6259] text-sm">
              No venues available yet.
            </div>
          ) : (
            venues.map((v) => (
              <Link
                key={v.id}
                href={`/venue/${v.slug}`}
                className="block"
              >
                <article className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-white border border-[#EBE4DA] hover:border-[#C85A32]/50 transition active:bg-[#FAF7F2]">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
                        {v.cuisine}
                      </span>
                      <span className="w-2 h-2 rounded-full bg-[#C85A32]" />
                      <span className="text-xs font-semibold text-[#6E6259]">
                        {v.verificationStatus === 'verified' ? 'Verified' : 'Sample'}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#231B16] mt-0.5 truncate">
                      {v.name}
                    </h3>
                    <p className="text-[11px] text-[#6E6259] mt-1">
                      {v.area} · {v.cuisine}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-right">
                    <Clock className="w-3 h-3 text-[#6E6259]" />
                    <span className="text-[11px] font-bold text-[#A64422]">
                      Open
                    </span>
                  </div>
                </article>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
