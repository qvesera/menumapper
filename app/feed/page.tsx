import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { ReviewCard, type ReviewLog } from '@/components/social/ReviewCard';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { EmptyState } from '@/components/ui/surface';
import { buttonClass } from '@/components/ui/button';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Feed · DishLog' };

export default async function FeedPage() {
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  if (!data.user) redirect('/login?next=/feed');

  const me = data.user.id;

  const { data: followRows } = await data.db
    .from('follows')
    .select('followee_id')
    .eq('follower_id', me)
    .eq('status', 'accepted');
  const followeeIds = ((followRows ?? []) as { followee_id: string }[]).map((r) => r.followee_id);

  let logs: ReviewLog[] = [];
  if (followeeIds.length > 0) {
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
    <AppShell header={<AppBar brand title="Feed" />}>
      <div className="space-y-3 px-4 py-4">
        <p className="text-[11px] text-ink-muted">Reviews from people you follow.</p>
        {followeeIds.length === 0 ? (
          <EmptyState
            title="Your feed is empty"
            body="Check off a dish at a venue, then follow other diners from their passport or the venue page."
            action={
              <Link href="/venues" className={buttonClass('primary', 'sm')}>
                Discover venues
              </Link>
            }
          />
        ) : logs.length === 0 ? (
          <EmptyState title="Nothing new yet" body="The people you follow have not logged a dish recently." />
        ) : (
          logs.map((log) => <ReviewCard key={log.id} log={log} viewerId={me} />)
        )}
      </div>
    </AppShell>
  );
}
