import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { Card, EmptyState } from '@/components/ui/surface';
import { Tag } from '@/components/ui/chip';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Owner console · DishLog' };

type Row = {
  role: string;
  venues: { name: string; slug: string; area: string } | null;
};

export default async function OwnerHome() {
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  if (!data.user) redirect('/login?next=/owner');

  const { data: rows } = await data.db
    .from('venue_members')
    .select('role, venues(name, slug, area)')
    .eq('user_id', data.user.id)
    .eq('status', 'active');

  const venues = ((rows ?? []) as unknown as Row[]).filter((row) => row.venues);

  return (
    <AppShell nav={false} header={<AppBar brand title="Owner console" />}>
      <div className="space-y-3.5 px-4 py-4">
        <h1 className="text-lg font-extrabold tracking-tight text-ink">Your venues</h1>

        {venues.length === 0 ? (
          <EmptyState
            title="No venues linked yet"
            body="An existing owner has to add you as a member (dev: run npm run seed:test-users to create owner@dishlog.test)."
          />
        ) : (
          <div className="space-y-2.5">
            {venues.map((row) => (
              <Link key={row.venues!.slug} href={`/owner/${row.venues!.slug}`} className="block">
                <Card className="flex items-center justify-between gap-2 transition-colors duration-150 hover:border-accent/50">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold text-ink">{row.venues!.name}</h2>
                    <p className="mt-0.5 truncate text-[11px] text-ink-muted">{row.venues!.area}</p>
                  </div>
                  <Tag tone="accent">{row.role}</Tag>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
