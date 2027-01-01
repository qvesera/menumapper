'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { NotebookPen, Plus, ShieldCheck, WifiOff } from 'lucide-react';
import { DEFAULT_MENU_FILTER, type MenuFilter } from '@/lib/dish-filter';
import { Toast } from '@/components/toast';
import { AppShell } from '@/components/ui/app-shell';
import { Banner, Card } from '@/components/ui/surface';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Avatar } from '@/components/ui/avatar';
import { Stars } from '@/components/ui/stars';
import { MenuTab } from '@/components/MenuTab';
import { PicksTab } from '@/components/PicksTab';
import { VenueHistoryTab } from '@/components/VenueHistoryTab';
import { DinerMissingDish } from '@/components/DinerMissingDish';
import { CommunityDishes } from '@/components/CommunityDishes';
import { OwnPlaceButton } from '@/components/OwnPlaceButton';
import { ShareButton } from '@/components/ShareButton';
import { RateNoteSheet, type RateTarget } from '@/components/RateNoteSheet';
import { FlagSheet, type ReportType } from '@/components/FlagSheet';
import {
  TableSessionProvider,
  useTableSession,
} from '@/components/table/TableSessionProvider';
import { createClient } from '@/lib/supabase/client';
import { SupabaseRepo } from '@/lib/supabase-repo';
import { useOnline } from '@/lib/use-online';
import type { VenueClaim } from '@/lib/claims';
import type { DishProposal } from '@/lib/community';
import type { Dish, DishLog, MenuVersion, Venue } from '@/lib/repo';
import type {
  LogVisibility,
  VerificationCounts,
  VerificationVote,
  VisitedVenue,
} from '@/lib/types';
import { freshnessLabel, voteLabel } from '@/lib/verification';
import { cuisineLabel, kindLabel } from '@/lib/taxonomy';
import { formatMenuPrice } from '@/lib/split';
import { placeLocation } from '@/lib/place';

type VenueTab = 'menu' | 'picks' | 'history';

type SheetState =
  | { kind: 'rate'; target: RateTarget }
  | { kind: 'flag'; dish: Dish }
  | null;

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
  const online = useOnline();
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((message: string) => setToast(message), []);

  return (
    <TableSessionProvider
      venueSlug={venue.slug}
      dishes={menu?.dishes ?? []}
      viewer={viewer}
      online={online}
      onToast={showToast}
    >
      <VenueScreen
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
        viewer={viewer}
        online={online}
        toast={toast}
        showToast={showToast}
        setToast={setToast}
      />
    </TableSessionProvider>
  );
}

interface VenueScreenProps extends VenueShellProps {
  online: boolean;
  toast: string | null;
  showToast: (message: string) => void;
  setToast: (value: string | null) => void;
}

