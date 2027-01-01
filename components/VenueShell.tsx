'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { NotebookPen, Share2, Plus, Settings, WifiOff, ShieldCheck } from 'lucide-react';
import {
  filterAndSortDishes,
  groupByCategory,
  computeProgress,
  DEFAULT_FILTER,
  type DishFilter,
} from '@/lib/dish-filter';
import { cn } from '@/components/ui/utils';
import { Toast } from '@/components/toast';
import { MenuTab } from '@/components/MenuTab';
import { TableTab } from '@/components/TableTab';
import { DinerMissingDish } from '@/components/DinerMissingDish';
import { CommunityDishes } from '@/components/CommunityDishes';
import { OwnPlaceButton } from '@/components/OwnPlaceButton';
import type { VenueClaim } from '@/lib/claims';
import type { DishProposal } from '@/lib/community';
import { PicksTab } from '@/components/PicksTab';
import { ProfileTab } from '@/components/ProfileTab';
import { RateNoteSheet, type RateTarget } from '@/components/RateNoteSheet';
import { FlagSheet, type ReportType } from '@/components/FlagSheet';
import { VerifySheet } from '@/components/VerifySheet';
import { createClient } from '@/lib/supabase/client';
import { SupabaseRepo } from '@/lib/supabase-repo';
import { useOnline } from '@/lib/use-online';
import type { Dish, DishLog, MenuVersion, Venue } from '@/lib/repo';
import type {
  LogVisibility,
  VerificationCounts,
  VerificationVote,
  VisitedVenue,
} from '@/lib/types';
import { cuisineLabel, kindLabel } from '@/lib/taxonomy';

type SheetState =
  | { kind: 'rate'; target: RateTarget }
  | { kind: 'flag'; dish: Dish }
  | { kind: 'verify' }
  | null;

const TABS: { id: 'menu' | 'table' | 'picks' | 'profile'; label: string; icon: React.ReactNode }[] = [
  { id: 'menu', label: 'Menu', icon: <NotebookPen className="w-4 h-4" /> },
  { id: 'table', label: 'Table', icon: <Share2 className="w-4 h-4" /> },
  { id: 'picks', label: 'Picks', icon: <Plus className="w-4 h-4" /> },
  { id: 'profile', label: 'Profile', icon: <Settings className="w-4 h-4" /> },
];

export interface RecentReview {
  id: string;
  handle: string | null;
  displayName: string;
  dishName: string;
  rating: number | null;
  note: string;
  triedAt: string;
  likes: number;
}

export interface VenueShellProps {
  venue: Venue;
  menu: MenuVersion | null;
  logs: DishLog[];
  verification: VerificationCounts;
  myVote: VerificationVote | null;
  visitedVenues: VisitedVenue[];
  proposals: DishProposal[];
  ratings: Record<string, { avg: number; count: number }>;
  recentReviews: RecentReview[];
  /** Owner verification: the viewer's membership and latest claim for this venue. */
  ownership?: {
    isMember: boolean;
    claim: Pick<VenueClaim, 'status' | 'contact' | 'note' | 'review_note' | 'created_at'> | null;
  } | null;
  viewer: {
    id: string;
    email: string;
    displayName: string;
    defaultLogVisibility?: LogVisibility;
  } | null;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Something went wrong';
}

