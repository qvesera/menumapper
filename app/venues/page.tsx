import Link from 'next/link';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { VenuesBrowser } from '@/components/VenuesBrowser';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { Avatar } from '@/components/ui/avatar';
import { buttonClass } from '@/components/ui/button';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Discover venues · DishLog' };

export default async function VenuesPage() {
  const data = await getServerData();
  if (!data) return <BackendNotice />;

  const [venues, profile, visited] = await Promise.all([
    data.repo.listVenues(),
    data.user ? data.repo.getProfile(data.user.id) : Promise.resolve(null),
    data.user ? data.repo.listVisitedVenues(data.user.id) : Promise.resolve([]),
  ]);
  const triedBySlug: Record<string, number> = {};
  visited.forEach((entry) => {
    triedBySlug[entry.venue.slug] = entry.triedCount;
  });

  return (
    <AppShell
      header={
        <AppBar
          brand
          title="Discover"
          right={
            data.user ? (
              profile ? (
                <Link href={`/u/${profile.handle}`} aria-label="Your passport" className="tap-target rounded-full">
                  <Avatar name={profile.displayName || profile.handle} seed={data.user.id} size="md" />
                </Link>
              ) : undefined
            ) : (
              <Link href="/login?next=/venues" className={buttonClass('primary', 'sm')}>
                Sign in
              </Link>
            )
          }
        />
      }
    >
      <VenuesBrowser venues={venues} signedIn={Boolean(data.user)} triedBySlug={triedBySlug} />
    </AppShell>
  );
}
