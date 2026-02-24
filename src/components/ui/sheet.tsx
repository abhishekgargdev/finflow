'use client';

import { X } from 'lucide-react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { useEffect, type ReactNode } from 'react';
import { fadeIn, slideInRight, slideUpSheet } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  side?: 'right' | 'left' | 'bottom';
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/**
 * Reusable Sheet overlay for filter drawers, mobile action sheets, and contextual editors.
 * Supports drag-to-dismiss when presented as a bottom sheet.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  side = 'right',
  children,
  footer,
  className,
}: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (side === 'bottom' && (info.offset.y > 90 || info.velocity.y > 400)) {
      onClose();
    }
  };

  const containerAlign =
    side === 'left'
      ? 'justify-start items-stretch'
      : side === 'bottom'
        ? 'justify-center items-end'
        : 'justify-end items-stretch';

  const panelShape =
    side === 'left'
      ? 'max-w-sm h-full rounded-r-2xl border-l-0'
      : side === 'bottom'
        ? 'max-h-[88dvh] max-w-2xl rounded-t-3xl'
        : 'max-w-sm h-full rounded-l-2xl border-r-0';

  return (
    <AnimatePresence>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title ?? 'Sheet'}
          className={cn('fixed inset-0 z-50 flex', containerAlign)}
        >
          <motion.div
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            variants={side === 'bottom' ? slideUpSheet : slideInRight}
            initial="hidden"
            animate="visible"
            exit="exit"
            drag={side === 'bottom' ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={handleDragEnd}
            className={cn(
              'relative z-10 w-full glass-elevated flex flex-col shadow-float',
              panelShape,
              className,
            )}
          >
            {side === 'bottom' ? (
              <div className="pt-3 pb-1 flex justify-center cursor-grab active:cursor-grabbing">
                <div className="h-1.5 w-10 rounded-full bg-line-strong" />
              </div>
            ) : null}

            <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line">
              <div>
                {title ? <h2 className="text-base font-semibold text-fg">{title}</h2> : null}
                {description ? (
                  <p className="text-xs text-fg-muted mt-0.5">{description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close sheet"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

            {footer ? (
              <div className="px-5 py-4 border-t border-line flex items-center justify-end gap-2.5">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
