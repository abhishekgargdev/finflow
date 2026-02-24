'use client';

import { X } from 'lucide-react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { useEffect, type ReactNode } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { fadeIn, slideInRight, slideUpSheet } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/**
 * Renders as a right-hand slide-over panel on desktop and a drag-to-dismiss bottom sheet on mobile.
 */
export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: DrawerProps) {
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  const handleMobileDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (isMobile && (info.offset.y > 90 || info.velocity.y > 420)) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title ?? 'Drawer'}
          className="fixed inset-0 z-50 flex justify-end items-end md:items-stretch"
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
            variants={isMobile ? slideUpSheet : slideInRight}
            initial="hidden"
            animate="visible"
            exit="exit"
            drag={isMobile ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.45 }}
            onDragEnd={handleMobileDragEnd}
            className={cn(
              'relative z-10 w-full glass-elevated flex flex-col shadow-float',
              isMobile
                ? 'max-h-[88dvh] rounded-t-3xl'
                : 'max-w-md h-full rounded-l-2xl border-r-0',
              className,
            )}
          >
            {isMobile ? (
              <div className="pt-3 pb-1 flex justify-center cursor-grab active:cursor-grabbing">
                <div className="h-1.5 w-10 rounded-full bg-line-strong" />
              </div>
            ) : null}

            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-line">
              <div>
                {title ? <h2 className="text-base font-semibold text-fg">{title}</h2> : null}
                {description ? (
                  <p className="text-xs text-fg-muted mt-0.5">{description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

            {footer ? (
              <div className="px-6 py-4 border-t border-line flex items-center justify-end gap-2.5">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
