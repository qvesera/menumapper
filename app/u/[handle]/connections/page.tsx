import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { RequestActions } from '@/components/social/FollowControls';
import type { ConnectionUser } from '@/lib/social';

export const dynamic = 'force-dynamic';

function UserList({ title, users }: { title: string; users: ConnectionUser[] }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
        {title} ({users.length})
      </h2>
      {users.length === 0 ? (
        <p className="text-[11px] text-[#6E6259]">Nobody yet.</p>
      ) : (
        users.map((u) => (
          <Link
            key={u.handle}
            href={`/u/${u.handle}`}
            className="block rounded-xl bg-white border border-[#EBE4DA] px-3 py-2.5 hover:border-[#C85A32]/50"
          >
            <span className="text-xs font-bold text-[#231B16]">{u.display_name}</span>
            <span className="text-[11px] font-semibold text-[#6E6259]"> @{u.handle}</span>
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
    <main className="app-shell min-h-screen flex flex-col">
      <header className="flex items-center gap-2 px-4 py-3 border-b border-[#EBE4DA] bg-[#FAF7F2]">
        <Link href={`/u/${handle}`} className="text-[12px] font-extrabold tracking-tight text-[#231B16]">
          ← @{handle}
        </Link>
      </header>
      <div className="flex-1 px-4 py-5 space-y-6 pb-24">
        {conn === null ? (
          <p className="text-xs text-[#6E6259]">This profile is private or does not exist.</p>
        ) : (
          <>
            <RequestActions requests={conn.requests} />
            <UserList title="Followers" users={conn.followers} />
            <UserList title="Following" users={conn.following} />
          </>
        )}
      </div>
    </main>
  );
}
