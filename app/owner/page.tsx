import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Store } from 'lucide-react';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';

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

  const venues = ((rows ?? []) as unknown as Row[]).filter((r) => r.venues);

  return (
    <main className="app-shell min-h-screen flex flex-col">
      <header className="flex items-center gap-2 px-4 py-3 border-b border-[#EBE4DA] bg-[#FAF7F2]">
        <Link href="/venues" className="flex items-center gap-1 text-[#6E6259]">
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <Store className="w-4 h-4 text-[#C85A32]" />
        <span className="text-[12px] font-extrabold tracking-tight text-[#231B16]">Owner console</span>
      </header>

      <div className="flex-1 px-4 py-6 space-y-4">
        <h1 className="text-xl font-extrabold tracking-tight">Your venues</h1>

        {venues.length === 0 ? (
          <p className="rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] px-4 py-3 text-xs text-[#6E6259]">
            No venues are linked to this account yet. An existing owner has to add you as a
            member (dev: run <code>npm run seed:test-users</code> to create{' '}
            <code>owner@dishlog.test</code>).
          </p>
        ) : (
          <div className="space-y-2">
            {venues.map((r) => (
              <Link
                key={r.venues!.slug}
                href={`/owner/${r.venues!.slug}`}
                className="block rounded-xl bg-white border border-[#EBE4DA] px-4 py-3.5 hover:border-[#C85A32]/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#231B16]">{r.venues!.name}</h2>
                    <p className="text-[11px] text-[#6E6259] mt-0.5">{r.venues!.area}</p>
                  </div>
                  <span className="rounded-full bg-[#F9EBE4] text-[#A64422] px-2 py-0.5 text-[10px] font-bold uppercase">
                    {r.role}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
