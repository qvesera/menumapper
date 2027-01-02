import * as React from 'react';
import { cn } from '@/components/ui/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition-[transform,background-color,border-color,color,opacity,box-shadow] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-cream disabled:pointer-events-none disabled:opacity-50';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-white shadow-sm hover:bg-accent-dark',
  secondary: 'border border-line bg-card text-ink hover:bg-cream',
  ghost: 'bg-transparent text-ink hover:bg-accent-soft',
  danger: 'border border-line bg-card text-danger hover:bg-accent-soft',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-[11px]',
  md: 'min-h-11 px-4 py-2.5 text-xs',
  lg: 'min-h-12 px-5 py-3 text-sm',
};

/** Class string for links and other elements that must look like a button. */
export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string
): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: icon-only controls need an accessible name. */
  label: string;
  tone?: 'light' | 'plain';
}

/** Class string for a link that must look like an icon button (e.g. a gear). */
export function iconButtonClass(tone: 'light' | 'plain' = 'light', className?: string): string {
  return cn(
    'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-[transform,background-color,color] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-50',
    tone === 'light' ? 'bg-card/90 text-ink shadow-sm backdrop-blur' : 'text-ink hover:bg-accent-soft',
    className
  );
}

export function IconButton({ label, tone = 'light', className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={iconButtonClass(tone, className)}
      {...rest}
    />
  );
}
