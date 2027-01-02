import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { Metadata } from 'next';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { FollowControls } from '@/components/social/FollowControls';
import { PassportView, type PassportFavourite } from '@/components/PassportView';
import { Settings as SettingsIcon } from 'lucide-react';
import { AppBar, AppShell } from '@/components/ui/app-shell';
import { Avatar } from '@/components/ui/avatar';
import { buttonClass, iconButtonClass } from '@/components/ui/button';
import type { ReviewLog } from '@/components/social/ReviewCard';
import type { ProfileResponse } from '@/lib/social';

export const dynamic = 'force-dynamic';

/** Shared by the page and its metadata so the profile RPC runs once per request. */
const loadProfile = cache(async (handle: string) => {
  const data = await getServerData();
  if (!data) return { data: null, info: null };
  const { data: profileData } = await data.db.rpc('get_profile', { p_handle: handle });
  return { data, info: (profileData ?? null) as ProfileResponse | null };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle: raw } = await params;
  const handle = raw.toLowerCase();
  const { info } = await loadProfile(handle);

  // Hidden and missing profiles get a neutral card: the share link is public,
  // so the preview must not leak whether the handle exists or who is behind it.
  if (!info || info.hidden || !info.profile) {
    return { title: `@${handle} · DishLog`, description: 'A diner passport on DishLog.' };
  }

  const p = info.profile;
  const s = info.stats;
  const bits = [
    p.bio,
    s ? `${s.dishes} dishes at ${s.venues} places` : null,
    p.city,
  ].filter(Boolean);
  const description = bits.length ? bits.join(' · ') : 'A diner passport on DishLog.';

  return {
    title: `${p.display_name} (@${p.handle}) · DishLog`,
    description,
    openGraph: {
      title: `${p.display_name} (@${p.handle}) · DishLog`,
      description,
      siteName: 'DishLog',
      type: 'profile',
    },
  };
}

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle: raw } = await params;
  const handle = raw.toLowerCase();

  const data = await getServerData();
  if (!data) return <BackendNotice />;
  if (!data.user) redirect(`/login?next=/u/${handle}`);

  const { info } = await loadProfile(handle);

  if (!info) {
    return (
      <AppShell header={<AppBar brand title={`@${handle}`} />}>
        <div className="px-4 py-12 text-center">
          <h1 className="text-lg font-extrabold tracking-tight text-ink">No profile @{handle}</h1>
          <Link href="/feed" className={`${buttonClass('secondary', 'sm')} mt-3`}>
            Back to feed
          </Link>
        </div>
      </AppShell>
    );
  }

  if (info.hidden) {
    return (
      <AppShell
        header={
          <AppBar
            brand
            title={`@${info.handle ?? handle}`}
            right={
              <div className="flex items-center gap-1.5">
                <FollowControls handle={handle} follow={null} blocked={false} isSelf={false} />
                {/* Settings is not a bottom-nav slot any more: it lives here. */}
                <Link href="/settings" aria-label="Settings" className={iconButtonClass('plain')}>
                  <SettingsIcon className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            }
          />
        }
      >
        <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
          <Avatar name={info.handle ?? handle} size="lg" />
          <h1 className="text-sm font-extrabold tracking-tight text-ink">@{info.handle ?? handle}</h1>
          <p className="text-xs text-ink-muted">
            This profile is private.{info.follow_pending ? ' Your follow request is pending.' : ''}
          </p>
        </div>
      </AppShell>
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
  const favourites: PassportFavourite[] = ((favRows ?? []) as any[]).map((f) => ({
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
    <AppShell
      header={
        <AppBar
          brand
          title={`@${p.handle}`}
          right={
            <div className="flex items-center gap-1.5">
              <FollowControls handle={p.handle} follow={v.follow} blocked={v.blocked} isSelf={v.is_self} />
              {/* Settings is not a bottom-nav slot any more: it lives here. */}
              <Link href="/settings" aria-label="Settings" className={iconButtonClass('plain')}>
                <SettingsIcon className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          }
        />
      }
    >
      <PassportView
        profile={p}
        stats={s}
        viewer={v}
        favourites={favourites}
        logs={logs}
        viewerId={data.user.id}
      />
    </AppShell>
  );
}
