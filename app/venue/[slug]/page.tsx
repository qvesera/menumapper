import { notFound } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { VenueShell } from '@/components/VenueShell';
import type { VerificationCounts } from '@/lib/types';

export const dynamic = 'force-dynamic';

const EMPTY_COUNTS: VerificationCounts = {
  accurateCount: 0,
  changedCount: 0,
  freshness: 'unverified',
};

export default async function VenuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  const { repo, user } = data;

  const venue = await repo.getVenue(slug);
  if (!venue) notFound();

  const menu = await repo.getPublishedMenu(venue.id);

  const [logs, verification, myVote, visitedVenues, profile] = await Promise.all([
    user && menu ? repo.listDishLogs(user.id, venue.id) : Promise.resolve([]),
    menu ? repo.getVerificationCounts(menu.id) : Promise.resolve(EMPTY_COUNTS),
    user && menu ? repo.getMyVerification(menu.id, user.id) : Promise.resolve(null),
    user ? repo.listVisitedVenues(user.id) : Promise.resolve([]),
    user ? repo.getProfile(user.id) : Promise.resolve(null),
  ]);

  return (
    <VenueShell
      venue={venue}
      menu={menu}
      logs={logs}
      verification={verification}
      myVote={myVote}
      visitedVenues={visitedVenues}
      viewer={
        user
          ? {
              id: user.id,
              email: user.email ?? '',
              displayName: profile?.displayName ?? '',
            }
          : null
      }
    />
  );
}
