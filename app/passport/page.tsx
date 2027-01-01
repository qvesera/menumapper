import { redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';

export const dynamic = 'force-dynamic';

/** Bottom-nav slot: opens your own passport, or the login page when signed out. */
export default async function PassportPage() {
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  if (!data.user) redirect('/login?next=/passport');
  const profile = await data.repo.getProfile(data.user.id);
  redirect(profile ? `/u/${profile.handle}` : '/feed');
}
