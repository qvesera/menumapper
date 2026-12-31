'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { NotebookPen, Share2, Plus, Settings } from 'lucide-react';
import { TABLE_PEOPLE } from '@/lib/menu';
import {
  filterAndSortDishes,
  groupByCategory,
  computeProgress,
  type DishFilter,
  DEFAULT_FILTER,
} from '@/lib/dish-filter';
import { cn } from '@/components/ui/utils';
import { Sheet } from '@/components/sheet';
import { Toast } from '@/components/toast';
import { repo, type Dish, type Venue } from '@/lib/repo';
import { MenuTab } from '@/components/MenuTab';
import { TableTab } from '@/components/TableTab';
import { PicksTab } from '@/components/PicksTab';
import { ProfileTab } from '@/components/ProfileTab';

const TABS: { id: string; label: string; icon: ReactNode }[] = [
  { id: 'menu', label: 'Menu', icon: <NotebookPen className="w-4 h-4" /> },
  { id: 'table', label: 'Table', icon: <Share2 className="w-4 h-4" /> },
  { id: 'picks', label: 'Picks', icon: <Plus className="w-4 h-4" /> },
  { id: 'profile', label: 'Profile', icon: <Settings className="w-4 h-4" /> },
];

interface VenueShellProps {
  venue: Venue;
  dishes: Dish[];
  userId: string;
}

