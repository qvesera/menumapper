export type NavId = 'feed' | 'discover' | 'table' | 'passport';

export interface NavDestination {
  id: NavId;
  href: string;
  label: string;
}

/**
 * Bottom-nav slots, in order. Four of them: Settings is not a slot, it opens
 * from the passport page (it edits the signed-in diner's own account), so the
 * bar holds the four places a diner moves between.
 */
export const NAV_DESTINATIONS: NavDestination[] = [
  { id: 'feed', href: '/feed', label: 'Feed' },
  { id: 'discover', href: '/venues', label: 'Discover' },
  { id: 'table', href: '/table', label: 'Table' },
  { id: 'passport', href: '/passport', label: 'Passport' },
];

const MATCHERS: Record<NavId, (path: string) => boolean> = {
  feed: (path) => path === '/feed' || path.startsWith('/feed/'),
  discover: (path) => path === '/venues' || path.startsWith('/venue/'),
  table: (path) => path === '/table' || path.startsWith('/table/'),
  // Settings belongs to the passport: it edits your own profile and privacy.
  passport: (path) =>
    path === '/passport' ||
    path.startsWith('/u/') ||
    path === '/settings' ||
    path.startsWith('/settings/'),
};

/** Which bottom-nav slot owns this pathname. Owner console and login have none. */
export function activeNavId(pathname: string): NavId | null {
  const path = (pathname.split('?')[0] ?? '').replace(/\/+$/, '') || '/';
  for (const destination of NAV_DESTINATIONS) {
    if (MATCHERS[destination.id](path)) return destination.id;
  }
  return null;
}

