export type NavId = 'discover' | 'feed' | 'table' | 'passport' | 'settings';

export interface NavDestination {
  id: NavId;
  href: string;
  label: string;
}

/** Bottom-nav slots, in order. Labels stay short so five fit on a 360px phone. */
export const NAV_DESTINATIONS: NavDestination[] = [
  { id: 'discover', href: '/venues', label: 'Discover' },
  { id: 'feed', href: '/feed', label: 'Feed' },
  { id: 'table', href: '/table', label: 'Table' },
  { id: 'passport', href: '/passport', label: 'Passport' },
  { id: 'settings', href: '/settings', label: 'Settings' },
];

const MATCHERS: Record<NavId, (path: string) => boolean> = {
  discover: (path) => path === '/venues' || path.startsWith('/venue/'),
  feed: (path) => path === '/feed' || path.startsWith('/feed/'),
  table: (path) => path === '/table' || path.startsWith('/table/'),
  passport: (path) => path === '/passport' || path.startsWith('/u/'),
  settings: (path) => path === '/settings' || path.startsWith('/settings/'),
};

/** Which bottom-nav slot owns this pathname. Owner console and login have none. */
export function activeNavId(pathname: string): NavId | null {
  const path = (pathname.split('?')[0] ?? '').replace(/\/+$/, '') || '/';
  for (const destination of NAV_DESTINATIONS) {
    if (MATCHERS[destination.id](path)) return destination.id;
  }
  return null;
}
