import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, NotebookPen } from 'lucide-react';
import { BottomNav } from '@/components/ui/bottom-nav';
import { cn } from '@/components/ui/utils';

interface AppShellProps {
  children: React.ReactNode;
  /** Optional bar rendered above the scroll area. */
  header?: React.ReactNode;
  /** Set false on focused screens (owner console, login). */
  nav?: boolean;
  tableBadge?: number;
  className?: string;
}

/** The 440px phone column with the app bottom navigation. */
export function AppShell({ children, header, nav = true, tableBadge, className }: AppShellProps) {
  return (
    <div className={cn('app-shell min-h-screen flex flex-col', className)}>
      {header}
      <div className={cn('flex-1', nav && 'pb-nav')}>{children}</div>
      {nav && <BottomNav tableBadge={tableBadge} />}
    </div>
  );
}

interface AppBarProps {
  title?: React.ReactNode;
  brand?: boolean;
  backHref?: string;
  backLabel?: string;
  right?: React.ReactNode;
  className?: string;
}

/** Sticky top bar for app-level screens. */
export function AppBar({
  title,
  brand,
  backHref,
  backLabel = 'Back',
  right,
  className,
}: AppBarProps) {
  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-cream/95 px-4 py-2.5 backdrop-blur',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {backHref && (
          <Link
            href={backHref}
            aria-label={backLabel}
            className="-ml-1 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-accent-soft hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
        {brand && (
          <Link
            href="/venues"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 shadow-sm ring-1 ring-line"
          >
            <NotebookPen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span className="text-[11px] font-bold tracking-tight text-ink">DishLog</span>
          </Link>
        )}
        {title && <h1 className="truncate text-sm font-extrabold tracking-tight text-ink">{title}</h1>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-1.5">{right}</div>}
    </header>
  );
}
