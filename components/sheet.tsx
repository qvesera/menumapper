'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/components/ui/utils';

interface SheetProps {
  open?: boolean;
  onClose?: () => void;
  children?: React.ReactNode;
}

export function Sheet({
  open = false,
  onClose = () => {},
  children,
}: SheetProps) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  return (
    <>
      <div
        ref={backdropRef}
        className={cn('sheet-backdrop', open && 'open')}
        onClick={onClose}
      />
      <div ref={panelRef} className="sheet-panel">
        <button
          type="button"
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#F5EFE6] text-[#785E45] flex items-center justify-center text-xs font-bold active:scale-95"
          aria-label="Close"
          onClick={onClose}
        >
          <X className="w-4 h-4" />
        </button>
        {children}
      </div>
    </>
  );
}
