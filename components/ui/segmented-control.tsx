import { cn } from '@/components/ui/utils';

export interface Segment<T extends string> {
  id: T;
  label: string;
  count?: number | string;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  segments: Segment<T>[];
  onChange: (next: T) => void;
  label: string;
  className?: string;
}

/** In-page view switch (Menu / Picks / History, split mode, owner tabs). */
export function SegmentedControl<T extends string>({
  value,
  segments,
  onChange,
  label,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn('grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-strip p-1', className)}>
      {segments.map((segment) => {
        const active = segment.id === value;
        return (
          <button
            key={segment.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(segment.id)}
            className={cn(
              'tap-target rounded-lg py-1.5 text-[11px] font-bold transition-[transform,background-color,color,box-shadow] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              active
                ? 'bg-card text-accent shadow-sm dark:bg-selected dark:text-selected-ink'
                : 'text-ink-muted hover:text-ink'
            )}
          >
            {segment.label}
            {segment.count !== undefined && (
              <span
                className={cn(
                  'ml-1 tabular-nums',
                  active ? 'text-ink-muted dark:text-selected-ink/70' : 'text-ink-muted'
                )}
              >
                {segment.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