function VenueScreen({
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
  online,
  toast,
  showToast,
  setToast,
}: VenueScreenProps) {
  const router = useRouter();
  const repo = useMemo(() => new SupabaseRepo(createClient()), []);
  const table = useTableSession();

  const dishes = useMemo(() => menu?.dishes ?? [], [menu]);
  const categories = useMemo(() => menu?.categories ?? [], [menu]);

  const [tab, setTab] = useState<VenueTab>('menu');
  const [filter, setFilter] = useState<MenuFilter>(DEFAULT_MENU_FILTER);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [missingOpen, setMissingOpen] = useState(false);

  const defaultVisibility: LogVisibility = viewer?.defaultLogVisibility ?? 'private';

  const tableQty = useMemo(() => {
    const counts: Record<string, number> = {};
    table.state?.items.forEach((item) => {
      if (item.dish_id) counts[item.dish_id] = (counts[item.dish_id] ?? 0) + item.qty;
    });
    return counts;
  }, [table.state]);
  const tableBadge = table.state?.items.reduce((sum, item) => sum + item.qty, 0) ?? 0;
  const addToTable = useCallback(
    (dish: Dish) => {
      if (table.state && table.isOpen) void table.addDish(dish.id);
      else router.push(`/table?venue=${venue.slug}`);
    },
    [router, table, venue.slug]
  );

  // Logs are keyed by stable dish identity; map them onto the current menu rows.
  const logByVd = useMemo(() => new Map(logs.map((l) => [l.venueDishId, l] as const)), [logs]);
  const dishLogs = useMemo(() => {
    const map = new Map<string, DishLog>();
    dishes.forEach((dish) => {
      const log = dish.venueDishId ? logByVd.get(dish.venueDishId) : undefined;
      if (log) map.set(dish.id, log);
    });
    return map;
  }, [dishes, logByVd]);
  const ratingsByDishId = useMemo(() => {
    const out: Record<string, { avg: number; count: number }> = {};
    dishes.forEach((dish) => {
      const rating = dish.venueDishId ? ratings[dish.venueDishId] : undefined;
      if (rating) out[dish.id] = rating;
    });
    return out;
  }, [dishes, ratings]);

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

  const toggleTriedVd = useCallback(
    async (venueDishId: string, dishId: string | null) => {
      if (!guard() || !viewer) return;
      try {
        if (logByVd.has(venueDishId)) {
          await repo.deleteDishLog(viewer.id, venueDishId);
        } else {
          await repo.upsertDishLog(viewer.id, {
            venueId: venue.id,
            venueDishId,
            dishId,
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

  const toggleTried = useCallback(
    (dish: Dish) => {
      if (dish.venueDishId) void toggleTriedVd(dish.venueDishId, dish.id);
    },
    [toggleTriedVd]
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
    (dish: Dish, rating: number) => {
      if (dish.venueDishId) void rateByVd(dish.venueDishId, rating, dish.id);
    },
    [rateByVd]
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
        showToast(choice === 'accurate' ? 'Thanks: marked still accurate' : 'Reported as changed');
        router.refresh();
      } catch (err) {
        showToast(errorMessage(err));
      }
    },
    [guard, menu, repo, router, showToast, viewer]
  );

  const openDish = useCallback(
    (dish: Dish) => {
      if (!dish.venueDishId) {
        showToast('This dish cannot be logged yet');
        return;
      }
      const categoryName = categories.find((c) => c.id === dish.categoryId)?.name;
      setSheet({
        kind: 'rate',
        target: {
          venueDishId: dish.venueDishId,
          name: dish.name,
          dishId: dish.id,
          meta: [categoryName, formatMenuPrice(dish.priceMinor)].filter(Boolean).join(' · '),
        },
      });
    },
    [categories, showToast]
  );

  const rateLog = sheet?.kind === 'rate' ? logByVd.get(sheet.target.venueDishId) : undefined;
  const sheetDish =
    sheet?.kind === 'rate' && sheet.target.dishId
      ? dishes.find((dish) => dish.id === sheet.target.dishId)
      : undefined;
  const metaParts = [
    placeLocation(venue.area, venue.city),
    (venue.cuisines ?? []).map(cuisineLabel).filter(Boolean).join(', ') || venue.cuisine,
    kindLabel(venue.kindSlug),
  ].filter(Boolean);

  return (
    <AppShell tableBadge={tableBadge}>
      <header className="relative">
        <div className="relative h-44 w-full overflow-hidden bg-[#2F231C]">
          {venue.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={venue.imageUrl}
              alt={`${venue.name} cover`}
              className="h-full w-full object-cover outline outline-1 -outline-offset-1 outline-black/10"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-full w-full bg-gradient-to-br from-[#3A2820] via-[#2F231C] to-[#1E1510]"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E1510]/85 via-[#1E1510]/30 to-transparent" />

          <div className="absolute left-0 right-0 top-0 flex items-center justify-between px-4 pt-3.5">
            <Link
              href="/venues"
              className="flex items-center gap-1.5 rounded-full bg-card/90 px-2.5 py-1 shadow-sm backdrop-blur"
            >
              <NotebookPen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span className="text-[11px] font-bold tracking-tight text-ink">DishLog</span>
            </Link>
            <div className="flex items-center gap-2">
              <ShareButton
                target={{
                  kind: 'venue',
                  slug: venue.slug,
                  name: venue.name,
                  detail: placeLocation(venue.area, venue.city),
                }}
                label={`Share ${venue.name}`}
                onToast={showToast}
              />
              <button
                type="button"
                onClick={() => {
                  setTab('menu');
                  setMissingOpen(true);
                }}
                className="flex items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-transform duration-150 active:scale-[0.96]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Item
              </button>
              {viewer ? (
                <Link href="/passport" aria-label="Your passport" className="tap-target rounded-full">
                  <Avatar
                    name={viewer.displayName || viewer.email}
                    seed={viewer.id}
                    className="ring-2 ring-white/40"
                  />
                </Link>
              ) : (
                <Link
                  href={`/login?next=/venue/${venue.slug}`}
                  className="rounded-full bg-card/90 px-3 py-1.5 text-[11px] font-bold text-ink backdrop-blur"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>

          <div className="absolute bottom-3 left-4 right-4 text-white">
            <div className="flex items-center gap-1.5">
              <h1 className="text-xl font-bold leading-tight tracking-tight">{venue.name}</h1>
              {venue.verificationStatus === 'verified' && (
                <span
                  title="Verified owner account"
                  className="inline-flex items-center justify-center rounded-full bg-verified p-0.5"
                >
                  <ShieldCheck className="h-3 w-3 text-white" aria-hidden="true" />
                </span>
              )}
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-white/85">
              {metaParts.map((part, index) => (
                <span key={part} className="flex items-center gap-1.5">
                  {index > 0 && <span aria-hidden="true">•</span>}
                  <span>{part}</span>
                </span>
              ))}
              {venue.isSample && (
                <span className="rounded-full bg-card/20 px-2 py-0.5 text-[10px] font-semibold">
                  Sample data
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-line bg-strip px-4 py-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-verified" aria-hidden="true" />
            <p className="truncate text-[11px] font-medium text-ink-muted">
              {freshnessLabel(verification.freshness, verification)}
              {myVote ? ` · ${voteLabel(myVote)}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              id="btnVerifyYes"
              type="button"
              onClick={() => void vote('accurate')}
              className="rounded-full border border-line bg-card px-2.5 py-0.5 text-[10px] font-semibold text-verified transition-colors duration-150 hover:bg-[var(--success-bg)]"
            >
              Still accurate?
            </button>
            <button
              id="btnVerifyFlag"
              type="button"
              onClick={() => void vote('changed')}
              className="rounded-full border border-line bg-card px-2 py-0.5 text-[10px] font-semibold text-accent-dark transition-colors duration-150 hover:bg-accent-soft"
            >
              Changed
            </button>
          </div>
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
        <Banner tone="offline" role="status">
          <WifiOff className="h-3 w-3" aria-hidden="true" /> Offline: cached menu, changes disabled
        </Banner>
      )}

      <div className="sticky top-0 z-20 border-b border-line bg-cream/95 px-4 py-2 backdrop-blur">
        <SegmentedControl
          value={tab}
          segments={[
            { id: 'menu', label: 'Menu' },
            { id: 'picks', label: 'Picks' },
            { id: 'history', label: 'History' },
          ]}
          onChange={setTab}
          label="Venue views"
        />
      </div>

      <main>
        {tab === 'menu' && (
          <>
            <MenuTab
              active
              dishes={dishes}
              categories={categories}
              dishLogs={dishLogs}
              ratings={ratingsByDishId}
              filter={filter}
              onFilterChange={setFilter}
              onToggleTried={toggleTried}
              onRate={rate}
              onOpen={openDish}
              onAddToTable={addToTable}
              tableQty={tableQty}
              tableHref={`/table?venue=${venue.slug}`}
            />
            <div className="mt-4 space-y-4">
              <CommunityDishes
                proposals={proposals}
                viewerId={viewer?.id ?? null}
                online={online}
                onToast={showToast}
                ratings={ratings}
                logByVd={logByVd}
                onRate={(venueDishId, rating) => void rateByVd(venueDishId, rating)}
                onNote={(proposal) => {
                  if (!proposal.venue_dish_id) return;
                  setSheet({
                    kind: 'rate',
                    target: {
                      venueDishId: proposal.venue_dish_id,
                      name: proposal.name,
                      meta: formatMenuPrice(proposal.price_minor),
                    },
                  });
                }}
              />
              <DinerMissingDish
                venueId={venue.id}
                viewer={viewer ? { id: viewer.id } : null}
                online={online}
                onToast={showToast}
                open={missingOpen}
                onClose={() => setMissingOpen(false)}
                hideTrigger
              />
              {recentReviews.length > 0 && (
                <section className="space-y-2 px-4 pb-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                    Recent reviews
                  </h3>
                  {recentReviews.map((review) => (
                    <Card key={review.id} className="space-y-1.5 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar
                            name={review.displayName}
                            seed={review.handle ?? review.id}
                            size="sm"
                          />
                          <span className="truncate text-[11px] font-bold text-ink">
                            {review.handle ? (
                              <Link href={`/u/${review.handle}`} className="hover:underline">
                                {review.displayName}
                              </Link>
                            ) : (
                              review.displayName
                            )}
                            <span className="font-semibold text-ink-muted"> on {review.dishName}</span>
                          </span>
                        </div>
                        {review.rating ? <Stars value={review.rating} /> : null}
                      </div>
                      {review.note && (
                        <p className="text-[11px] leading-relaxed text-ink-muted">“{review.note}”</p>
                      )}
                      {review.likes > 0 && <p className="text-[10px] text-ink-muted">♥ {review.likes}</p>}
                    </Card>
                  ))}
                </section>
              )}
            </div>
          </>
        )}
        {tab === 'picks' && <PicksTab dishes={dishes} dishLogs={dishLogs} />}
        {tab === 'history' && (
          <VenueHistoryTab
            dishes={dishes}
            dishLogs={dishLogs}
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
        tried={Boolean(rateLog)}
        onToggleTried={() => {
          if (sheet?.kind === 'rate') {
            void toggleTriedVd(sheet.target.venueDishId, sheet.target.dishId ?? null);
          }
        }}
        onFlag={sheetDish ? () => setSheet({ kind: 'flag', dish: sheetDish }) : undefined}
        onSave={(next) => sheet?.kind === 'rate' && saveNote(sheet.target, next)}
        onClose={() => setSheet(null)}
      />
      <FlagSheet
        key={sheet?.kind === 'flag' ? sheet.dish.id : 'flag-none'}
        dish={sheet?.kind === 'flag' ? sheet.dish : null}
        onSubmit={(type, note) => sheet?.kind === 'flag' && sendFlag(sheet.dish, type, note)}
        onClose={() => setSheet(null)}
      />
      <Toast open={toast !== null} message={toast ?? ''} onClose={() => setToast(null)} />
    </AppShell>
  );
}
