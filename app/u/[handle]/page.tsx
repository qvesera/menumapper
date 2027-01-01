import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { FollowControls } from '@/components/social/FollowControls';
import { ReviewCard, type ReviewLog } from '@/components/social/ReviewCard';
import type { ProfileResponse } from '@/lib/social';

export const dynamic = 'force-dynamic';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle: raw } = await params;
  const handle = raw.toLowerCase();

  const data = await getServerData();
  if (!data) return <BackendNotice />;
  if (!data.user) redirect(`/login?next=/u/${handle}`);

  const { data: profileData } = await data.db.rpc('get_profile', { p_handle: handle });
  const info = (profileData ?? null) as ProfileResponse | null;

  if (!info) {
    return (
      <main className="app-shell min-h-screen flex flex-col items-center justify-center gap-2 px-6 text-center">
        <h1 className="text-lg font-extrabold tracking-tight">No profile @{handle}</h1>
        <Link href="/feed" className="text-[11px] font-bold text-[#8C4A32] underline">
          Back to feed
        </Link>
      </main>
    );
  }

  if (info.hidden) {
    return (
      <main className="app-shell min-h-screen flex flex-col">
        <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#EBE4DA] bg-[#FAF7F2]">
          <Link href="/feed" className="text-[12px] font-extrabold tracking-tight text-[#231B16]">
            DishLog
          </Link>
          <FollowControls handle={handle} follow={null} blocked={false} isSelf={false} />
        </header>
        <div className="flex-1 flex flex-col items-center justify-center gap-2 px-6 text-center">
          <div className="w-12 h-12 rounded-full bg-[#C85A32]/10 flex items-center justify-center text-[#C85A32] font-extrabold text-lg">
            {initials(handle)}
          </div>
          <h1 className="text-sm font-extrabold tracking-tight">@{info.handle ?? handle}</h1>
          <p className="text-xs text-[#6E6259]">
            This profile is private.{info.follow_pending ? ' Your follow request is pending.' : ''}
          </p>
        </div>
      </main>
    );
  }

  const p = info.profile!;
  const s = info.stats!;
  const v = info.viewer!;

  const { data: favRows } = await data.db
    .from('profile_favourites')
    .select('position, venue_dish_id, venue_dishes(name, venues(name, slug))')
    .eq('user_id', p.id)
    .order('position');
  const favourites = ((favRows ?? []) as any[]).map((f) => ({
    id: f.venue_dish_id as string,
    name: (f.venue_dishes?.name as string) ?? 'Dish',
    venueName: (f.venue_dishes?.venues?.name as string) ?? '',
    venueSlug: (f.venue_dishes?.venues?.slug as string) ?? '',
  }));

  const { data: logRows } = await data.db
    .from('user_dish_logs')
    .select('id, user_id, rating, note, liked, tried_at, visibility, venue_dishes(name), venues(name, slug)')
    .eq('user_id', p.id)
    .order('tried_at', { ascending: false })
    .limit(30);
  const rows = (logRows ?? []) as any[];
  const logIds = rows.map((r) => r.id as string);
  const likeCounts: Record<string, number> = {};
  const myLikes = new Set<string>();
  if (logIds.length > 0) {
    const [{ data: likeRows }, { data: mineRows }] = await Promise.all([
      data.db.from('log_like_counts').select('log_id, likes').in('log_id', logIds),
      data.db.from('log_likes').select('log_id').eq('user_id', data.user.id).in('log_id', logIds),
    ]);
    ((likeRows ?? []) as any[]).forEach((l) => {
      likeCounts[l.log_id] = l.likes;
    });
    ((mineRows ?? []) as any[]).forEach((l) => myLikes.add(l.log_id as string));
  }
  const logs: ReviewLog[] = rows.map((r) => ({
    id: r.id,
    authorId: p.id,
    authorHandle: p.handle,
    authorName: p.display_name,
    dishName: r.venue_dishes?.name ?? 'Dish',
    venueName: r.venues?.name ?? 'Venue',
    venueSlug: r.venues?.slug ?? '',
    rating: r.rating ?? null,
    note: r.note ?? '',
    liked: Boolean(r.liked),
    triedAt: r.tried_at,
    visibility: r.visibility,
    likes: likeCounts[r.id] ?? 0,
    likedByMe: myLikes.has(r.id),
  }));

  return (
    <main className="app-shell min-h-screen flex flex-col">
      <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#EBE4DA] bg-[#FAF7F2]">
        <Link href="/feed" className="text-[12px] font-extrabold tracking-tight text-[#231B16]">
          DishLog
        </Link>
        <FollowControls handle={p.handle} follow={v.follow} blocked={v.blocked} isSelf={v.is_self} />
      </header>

      <div className="flex-1 px-4 py-5 space-y-5 pb-24">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-[#C85A32]/10 flex items-center justify-center text-[#C85A32] font-extrabold text-lg">
            {initials(p.display_name)}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-extrabold tracking-tight truncate">{p.display_name}</h1>
            <p className="text-[11px] text-[#6E6259]">
              @{p.handle}
              {p.city ? ` · ${p.city}` : ''} · joined {new Date(p.created_at).getFullYear()}
            </p>
            {p.bio && <p className="text-[11px] text-[#5B4F46] mt-1">{p.bio}</p>}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white border border-[#EBE4DA] py-2.5">
            <p className="text-base font-extrabold text-[#231B16]">{s.dishes}</p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6259]">Dishes</p>
          </div>
          <div className="rounded-xl bg-white border border-[#EBE4DA] py-2.5">
            <p className="text-base font-extrabold text-[#231B16]">{s.venues}</p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6259]">Places</p>
          </div>
          <div className="rounded-xl bg-white border border-[#EBE4DA] py-2.5">
            <p className="text-base font-extrabold text-[#231B16]">
              {s.avg_rating ?? '—'}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6259]">Avg ★</p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold">
          <Link href={`/u/${p.handle}/connections`} className="text-[#8C4A32] hover:underline">
            {s.followers} follower{s.followers === 1 ? '' : 's'}
          </Link>
          <span className="text-[#C9BDB0]">·</span>
          <Link href={`/u/${p.handle}/connections`} className="text-[#8C4A32] hover:underline">
            {s.following} following
          </Link>
          <span className="text-[#C9BDB0]">·</span>
          <span className="text-[#6E6259]">{s.reviews} reviews</span>
        </div>

        {v.is_self && v.pending_requests > 0 && (
          <Link
            href={`/u/${p.handle}/connections`}
            className="block rounded-xl bg-[#F9EBE4] border border-[#F5EFE6] px-3 py-2 text-[11px] font-bold text-[#A64422]"
          >
            {v.pending_requests} follow request{v.pending_requests === 1 ? '' : 's'} waiting →
          </Link>
        )}

        {favourites.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
              Favourites
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {favourites.map((f) => (
                <Link key={f.id} href={`/venue/${f.venueSlug}`} className="block">
                  <div className="rounded-xl bg-white border border-[#EBE4DA] px-3 py-2.5">
                    <p className="text-[12px] font-bold text-[#231B16] truncate">{f.name}</p>
                    <p className="text-[10px] text-[#6E6259] truncate">{f.venueName}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
            Recent activity
          </h2>
          {logs.length === 0 ? (
            <p className="text-[11px] text-[#6E6259]">
              Nothing logged yet{v.is_self ? ' — check off a dish to start your diary.' : '.'}
            </p>
          ) : (
            logs.map((log) => (
              <ReviewCard
                key={log.id}
                log={log}
                viewerId={data.user!.id}
                showVisibility={v.is_self}
              />
            ))
          )}
        </section>
      </div>
    </main>
  );
}

