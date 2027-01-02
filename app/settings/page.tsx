import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { SettingsForm } from '@/components/SettingsForm';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { Card } from '@/components/ui/surface';
import { Button, buttonClass } from '@/components/ui/button';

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
    <AppShell
      header={
        <AppBar brand backHref="/passport" backLabel="Back to passport" title="Settings" />
      }
    >
      <div className="space-y-4 px-4 py-4">
        <h1 className="text-lg font-extrabold tracking-tight text-ink">Settings</h1>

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

        <Card className="space-y-2">
          <Link href={`/u/${profile.handle}`} className={`${buttonClass('secondary', 'md')} w-full`}>
            View my passport
          </Link>
          <Link href="/owner" className={`${buttonClass('secondary', 'md')} w-full`}>
            Owner console
          </Link>
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="danger" className="w-full">
              Sign out
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
