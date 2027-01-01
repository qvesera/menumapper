import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { TableLanding } from '@/components/TableLanding';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Shared table · DishLog' };

export default async function TableHomePage() {
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  const profile = data.user ? await data.repo.getProfile(data.user.id) : null;

  return (
    <AppShell header={<AppBar brand title="Shared table" />}>
      <TableLanding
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
