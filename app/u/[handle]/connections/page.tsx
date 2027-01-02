import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { RequestActions } from '@/components/social/FollowControls';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { Avatar } from '@/components/ui/avatar';
import { buttonClass } from '@/components/ui/button';
import { Card, EmptyState } from '@/components/ui/surface';
import type { ConnectionUser } from '@/lib/social';

export const dynamic = 'force-dynamic';

function UserList({
  title,
  users,
  emptyBody,
}: {
  title: string;
  users: ConnectionUser[];
  emptyBody: string;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
        {title} ({users.length})
      </h2>
      {users.length === 0 ? (
        <EmptyState title="Nobody here yet" body={emptyBody} />
      ) : (
        users.map((user) => (
          <Link key={user.handle} href={`/u/${user.handle}`} className="block">
            <Card className="py-2.5 transition-colors duration-150 hover:border-accent/50">
              <div className="flex items-center gap-2.5">
                <Avatar name={user.display_name} seed={user.handle} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink">{user.display_name}</p>
                  <p className="truncate text-[11px] text-ink-muted">@{user.handle}</p>
                </div>
              </div>
            </Card>
          </Link>
        ))
      )}
    </section>
  );
}

export default async function ConnectionsPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle: raw } = await params;
  const handle = raw.toLowerCase();

  const data = await getServerData();
  if (!data) return <BackendNotice />;
  if (!data.user) redirect(`/login?next=/u/${handle}/connections`);

  const { data: connData } = await data.db.rpc('list_connections', { p_handle: handle });
  const conn = (connData ?? null) as {
    followers: ConnectionUser[];
    following: ConnectionUser[];
    requests: { id: string; handle: string; display_name: string }[];
  } | null;

  return (
    <AppShell header={<AppBar backHref={`/u/${handle}`} backLabel={`Back to @${handle}`} title={`@${handle}`} brand />}>
      <div className="space-y-5 px-4 py-4">
        {conn === null ? (
          <EmptyState
            title={`@${handle} is private or does not exist`}
            body="Once the profile is public, the people it follows and its followers show up here."
            action={
              <Link href="/venues" className={`${buttonClass('secondary', 'sm')}`}>
                Discover venues
              </Link>
            }
          />
        ) : (
          <>
            <RequestActions requests={conn.requests} />
            <UserList
              title="Followers"
              users={conn.followers}
              emptyBody="Diners who follow this account show up here."
            />
            <UserList
              title="Following"
              users={conn.following}
              emptyBody="Accounts this diner follows show up here."
            />
          </>
        )}
      </div>
    </AppShell>
  );
}
