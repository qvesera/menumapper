import * as React from 'react';
import { cn } from '@/components/ui/utils';

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  count?: number | string;
}

/** Filter chip. Dark when active, matching the POC's smart filter row. */
export function Chip({ active = false, count, className, children, type = 'button', ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(
        'tap-target inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-50',
        active ? 'border-selected bg-selected text-selected-ink' : 'border-line bg-card text-ink-muted hover:border-accent',
        className
      )}
      {...rest}
    >
      {children}
      {count !== undefined && (
        <span className={cn('font-bold tabular-nums', active ? 'text-selected-ink/80' : 'text-ink-muted')}>
          {count}
        </span>
      )}
    </button>
  );
}

export type TagTone = 'neutral' | 'accent' | 'verified' | 'community';

const TAG_TONES: Record<TagTone, string> = {
  neutral: 'bg-strip text-ink-muted',
  accent: 'bg-accent-soft text-accent-dark',
  verified: 'bg-[var(--success-bg)] text-verified',
  community: 'bg-[#EEF2FF] text-[#374EA2]',
};

/** Read-only label: badges, quick tags, statuses. */
export function Tag({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: TagTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold',
        TAG_TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
