import * as React from 'react';
import { cn } from '@/components/ui/utils';

export function Card({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-2xl border border-line bg-card p-3.5 shadow-card', className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export type StatTone = 'ink' | 'accent' | 'verified';

const STAT_TONES: Record<StatTone, string> = {
  ink: 'text-ink',
  accent: 'text-accent',
  verified: 'text-verified',
};

export function StatCard({
  label,
  value,
  tone = 'ink',
  className,
}: {
  label: string;
  value: React.ReactNode;
  tone?: StatTone;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-line bg-card px-3 py-3 text-center shadow-card',
        className
      )}
    >
      <p className={cn('text-lg font-extrabold leading-tight tabular-nums', STAT_TONES[tone])}>
        {value}
      </p>
      <p className="mt-0.5 text-[10px] font-medium text-ink-muted">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  className,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-line bg-card px-5 py-8 text-center shadow-card',
        className
      )}
    >
      <p className="text-sm font-bold text-ink">{title}</p>
      {body && <p className="mt-1 text-xs text-ink-muted">{body}</p>}
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  );
}

export type BannerTone = 'neutral' | 'offline' | 'success' | 'danger';

const BANNER_TONES: Record<BannerTone, string> = {
  neutral: 'bg-strip text-ink',
  offline: 'bg-ink text-cream',
  success: 'border-y border-[var(--success-line)] bg-[var(--success-bg)] text-verified',
  danger: 'bg-accent-soft text-danger',
};

/** Full-width strip for freshness, offline state, claim status and form errors. */
export function Banner({
  tone = 'neutral',
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { tone?: BannerTone }) {
  return (
    <div
      className={cn('flex items-center gap-1.5 px-4 py-2 text-[11px] font-semibold', BANNER_TONES[tone], className)}
      {...rest}
    >
      {children}
    </div>
  );
}
