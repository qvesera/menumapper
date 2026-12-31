'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { NotebookPen, Share2, Plus, Settings, WifiOff } from 'lucide-react';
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
import type { DishProposal } from '@/lib/community';
import { PicksTab } from '@/components/PicksTab';
import { ProfileTab } from '@/components/ProfileTab';
import { RateNoteSheet } from '@/components/RateNoteSheet';
import { FlagSheet, type ReportType } from '@/components/FlagSheet';
import { VerifySheet } from '@/components/VerifySheet';
import { createClient } from '@/lib/supabase/client';
import { SupabaseRepo } from '@/lib/supabase-repo';
import { useOnline } from '@/lib/use-online';
import type { Dish, DishLog, MenuVersion, Venue } from '@/lib/repo';
import type { VerificationCounts, VerificationVote, VisitedVenue } from '@/lib/types';
import { cuisineLabel, kindLabel } from '@/lib/taxonomy';

type SheetState =
  | { kind: 'rate'; dish: Dish }
  | { kind: 'flag'; dish: Dish }
  | { kind: 'verify' }
  | null;

const TABS: { id: 'menu' | 'table' | 'picks' | 'profile'; label: string; icon: React.ReactNode }[] = [
  { id: 'menu', label: 'Menu', icon: <NotebookPen className="w-4 h-4" /> },
  { id: 'table', label: 'Table', icon: <Share2 className="w-4 h-4" /> },
  { id: 'picks', label: 'Picks', icon: <Plus className="w-4 h-4" /> },
  { id: 'profile', label: 'Profile', icon: <Settings className="w-4 h-4" /> },
];

export interface VenueShellProps {
  venue: Venue;
  menu: MenuVersion | null;
  logs: DishLog[];
  verification: VerificationCounts;
  myVote: VerificationVote | null;
  visitedVenues: VisitedVenue[];
  proposals: DishProposal[];
  viewer: { id: string; email: string; displayName: string } | null;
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

  const dishLogs = useMemo(() => new Map(logs.map((l) => [l.dishId, l] as const)), [logs]);
  const triedIds = useMemo(() => new Set(logs.map((l) => l.dishId)), [logs]);
  const progress = useMemo(() => computeProgress(dishes, triedIds), [dishes, triedIds]);
  const filtered = useMemo(() => filterAndSortDishes(dishes, filter), [dishes, filter]);
  const grouped = useMemo(() => groupByCategory(filtered, categories), [filtered, categories]);

  const guard = useCallback(() => {
    if (!viewer) {
      showToast('Sign in to keep your dish log');
      return false;
    }
    if (!online) {
      showToast('Offline — changes are read-only');
      return false;
    }
    return true;
  }, [viewer, online, showToast]);

  const toggleTried = useCallback(
    async (dish: Dish) => {
      if (!guard() || !viewer) return;
      try {
        if (dishLogs.has(dish.id)) {
          await repo.deleteDishLog(viewer.id, dish.id);
        } else {
          await repo.upsertDishLog(viewer.id, { venueId: venue.id, dishId: dish.id });
        }
        router.refresh();
      } catch (err) {
        showToast(errorMessage(err));
      }
    },
    [dishLogs, guard, repo, router, showToast, venue.id, viewer]
  );

  const rate = useCallback(
    async (dishId: string, rating: number) => {
      if (!guard() || !viewer) return;
      try {
        await repo.upsertDishLog(viewer.id, { venueId: venue.id, dishId, rating });
        router.refresh();
      } catch (err) {
        showToast(errorMessage(err));
      }
    },
    [guard, repo, router, showToast, venue.id, viewer]
  );

  const saveNote = useCallback(
    async (dish: Dish, next: { rating: number | null; tags: string[]; note: string }) => {
      if (!guard() || !viewer) return;
      try {
        await repo.upsertDishLog(viewer.id, {
          venueId: venue.id,
          dishId: dish.id,
          rating: next.rating,
          tags: next.tags,
          note: next.note,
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
        showToast(choice === 'accurate' ? 'Thanks — marked still accurate' : 'Reported as changed');
        router.refresh();
      } catch (err) {
        showToast(errorMessage(err));
      }
    },
    [guard, menu, repo, router, showToast, viewer]
  );

  const sheetDishLog = sheet?.kind === 'rate' ? dishLogs.get(sheet.dish.id) : undefined;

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
        </div>
      </header>

      {!online && (
        <div
          role="status"
          className="flex items-center justify-center gap-1.5 bg-[#231B16] px-3 py-1.5 text-[11px] font-semibold text-white"
        >
          <WifiOff className="w-3 h-3" /> Offline — cached menu, changes disabled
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
          onNote={(dish) => setSheet({ kind: 'rate', dish })}
          onFlag={(dish) => setSheet({ kind: 'flag', dish })}
          progress={progress}
          verification={verification}
          myVote={myVote}
          onVerify={() => setSheet({ kind: 'verify' })}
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
            />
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
        key={sheet?.kind === 'rate' ? sheet.dish.id : 'none'}
        dish={sheet?.kind === 'rate' ? sheet.dish : null}
        rating={sheetDishLog?.rating ?? null}
        tags={sheetDishLog?.tags ?? []}
        note={sheetDishLog?.note ?? ''}
        onSave={(next) => sheet?.kind === 'rate' && saveNote(sheet.dish, next)}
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
