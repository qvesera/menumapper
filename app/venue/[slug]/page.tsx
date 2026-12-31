import { VenueShell } from '@/components/VenueShell';
import { repo } from '@/lib/repo';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function VenuePage({
  params,
}: {
  params: { slug: string };
}) {
  const venue = await repo.getVenue(params.slug);
  if (!venue) notFound();

  const menu = await repo.getPublishedMenu(venue.id);
  const dishes = menu?.dishes ?? [];
  const userId = 'user_local';

  return <VenueShell venue={venue} dishes={dishes} userId={userId} />;
}
