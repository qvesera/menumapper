import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { Metadata } from 'next';
import { getServerData } from '@/lib/data';
import { BackendNotice } from '@/components/BackendNotice';
import { VenueShell } from '@/components/VenueShell';
import { placeLocation } from '@/lib/place';
import { cuisineLabel, kindLabel } from '@/lib/taxonomy';
import type { VerificationCounts } from '@/lib/types';
import type { DishProposal } from '@/lib/community';
import type { VenueClaim } from '@/lib/claims';

export const dynamic = 'force-dynamic';

const EMPTY_COUNTS: VerificationCounts = {
  accurateCount: 0,
  changedCount: 0,
  freshness: 'unverified',
};

/** Shared by the page and its metadata so the venue is read once per request. */
const loadVenue = cache(async (slug: string) => {
  const data = await getServerData();
  if (!data) return null;
  return data.repo.getVenue(slug);
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const venue = await loadVenue(slug);
  if (!venue) return { title: 'Venue · DishLog' };

  const detail = [
    placeLocation(venue.area, venue.city),
    (venue.cuisines ?? []).map(cuisineLabel).filter(Boolean).join(', ') || venue.cuisine,
    kindLabel(venue.kindSlug),
  ]
    .filter(Boolean)
    .join(' · ');
  const description = `${venue.name}${detail ? `, ${detail}` : ''}. Menu, dish check-offs, ratings and picks on DishLog.`;

  return {
    title: `${venue.name} · DishLog`,
    description,
    openGraph: {
      title: `${venue.name} · DishLog`,
      description,
      siteName: 'DishLog',
      type: 'website',
    },
  };
}

export default async function VenuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getServerData();
  if (!data) return <BackendNotice />;
  const { repo, user } = data;

  const venue = await loadVenue(slug);
  if (!venue) notFound();

  const menu = await repo.getPublishedMenu(venue.id);

  const [logs, verification, myVote, visitedVenues, profile] = await Promise.all([
    user && menu ? repo.listDishLogs(user.id, venue.id) : Promise.resolve([]),
    menu ? repo.getVerificationCounts(menu.id) : Promise.resolve(EMPTY_COUNTS),
    user && menu ? repo.getMyVerification(menu.id, user.id) : Promise.resolve(null),
    user ? repo.listVisitedVenues(user.id) : Promise.resolve([]),
    user ? repo.getProfile(user.id) : Promise.resolve(null),
  ]);

  // Community dish suggestions + their confirmation counts + the viewer's votes.
  const { data: proposalRows } = await data.db
    .from('dish_proposals')
    .select('id, venue_id, proposed_by, name, description, price_minor, dietary, image_paths, category_slug, venue_dish_id, status, verified_at, created_at')
    .eq('venue_id', venue.id)
    .order('created_at', { ascending: false })
    .limit(60);
  const rows: any[] = proposalRows ?? [];
  const proposalIds = rows.map((r) => r.id as string);

  const [countsRes, myVotesRes] = proposalIds.length
    ? await Promise.all([
        data.db
          .from('dish_proposal_counts')
          .select('proposal_id, confirm_count, dispute_count, status')
          .in('proposal_id', proposalIds),
        user
          ? data.db
              .from('dish_proposal_votes')
              .select('proposal_id, vote')
              .in('proposal_id', proposalIds)
          : Promise.resolve({ data: [] as { proposal_id: string; vote: string }[] }),
      ])
    : [{ data: [] }, { data: [] }];

  const countBy = new Map(
    ((countsRes.data ?? []) as any[]).map((c) => [c.proposal_id as string, c])
  );
  const voteBy = new Map(
    ((myVotesRes.data ?? []) as { proposal_id: string; vote: string }[]).map((v) => [
      v.proposal_id,
      v.vote,
    ])
  );
  const proposals: DishProposal[] = rows.map((r) => ({
    id: r.id,
    venue_id: r.venue_id,
    proposed_by: r.proposed_by,
    name: r.name,
    description: r.description ?? '',
    price_minor: Number(r.price_minor ?? 0),
    dietary: r.dietary === 'nonveg' ? 'nonveg' : 'veg',
    image_paths: (r.image_paths as string[]) ?? [],
    category_slug: (r.category_slug as string) ?? 'other',
    venue_dish_id: (r.venue_dish_id as string | null) ?? null,
    status: r.status,
    verified_at: r.verified_at ?? null,
    created_at: r.created_at,
    confirm_count: Number(countBy.get(r.id)?.confirm_count ?? 0),
    dispute_count: Number(countBy.get(r.id)?.dispute_count ?? 0),
    my_vote: (voteBy.get(r.id) as DishProposal['my_vote']) ?? null,
  }));

  // Ratings (visible-to-viewer averages) for menu dishes and community dishes.
  const vdIds = Array.from(
    new Set(
      [
        ...((menu?.dishes ?? []).map((d) => d.venueDishId).filter(Boolean) as string[]),
        ...(proposals.map((p) => p.venue_dish_id).filter(Boolean) as string[]),
      ]
    )
  );
  const ratings: Record<string, { avg: number; count: number }> = {};
  if (user && vdIds.length > 0) {
    const { data: ratingRows } = await data.db
      .from('venue_dish_ratings')
      .select('venue_dish_id, avg_rating, ratings')
      .in('venue_dish_id', vdIds);
    ((ratingRows ?? []) as any[]).forEach((r) => {
      ratings[r.venue_dish_id] = {
        avg: Number(r.avg_rating ?? 0),
        count: Number(r.ratings ?? 0),
      };
    });
  }

  // Public reviews for this venue (RLS + explicit visibility filter).
  let recentReviews: {
    id: string;
    handle: string | null;
    displayName: string;
    dishName: string;
    rating: number | null;
    note: string;
    triedAt: string;
    likes: number;
  }[] = [];
  if (user) {
    const { data: reviewRows } = await data.db
      .from('user_dish_logs')
      .select(
        'id, rating, note, tried_at, venue_dishes(name), profiles!user_dish_logs_user_id_fkey(handle, display_name)'
      )
      .eq('venue_id', venue.id)
      .eq('visibility', 'public')
      .order('tried_at', { ascending: false })
      .limit(5);
    const rRows = (reviewRows ?? []) as any[];
    const likeCounts: Record<string, number> = {};
    if (rRows.length > 0) {
      const { data: likeRows } = await data.db
        .from('log_like_counts')
        .select('log_id, likes')
        .in(
          'log_id',
          rRows.map((r) => r.id as string)
        );
      ((likeRows ?? []) as any[]).forEach((l) => {
        likeCounts[l.log_id] = l.likes;
      });
    }
    recentReviews = rRows.map((r) => ({
      id: r.id,
      handle: r.profiles?.handle ?? null,
      displayName: r.profiles?.display_name ?? 'Diner',
      dishName: r.venue_dishes?.name ?? 'Dish',
      rating: r.rating ?? null,
      note: r.note ?? '',
      triedAt: r.tried_at,
      likes: likeCounts[r.id] ?? 0,
    }));
  }

  // Owner verification: is the viewer already a member, and do they have a claim?
  type ClaimRow = Pick<VenueClaim, 'status' | 'contact' | 'note' | 'review_note' | 'created_at'>;
  let ownership: { isMember: boolean; claim: ClaimRow | null } | null = null;
  if (user) {
    const [memberRes, claimRes] = await Promise.all([
      data.db
        .from('venue_members')
        .select('role, status')
        .eq('venue_id', venue.id)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .limit(1),
      data.db
        .from('venue_claims')
        .select('status, contact, note, review_note, created_at')
        .eq('venue_id', venue.id)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1),
    ]);
    const claimRows = (claimRes.data ?? []) as unknown as ClaimRow[];
    ownership = {
      isMember: (memberRes.data?.length ?? 0) > 0,
      claim: claimRows[0] ?? null,
    };
  }

  return (
    <VenueShell
      venue={venue}
      menu={menu}
      logs={logs}
      verification={verification}
      myVote={myVote}
      visitedVenues={visitedVenues}
      proposals={proposals}
      ratings={ratings}
      recentReviews={recentReviews}
      ownership={ownership}
      viewer={
        user
          ? {
              id: user.id,
              email: user.email ?? '',
              displayName: profile?.displayName ?? '',
              defaultLogVisibility: profile?.defaultLogVisibility ?? 'private',
            }
          : null
      }
    />
  );
}
