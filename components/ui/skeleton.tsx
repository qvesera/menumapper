import * as React from 'react';
import { cn } from '@/components/ui/utils';

/**
 * Loading placeholders for the route `loading.tsx` files. Every block is
 * decorative; the wrapper carries `role="status"` and an `sr-only` label so a
 * screen reader hears "Loading" instead of a pile of empty divs. The global
 * reduced-motion rule in app/globals.css already stops the pulse.
 */
export function Skeleton({ className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-xl bg-strip', className)}
      {...rest}
    />
  );
}

/** One card-shaped placeholder: a title line plus body lines. */
export function CardSkeleton({
  lines = 2,
  className,
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={cn('rounded-2xl border border-line bg-card p-3.5 shadow-card', className)}>
      <Skeleton className="h-3 w-1/3" />
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton
          key={index}
          className={cn('mt-2 h-2.5', index === lines - 1 ? 'w-2/3' : 'w-full')}
        />
      ))}
    </div>
  );
}

/** Screen placeholder: a stack of cards, for list screens. */
export function ScreenSkeleton({
  cards = 3,
  announce = 'Loading',
}: {
  cards?: number;
  announce?: string;
}) {
  return (
    <div role="status" aria-live="polite" className="space-y-3 px-4 py-4">
      <span className="sr-only">{announce}</span>
      {Array.from({ length: cards }).map((_, index) => (
        <CardSkeleton key={index} />
      ))}
    </div>
  );
}

/** Venue placeholder: the cover, the freshness strip, then dish cards. */
export function VenueSkeleton({ announce = 'Loading venue' }: { announce?: string }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{announce}</span>
      <Skeleton className="h-44 w-full rounded-none" />
      <div className="space-y-3 px-4 py-3.5">
        <Skeleton className="h-11 w-full" />
        <CardSkeleton />
        <CardSkeleton lines={3} />
        <CardSkeleton lines={3} />
      </div>
    </div>
  );
}
