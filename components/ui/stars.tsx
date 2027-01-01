import { Star } from 'lucide-react';
import { cn } from '@/components/ui/utils';

const SIZES = {
  sm: 'h-3.5 w-3.5',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
} as const;

export interface StarsProps {
  value: number;
  max?: number;
  /** Omit for a read-only display. */
  onChange?: (next: number) => void;
  label?: string;
  size?: keyof typeof SIZES;
  className?: string;
}

/** Read-only stars (role img) or a tappable 5-star row for rating a dish. */
export function Stars({ value, max = 5, onChange, label = 'Rating', size = 'sm', className }: StarsProps) {
  const stars = Array.from({ length: max }, (_, index) => index + 1);

  if (!onChange) {
    return (
      <span role="img" aria-label={`${value} out of ${max} stars`} className={cn('inline-flex items-center gap-0.5', className)}>
        {stars.map((star) => (
          <Star
            key={star}
            aria-hidden="true"
            className={cn(SIZES[size], star <= value ? 'fill-star text-star' : 'text-[#D3C8BA]')}
          />
        ))}
      </span>
    );
  }

  return (
    <span role="group" aria-label={label} className={cn('inline-flex items-center gap-0.5', className)}>
      {stars.map((star) => (
        <button
          key={star}
          type="button"
          aria-label={`${star} star${star === 1 ? '' : 's'}`}
          aria-pressed={value === star}
          onClick={() => onChange(star)}
          className="tap-target rounded-full p-0.5 transition-transform duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Star
            aria-hidden="true"
            className={cn(SIZES[size], star <= value ? 'fill-star text-star' : 'text-[#D3C8BA]')}
          />
        </button>
      ))}
    </span>
  );
}