export function VenueShell({ venue, dishes, userId }: VenueShellProps) {
  const [activeTab, setActiveTab] = useState<'menu' | 'table' | 'picks' | 'profile'>('menu');
  const [filter, setFilter] = useState<DishFilter>(DEFAULT_FILTER);
  const [triedIds, setTriedIds] = useState<Set<string>>(new Set());
  const [dishLogs, setDishLogs] = useState<Map<string, any>>(new Map());
  const [verifyCount, setVerifyCount] = useState(14);
  const [flaggedCount, setFlaggedCount] = useState(0);
  const [toast, setToast] = useState<{ message: string } | null>(null);

  const tableRef = useRef<{
    roomCode: string;
    members: string[];
    items: { id: string; dishId: string; name: string; priceMinor: number; qty: number; addedBy: string; splitWith: string[] }[];
    splitMode: 'equal' | 'per-item' | 'item';
  }>({
    roomCode: '4827',
    members: TABLE_PEOPLE,
    items: [],
    splitMode: 'equal',
  });

  const showToast = useCallback((message: string) => {
    setToast({ message });
    setTimeout(() => setToast(null), 2500);
  }, []);

  useEffect(() => {
    repo.listDishLogs(userId, venue.id).then((logs) => {
      const map = new Map<string, any>();
      logs.forEach((l) => map.set(l.dishId, l));
      setDishLogs(map);
      setTriedIds(new Set(logs.map((l) => l.dishId)));
    });
  }, [userId, venue.id]);

  const progress = useMemo(() => computeProgress(dishes, triedIds), [triedIds, dishes]);
  const filteredDishes = useMemo(
    () => filterAndSortDishes(dishes, filter),
    [dishes, filter]
  );

  // Build category list from dishes preserving first-seen order + position
  const categories = useMemo(() => {
    const seen = new Set<string>();
    const out: { id: string; name: string; position: number }[] = [];
    dishes.forEach((d) => {
      if (!seen.has(d.categoryId)) {
        seen.add(d.categoryId);
        out.push({ id: d.categoryId, name: d.categoryId, position: d.position });
      }
    });
    return out.sort((a, b) => a.position - b.position);
  }, [dishes]);

  const grouped = useMemo(
    () => groupByCategory(filteredDishes, categories),
    [filteredDishes, categories]
  );

  const handleToggleTried = useCallback(
    async (dish: Dish) => {
      const next = new Set(triedIds);
      const willTry = !next.has(dish.id);
      if (willTry) next.add(dish.id);
      else next.delete(dish.id);
      setTriedIds(next);

      const existing = dishLogs.get(dish.id);
      await repo.upsertDishLog(userId, {
        venueId: venue.id,
        dishId: dish.id,
        rating: existing?.rating ?? null,
        tags: existing?.tags ?? [],
        note: existing?.note ?? '',
        source: 'manual',
      });
      setDishLogs((prev) => {
        const m = new Map(prev);
        if (willTry) {
          m.set(dish.id, {
            ...(existing ?? {
              id: '', userId, venueId: venue.id, dishId: dish.id,
              rating: null, tags: [], note: '', triedAt: '', source: 'manual',
            }),
            dishId: dish.id,
          });
        } else {
          m.delete(dish.id);
        }
        return m;
      });
    },
    [dishLogs, triedIds, userId, venue.id]
  );

  const handleRate = useCallback(
    async (dishId: string, rating: number) => {
      const existing = dishLogs.get(dishId);
      await repo.upsertDishLog(userId, {
        venueId: venue.id,
        dishId,
        rating,
        tags: existing?.tags ?? [],
        note: existing?.note ?? '',
        source: 'manual',
      });
      setDishLogs((prev) => {
        const m = new Map(prev);
        m.set(dishId, {
          ...(existing ?? {
            id: '', userId, venueId: venue.id, dishId,
            rating: null, tags: [], note: '', triedAt: '', source: 'manual',
          }),
          rating,
        });
        return m;
      });
    },
    [dishLogs, userId, venue.id]
  );

  const handleFlag = useCallback(async (dish: Dish) => {
    setFlaggedCount((c) => c + 1);
    showToast(`Flagged "${dish.name}" for review`);
  }, [showToast]);

  const handleVerify = useCallback(() => {
    setVerifyCount((c) => c + 1);
    showToast('Menu marked as still accurate');
  }, [showToast]);

  const handleFilterChange = useCallback((next: DishFilter) => setFilter(next), []);

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <header className="relative h-44 w-full overflow-hidden bg-[#2F231C]">
        <div className="absolute inset-0 bg-gradient-to-t from-[#1E1510]/85 via-[#1E1510]/30 to-transparent" />
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 pt-3.5">
          <div className="flex items-center gap-1.5 rounded-full bg-white/90 backdrop-blur px-2.5 py-1 shadow-sm">
            <NotebookPen className="w-3.5 h-3.5 text-[#C85A32]" />
            <span className="text-[11px] font-bold tracking-tight text-[#231B16]">DishLog</span>
          </div>
          <button
            id="btnShareRestaurant"
            type="button"
            aria-label="Share restaurant picks"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#231B16] backdrop-blur shadow-sm active:scale-95 transition"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      <nav className="border-b border-[#EBE4DA] bg-[#FAF7F2] sticky top-44 z-20">
        <div className="flex overflow-x-auto no-scrollbar px-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`nav-${t.id}`}
              onClick={() => setActiveTab(t.id as any)}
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
          {activeTab === 'table' && (
            <span
              id="navTableBadge"
              className={cn(
                'absolute top-0.5 right-3 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C85A32] px-1 text-[9px] font-bold text-white',
                tableRef.current.items.reduce((a, b) => a + b.qty, 0) === 0 ? 'hidden' : ''
              )}
            >
              {tableRef.current.items.reduce((a, b) => a + b.qty, 0)}
            </span>
          )}
        </div>
      </nav>

      <main id="appMain" className="flex-1 overflow-y-auto pb-24">
        <MenuTab
          active={activeTab === 'menu'}
          grouped={grouped}
          categories={categories}
          triedIds={triedIds}
          dishLogs={dishLogs}
          filter={filter}
          onFilterChange={handleFilterChange}
          onToggleTried={handleToggleTried}
          onRate={handleRate}
          onFlag={handleFlag}
          progress={progress}
          verifyCount={verifyCount}
          onVerify={handleVerify}
        />
        {activeTab === 'table' && (
          <TableTab
            table={tableRef.current}
            dishes={dishes}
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
            verifyCount={verifyCount}
            flaggedCount={flaggedCount}
          />
        )}
      </main>

      <Sheet />
      <Toast open={!!toast} message={toast?.message ?? ''} onClose={() => setToast(null)} />
    </div>
  );
}
