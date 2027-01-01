import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { ReviewCard, type ReviewLog } from '@/components/social/ReviewCard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Feed · DishLog' };

export default async function FeedPage() {
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  if (!data.user) redirect('/login?next=/feed');

  const me = data.user.id;
  const profile = await data.repo.getProfile(me);

  const { data: followRows } = await data.db
    .from('follows')
    .select('followee_id')
    .eq('follower_id', me)
    .eq('status', 'accepted');
  const followeeIds = ((followRows ?? []) as { followee_id: string }[]).map((r) => r.followee_id);

  let logs: ReviewLog[] = [];
  if (followeeIds.length > 0) {
    // RLS limits rows to what the viewer may see (public + followers-only for accepted follows).
    const { data: logRows } = await data.db
      .from('user_dish_logs')
      .select(
        'id, user_id, rating, note, liked, tried_at, visibility, venue_dishes(name), venues(name, slug), profiles!user_dish_logs_user_id_fkey(handle, display_name)'
      )
      .in('user_id', followeeIds)
      .order('tried_at', { ascending: false })
      .limit(50);
    const rows = (logRows ?? []) as any[];
    const logIds = rows.map((r) => r.id as string);
    const likeCounts: Record<string, number> = {};
    const myLikes = new Set<string>();
    if (logIds.length > 0) {
      const [{ data: likeRows }, { data: mineRows }] = await Promise.all([
        data.db.from('log_like_counts').select('log_id, likes').in('log_id', logIds),
        data.db.from('log_likes').select('log_id').eq('user_id', me).in('log_id', logIds),
      ]);
      ((likeRows ?? []) as any[]).forEach((l) => {
        likeCounts[l.log_id] = l.likes;
      });
      ((mineRows ?? []) as any[]).forEach((l) => myLikes.add(l.log_id as string));
    }
    logs = rows.map((r) => ({
      id: r.id,
      authorId: r.user_id,
      authorHandle: r.profiles?.handle ?? null,
      authorName: r.profiles?.display_name ?? 'Diner',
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
  }

  return (
    <main className="app-shell min-h-screen flex flex-col">
      <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#EBE4DA] bg-[#FAF7F2]">
        <span className="text-[12px] font-extrabold tracking-tight text-[#231B16]">DishLog · Feed</span>
        <div className="flex items-center gap-3 text-[11px] font-bold">
          <Link href="/venues" className="text-[#6E6259] hover:underline">
            Venues
          </Link>
          {profile && (
            <Link href={`/u/${profile.handle}`} className="text-[#8C4A32] hover:underline">
              @{profile.handle}
            </Link>
          )}
          <Link href="/settings" className="text-[#6E6259] hover:underline">
            Settings
          </Link>
        </div>
      </header>

      <div className="flex-1 px-4 py-5 space-y-4 pb-24">
        {followeeIds.length === 0 ? (
          <div className="rounded-xl bg-[#FAF7F2] border border-[#EBE4DA] px-4 py-6 text-center space-y-2">
            <p className="text-xs font-bold text-[#231B16]">Your feed is empty</p>
            <p className="text-[11px] text-[#6E6259]">
              Open a venue, check off a dish, then find other diners from the venue page to follow.
            </p>
            <Link href="/venues" className="inline-block text-[11px] font-bold text-[#8C4A32] underline">
              Discover venues
            </Link>
          </div>
        ) : logs.length === 0 ? (
          <p className="text-center text-xs text-[#6E6259] py-8">
            Nothing new from people you follow yet.
          </p>
        ) : (
          logs.map((log) => (
            <ReviewCard key={log.id} log={log} viewerId={me} />
          ))
        )}
      </div>
    </main>
  );
}
