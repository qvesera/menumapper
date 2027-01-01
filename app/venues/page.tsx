import { MapPin } from 'lucide-react';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { VenuesBrowser } from '@/components/VenuesBrowser';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Discover venues — DishLog' };

export default async function VenuesPage() {
  const data = await getServerData();
  if (!data) return <BackendNotice />;

  const venues = await data.repo.listVenues();
  const profile = data.user ? await data.repo.getProfile(data.user.id) : null;

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <header className="relative h-44 w-full overflow-hidden bg-[#2F231C]">
        <div className="absolute inset-0 bg-gradient-to-t from-[#1E1510]/85 via-[#1E1510]/30 to-transparent" />
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 pt-3.5">
          <div className="flex items-center gap-1.5 rounded-full bg-white/90 backdrop-blur px-2.5 py-1 shadow-sm">
            <MapPin className="w-3.5 h-3.5 text-[#C85A32]" />
            <span className="text-[11px] font-bold tracking-tight text-[#231B16]">DishLog</span>
          </div>
          {data.user && (
            <nav className="flex items-center gap-3 text-[11px] font-bold text-white/90">
              <a href="/feed" className="hover:underline">
                Feed
              </a>
              {profile && (
                <a href={`/u/${profile.handle}`} className="hover:underline">
                  @{profile.handle}
                </a>
              )}
              <a href="/settings" className="hover:underline">
                Settings
              </a>
            </nav>
          )}
        </div>
      </header>

      <VenuesBrowser venues={venues} signedIn={Boolean(data.user)} />
    </div>
  );
}
