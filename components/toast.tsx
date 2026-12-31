'use client';

import { useEffect } from 'react';
import { cn } from '@/components/ui/utils';

interface ToastProps {
  open: boolean;
  message: string;
  onClose: () => void;
}

export function Toast({ open, message, onClose }: ToastProps) {
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(onClose, 2500);
    return () => clearTimeout(t);
  }, [open, onClose]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('toast', open && 'show')}
    >
      {message}
    </div>
  );
}
