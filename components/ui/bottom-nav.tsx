'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookmarkCheck, Compass, Rss, Settings, Users, type LucideIcon } from 'lucide-react';
import { NAV_DESTINATIONS, activeNavId, type NavId } from '@/lib/nav';
import { cn } from '@/components/ui/utils';

const ICONS: Record<NavId, LucideIcon> = {
  discover: Compass,
  feed: Rss,
  table: Users,
  passport: BookmarkCheck,
  settings: Settings,
};

/** Fixed five-slot app bar. The active slot is derived from the pathname. */
export function BottomNav({ tableBadge = 0 }: { tableBadge?: number }) {
  const pathname = usePathname() ?? '';
  const active = activeNavId(pathname);

  return (
    <nav
      aria-label="Primary"
      className="bottom-nav fixed bottom-0 left-1/2 z-40 w-full max-w-[440px] -translate-x-1/2 border-t border-[#E8E0D5] bg-white/95 px-2 pt-2 shadow-nav backdrop-blur"
    >
      <ul className="grid grid-cols-5 gap-1">
        {NAV_DESTINATIONS.map((destination) => {
          const Icon = ICONS[destination.id];
          const isActive = active === destination.id;
          const badge = destination.id === 'table' && tableBadge > 0 ? tableBadge : null;
          return (
            <li key={destination.id}>
              <Link
                href={destination.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-[transform,background-color,color] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isActive ? 'bg-accent-soft text-accent' : 'text-ink-muted hover:text-ink'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{destination.label}</span>
                {badge !== null && (
                  <span className="absolute right-2 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold tabular-nums text-white">
                    {badge}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
