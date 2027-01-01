import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { TableLanding } from '@/components/TableLanding';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Shared table · DishLog' };

export default async function TableHomePage({
  searchParams,
}: {
  searchParams: Promise<{ venue?: string }>;
}) {
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  const { venue: venueSlug } = await searchParams;
  const [profile, venue] = await Promise.all([
    data.user ? data.repo.getProfile(data.user.id) : Promise.resolve(null),
    venueSlug ? data.repo.getVenue(venueSlug) : Promise.resolve(null),
  ]);

  return (
    <AppShell header={<AppBar brand title={venue ? `Table at ${venue.name}` : 'Shared table'} />}>
      <TableLanding
        venueSlug={venue?.slug}
        viewer={
          data.user
            ? {
                id: data.user.id,
                email: data.user.email ?? '',
                displayName: profile?.displayName ?? '',
              }
            : null
        }
      />
    </AppShell>
  );
}