export function VenueShell({
  venue,
  menu,
  logs,
  verification,
  myVote,
  visitedVenues,
  proposals,
  ratings,
  recentReviews,
  ownership,
  viewer,
}: VenueShellProps) {
  const router = useRouter();
  const online = useOnline();
  const repo = useMemo(() => new SupabaseRepo(createClient()), []);

  const dishes = useMemo(() => menu?.dishes ?? [], [menu]);
  const categories = useMemo(() => menu?.categories ?? [], [menu]);

  const [activeTab, setActiveTab] = useState<'menu' | 'table' | 'picks' | 'profile'>('menu');
  const [filter, setFilter] = useState<DishFilter>(DEFAULT_FILTER);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => setToast(message), []);
  const defaultVisibility: LogVisibility = viewer?.defaultLogVisibility ?? 'private';

  // Logs are keyed by stable dish identity; map them onto the current menu rows.
  const logByVd = useMemo(() => new Map(logs.map((l) => [l.venueDishId, l] as const)), [logs]);
  const dishLogs = useMemo(() => {
    const m = new Map<string, DishLog>();
    dishes.forEach((d) => {
      const l = d.venueDishId ? logByVd.get(d.venueDishId) : undefined;
      if (l) m.set(d.id, l);
    });
    return m;
  }, [dishes, logByVd]);
  const triedIds = useMemo(() => new Set(Array.from(dishLogs.keys())), [dishLogs]);

  const ratingsByDishId = useMemo(() => {
    const out: Record<string, { avg: number; count: number }> = {};
    dishes.forEach((d) => {
      const r = d.venueDishId ? ratings[d.venueDishId] : undefined;
      if (r) out[d.id] = r;
    });
    return out;
  }, [dishes, ratings]);

  const progress = useMemo(() => computeProgress(dishes, triedIds), [dishes, triedIds]);
  const filtered = useMemo(() => filterAndSortDishes(dishes, filter), [dishes, filter]);
  const grouped = useMemo(() => groupByCategory(filtered, categories), [filtered, categories]);

  const guard = useCallback(() => {
    if (!viewer) {
      showToast('Sign in to keep your dish log');
      return false;
    }
    if (!online) {
      showToast('Offline: changes are read-only');
      return false;
    }
    return true;
  }, [viewer, online, showToast]);

  const toggleTried = useCallback(
    async (dish: Dish) => {
      if (!guard() || !viewer || !dish.venueDishId) return;
      try {
        if (logByVd.has(dish.venueDishId)) {
          await repo.deleteDishLog(viewer.id, dish.venueDishId);
        } else {
          await repo.upsertDishLog(viewer.id, {
            venueId: venue.id,
            venueDishId: dish.venueDishId,
            dishId: dish.id,
            visibility: defaultVisibility,
          });
        }
        router.refresh();
      } catch (err) {
        showToast(errorMessage(err));
      }
    },
    [guard, logByVd, repo, router, showToast, venue.id, viewer, defaultVisibility]
  );

  const rateByVd = useCallback(
    async (venueDishId: string, rating: number, dishId?: string | null) => {
      if (!guard() || !viewer) return;
      try {
        await repo.upsertDishLog(viewer.id, {
          venueId: venue.id,
          venueDishId,
          dishId: dishId ?? null,
          rating,
        });
        router.refresh();
      } catch (err) {
        showToast(errorMessage(err));
      }
    },
    [guard, repo, router, showToast, venue.id, viewer]
  );

  const rate = useCallback(
    (dishId: string, rating: number) => {
      const dish = dishes.find((d) => d.id === dishId);
      if (dish?.venueDishId) void rateByVd(dish.venueDishId, rating, dish.id);
    },
    [dishes, rateByVd]
  );

  const saveNote = useCallback(
    async (
      target: RateTarget,
      next: {
        rating: number | null;
        tags: string[];
        note: string;
        visibility: LogVisibility;
        liked: boolean;
      }
    ) => {
      if (!guard() || !viewer) return;
      try {
        await repo.upsertDishLog(viewer.id, {
          venueId: venue.id,
          venueDishId: target.venueDishId,
          dishId: target.dishId ?? null,
          ...next,
        });
        setSheet(null);
        showToast('Saved');
        router.refresh();
      } catch (err) {
        showToast(errorMessage(err));
      }
    },
    [guard, repo, router, showToast, venue.id, viewer]
  );

  const sendFlag = useCallback(
    async (dish: Dish, type: ReportType, note: string) => {
      if (!guard() || !viewer) return;
      try {
        await repo.createReport({
          venueId: venue.id,
          dishId: dish.id,
          reporterId: viewer.id,
          type,
          note,
        });
        setSheet(null);
        showToast(`Flagged “${dish.name}” for review`);
        router.refresh();
      } catch (err) {
        showToast(errorMessage(err));
      }
    },
    [guard, repo, router, showToast, venue.id, viewer]
  );

  const vote = useCallback(
    async (choice: VerificationVote) => {
      if (!guard() || !viewer || !menu) return;
      try {
        await repo.voteMenuVerification(menu.id, viewer.id, choice);
        setSheet(null);
        showToast(choice === 'accurate' ? 'Thanks: marked still accurate' : 'Reported as changed');
        router.refresh();
      } catch (err) {
        showToast(errorMessage(err));
      }
    },
    [guard, menu, repo, router, showToast, viewer]
  );

  const rateLog =
    sheet?.kind === 'rate' ? logByVd.get(sheet.target.venueDishId) : undefined;

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <header className="relative h-44 w-full overflow-hidden bg-[#2F231C]">
        <div className="absolute inset-0 bg-gradient-to-t from-[#1E1510]/85 via-[#1E1510]/30 to-transparent" />
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 pt-3.5">
          <Link
            href="/venues"
            className="flex items-center gap-1.5 rounded-full bg-white/90 backdrop-blur px-2.5 py-1 shadow-sm"
          >
            <NotebookPen className="w-3.5 h-3.5 text-[#C85A32]" />
            <span className="text-[11px] font-bold tracking-tight text-[#231B16]">DishLog</span>
          </Link>
          {!viewer && (
            <Link
              href={`/login?next=/venue/${venue.slug}`}
              className="rounded-full bg-white/90 backdrop-blur px-3 py-1 text-[11px] font-bold text-[#231B16]"
            >
              Sign in
            </Link>
          )}
        </div>
        <div className="absolute bottom-3 left-4 right-4">
          <h1 className="text-lg font-extrabold tracking-tight text-white drop-shadow">{venue.name}</h1>
          <p className="text-[11px] text-white/80">
            {[
              kindLabel(venue.kindSlug),
              (venue.cuisines ?? []).map(cuisineLabel).filter(Boolean).join(', '),
              [venue.area, venue.city].filter(Boolean).join(', '),
            ]
              .filter(Boolean)
              .join(' · ')}
            {venue.isSample ? ' · Sample data' : ''}
          </p>
          {venue.verificationStatus === 'verified' && (
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#1E7E45]">
              <ShieldCheck className="w-3 h-3" /> Verified owner
            </span>
          )}
        </div>
      </header>

      {ownership && (
        <OwnPlaceButton
          venueId={venue.id}
          venueSlug={venue.slug}
          venueName={venue.name}
          signedIn={Boolean(viewer)}
          isMember={ownership.isMember}
          claim={ownership.claim}
          online={online}
          onToast={showToast}
        />
      )}

      {!online && (
        <div
          role="status"
          className="flex items-center justify-center gap-1.5 bg-[#231B16] px-3 py-1.5 text-[11px] font-semibold text-white"
        >
          <WifiOff className="w-3 h-3" /> Offline: cached menu, changes disabled
        </div>
      )}

      <nav className="border-b border-[#EBE4DA] bg-[#FAF7F2] sticky top-0 z-20">
        <div className="flex overflow-x-auto no-scrollbar px-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`nav-${t.id}`}
              type="button"
              aria-current={activeTab === t.id ? 'page' : undefined}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'flex items-center gap-2 px-4 py-3.5 text-xs font-bold tracking-tight transition',
                activeTab === t.id
                  ? 'text-[#C85A32] border-[#C85A32] border-b-2 bg-[#F9EBE4]'
                  : 'text-[#6E6259] border-b-2 border-transparent hover:text-[#231B16]'
              )}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </nav>

      <main id="appMain" className="flex-1 overflow-y-auto pb-24">
        <MenuTab
          active={activeTab === 'menu'}
          grouped={grouped}
          triedIds={triedIds}
          dishLogs={dishLogs}
          filter={filter}
          onFilterChange={setFilter}
          onToggleTried={toggleTried}
          onRate={rate}
          onNote={(dish) => {
            if (!dish.venueDishId) return;
            setSheet({
              kind: 'rate',
              target: { venueDishId: dish.venueDishId, name: dish.name, dishId: dish.id },
            });
          }}
          onFlag={(dish) => setSheet({ kind: 'flag', dish })}
          progress={progress}
          verification={verification}
          myVote={myVote}
          onVerify={() => setSheet({ kind: 'verify' })}
          ratings={ratingsByDishId}
        />
        {activeTab === 'menu' && (
          <>
            <DinerMissingDish
              venueId={venue.id}
              viewer={viewer}
              online={online}
              onToast={showToast}
            />
            <CommunityDishes
              proposals={proposals}
              viewerId={viewer?.id ?? null}
              online={online}
              onToast={showToast}
              ratings={ratings}
              logByVd={logByVd}
              onRate={(vd, rating) => void rateByVd(vd, rating)}
              onNote={(proposal) => {
                if (!proposal.venue_dish_id) return;
                setSheet({
                  kind: 'rate',
                  target: { venueDishId: proposal.venue_dish_id, name: proposal.name },
                });
              }}
            />
            {recentReviews.length > 0 && (
              <section className="px-4 pb-6 space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
                  Recent reviews
                </h3>
                {recentReviews.map((r) => (
                  <article key={r.id} className="rounded-xl bg-white border border-[#EBE4DA] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#231B16] truncate">
                        {r.handle ? (
                          <Link href={`/u/${r.handle}`} className="hover:underline">
                            {r.displayName}
                          </Link>
                        ) : (
                          r.displayName
                        )}
                        <span className="font-semibold text-[#6E6259]"> on {r.dishName}</span>
                      </span>
                      <span className="text-[11px] font-bold text-[#A64422] shrink-0">
                        {r.rating ? `★ ${r.rating}` : ''}
                      </span>
                    </div>
                    {r.note && (
                      <p className="text-[11px] text-[#5B4F46] mt-1 line-clamp-3">“{r.note}”</p>
                    )}
                    {r.likes > 0 && (
                      <p className="text-[10px] text-[#6E6259] mt-1">♥ {r.likes}</p>
                    )}
                  </article>
                ))}
              </section>
            )}
          </>
        )}
        {activeTab === 'table' && (
          <TableTab
            venueSlug={venue.slug}
            dishes={dishes}
            viewer={viewer}
            online={online}
            onToast={showToast}
          />
        )}
        {activeTab === 'picks' && (
          <PicksTab dishes={dishes} dishLogs={dishLogs} triedIds={triedIds} />
        )}
        {activeTab === 'profile' && (
          <ProfileTab
            dishes={dishes}
            dishLogs={dishLogs}
            triedIds={triedIds}
            verification={verification}
            visitedVenues={visitedVenues}
            viewer={viewer}
            online={online}
            onToast={showToast}
          />
        )}
      </main>

      <RateNoteSheet
        key={sheet?.kind === 'rate' ? sheet.target.venueDishId : 'none'}
        target={sheet?.kind === 'rate' ? sheet.target : null}
        rating={rateLog?.rating ?? null}
        tags={rateLog?.tags ?? []}
        note={rateLog?.note ?? ''}
        visibility={rateLog?.visibility ?? defaultVisibility}
        liked={rateLog?.liked ?? false}
        onSave={(next) => sheet?.kind === 'rate' && saveNote(sheet.target, next)}
        onClose={() => setSheet(null)}
      />
      <FlagSheet
        key={sheet?.kind === 'flag' ? sheet.dish.id : 'flag-none'}
        dish={sheet?.kind === 'flag' ? sheet.dish : null}
        onSubmit={(type, note) => sheet?.kind === 'flag' && sendFlag(sheet.dish, type, note)}
        onClose={() => setSheet(null)}
      />
      <VerifySheet
        open={sheet?.kind === 'verify'}
        counts={verification}
        myVote={myVote}
        canVote={Boolean(viewer) && triedIds.size > 0}
        onVote={vote}
        onClose={() => setSheet(null)}
      />
      <Toast open={toast !== null} message={toast ?? ''} onClose={() => setToast(null)} />
    </div>
  );
}
