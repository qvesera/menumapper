'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/components/ui/utils';

interface SheetProps {
  open?: boolean;
  onClose?: () => void;
  label?: string;
  children?: React.ReactNode;
}

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]';
// Prefer real fields over the close button when focusing on open.
const FIRST_FIELD =
  'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [data-autofocus]';

/**
 * Bottom sheet with Escape/backdrop close, scroll lock, focus trap and
 * focus restore. Mounted only while open so hidden controls stay untabbable.
 *
 * The focus effect depends on `open` only: parents pass inline `onClose`
 * callbacks, and re-running the effect on every render used to steal focus
 * from the field being typed in.
 */
export function Sheet({ open = false, onClose = () => {}, label, children }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    if (panel) {
      const field = panel.querySelector<HTMLElement>(FIRST_FIELD);
      const anyFocusable = panel.querySelector<HTMLElement>(FOCUSABLE);
      (field ?? anyFocusable ?? panel).focus();
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (nodes.length === 0) return;
      const firstNode = nodes[0];
      const lastNode = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === firstNode) {
        e.preventDefault();
        lastNode.focus();
      } else if (!e.shiftKey && document.activeElement === lastNode) {
        e.preventDefault();
        firstNode.focus();
      }
    };

    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleKey);
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className={cn('sheet-backdrop', 'open')} onClick={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="sheet-panel relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="absolute right-2.5 top-2.5 inline-flex h-11 w-11 items-center justify-center rounded-full bg-strip text-ink-muted transition-[transform,background-color] duration-150 hover:bg-line active:scale-[0.96]"
          aria-label="Close"
          onClick={onClose}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
        {children}
      </div>
    </div>
  );
}
