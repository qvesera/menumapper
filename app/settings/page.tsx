import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { SettingsForm } from '@/components/SettingsForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings · DishLog' };

export default async function SettingsPage() {
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  if (!data.user) redirect('/login?next=/settings');

  const profile = await data.repo.getProfile(data.user.id);
  if (!profile) redirect('/feed');

  const { data: blocksData } = await data.db.rpc('list_blocks', {});
  const blocks = (blocksData ?? []) as { handle: string; display_name: string }[];

  return (
    <main className="app-shell min-h-screen flex flex-col">
      <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#EBE4DA] bg-[#FAF7F2]">
        <Link href="/feed" className="text-[12px] font-extrabold tracking-tight text-[#231B16]">
          ← Feed
        </Link>
        <div className="flex items-center gap-3 text-[11px] font-bold">
          <Link href={`/u/${profile.handle}`} className="text-[#8C4A32] hover:underline">
            @{profile.handle}
          </Link>
          <Link href="/owner" className="text-[#6E6259] hover:underline">
            Owner
          </Link>
        </div>
      </header>

      <div className="flex-1 px-4 py-5 space-y-6 pb-24">
        <h1 className="text-lg font-extrabold tracking-tight">Settings</h1>

        <SettingsForm
          userId={data.user.id}
          handle={profile.handle}
          displayName={profile.displayName}
          bio={profile.bio}
          city={profile.city}
          isPublic={profile.isPublic}
          requireFollowApproval={profile.requireFollowApproval}
          defaultLogVisibility={profile.defaultLogVisibility}
          blocks={blocks}
        />

        <div className="pt-4 border-t border-[#EBE4DA]">
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="w-full rounded-xl border border-[#EBE4DA] bg-white py-2.5 text-[11px] font-bold text-[#231B16]"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
