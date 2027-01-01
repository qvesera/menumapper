import type { Metadata } from 'next';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { TableJoin } from '@/components/TableJoin';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code: raw } = await params;
  const code = raw.toUpperCase().slice(0, 6);
  const title = `Join table ${code} · DishLog`;
  const description =
    'Scan the room code to add dishes to one shared table cart and split the bill per item or equally. No account needed.';

  return {
    title,
    description,
    openGraph: { title, description, siteName: 'DishLog', type: 'website' },
  };
}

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
