import { VenueShell } from '@/components/VenueShell';
import { repo } from '@/lib/repo';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const venue = await repo.getVenue('kora-bistro');
  const menu = await repo.getPublishedMenu(venue?.id ?? '');
  const dishes = menu?.dishes ?? [];
  const userId = 'user_local';

  if (!venue) {
    return <div className="app-shell p-6 text-center text-[#6E6259]">Venue not found.</div>;
  }

  return <VenueShell venue={venue} dishes={dishes} userId={userId} />;
}
