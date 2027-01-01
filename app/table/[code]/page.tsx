import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { TableJoin } from '@/components/TableJoin';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Shared table · DishLog' };

export default async function TablePage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = await params;
  const data = await getServerData();
  if (!data) return <BackendNotice />;

  const code = rawCode.toUpperCase().slice(0, 6);
  const profile = data.user ? await data.repo.getProfile(data.user.id) : null;

  return (
    <TableJoin
      code={code}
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
  );
}
