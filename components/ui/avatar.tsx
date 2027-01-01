import { avatarTone, initialsFor } from '@/lib/avatar';
import { cn } from '@/components/ui/utils';

const SIZES = {
  sm: 'h-7 w-7 text-[10px] rounded-full',
  md: 'h-9 w-9 text-[11px] rounded-full',
  lg: 'h-12 w-12 text-sm rounded-2xl',
} as const;

/** Decorative initials bubble. Names are always rendered next to it. */
export function Avatar({
  name,
  seed,
  size = 'md',
  className,
}: {
  name: string;
  seed?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-bold text-white',
        avatarTone(seed ?? name),
        SIZES[size],
        className
      )}
    >
      {initialsFor(name)}
    </span>
  );
}
