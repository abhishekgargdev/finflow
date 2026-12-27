'use client';

import { AnimatePresence, motion } from 'motion/react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { scaleIn } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

export interface DropdownMenuProps {
  trigger: ReactNode;
  items: DropdownMenuItem[];
  align?: 'left' | 'right';
  label?: string;
  className?: string;
}

/**
 * Keyboard-navigable DropdownMenu supporting ArrowUp/ArrowDown, Home/End, Enter, and Escape.
 */
export function DropdownMenu({
  trigger,
  items,
  align = 'right',
  label = 'Actions',
  className,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const moveFocus = (nextIdx: number) => {
    const enabledIndices = items
      .map((item, idx) => (!item.disabled ? idx : -1))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) return;

    const wrapped =
      enabledIndices[
        ((nextIdx % enabledIndices.length) + enabledIndices.length) % enabledIndices.length
      ];
    setActiveIndex(wrapped);
    itemRefs.current[wrapped]?.focus();
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveFocus(activeIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveFocus(activeIndex - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      moveFocus(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      moveFocus(items.length - 1);
    }
  };

  return (
    <div ref={rootRef} className="relative inline-block">
      <div
        role="button"
        tabIndex={0}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="inline-flex cursor-pointer"
      >
        {trigger}
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="menu"
            aria-label={label}
            variants={scaleIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            onKeyDown={handleMenuKeyDown}
            className={cn(
              'glass-elevated absolute top-full z-50 mt-2 max-w-[calc(100vw-1.5rem)] min-w-[min(200px,calc(100vw-1.5rem))] rounded-xl p-1.5 shadow-float',
              align === 'right' ? 'right-0' : 'left-0',
              className,
            )}
          >
            {items.map((item, index) => (
              <div key={item.id}>
                {item.dividerBefore ? <div className="my-1 h-px bg-line" role="separator" /> : null}
                <button
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    if (item.disabled) return;
                    setOpen(false);
                    item.onSelect();
                  }}
                  className={cn(
                    'flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors disabled:pointer-events-none disabled:opacity-45',
                    item.danger
                      ? 'text-loss hover:bg-loss-soft/70 focus-visible:bg-loss-soft/70'
                      : 'text-fg hover:bg-surface-subtle focus-visible:bg-surface-subtle',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {item.icon ? (
                      <span className="shrink-0" aria-hidden="true">
                        {item.icon}
                      </span>
                    ) : null}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.shortcut ? (
                    <span className="shrink-0 font-mono text-[11px] text-fg-muted">
                      {item.shortcut}
                    </span>
                  ) : null}
                </button>
              </div>
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
