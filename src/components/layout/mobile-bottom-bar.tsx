'use client';

import { MoreHorizontal, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { NavIcon } from '@/components/layout/nav-icon';
import {
  MOBILE_LEFT_TABS,
  MOBILE_RIGHT_INSIGHTS_TAB,
  getVisibleNavGroups,
  isNavItemActive,
} from '@/config/navigation';
import { fadeIn, scaleIn } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface MobileBottomBarProps {
  onOpenQuickAdd: () => void;
}

/**
 * Ergonomic mobile bottom tab bar with Home, Transactions, centered quick-add button,
 * Insights, and a More drawer exposing all grouped workspace sections.
 */
export function MobileBottomBar({ onOpenQuickAdd }: MobileBottomBarProps) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const visibleGroups = getVisibleNavGroups();

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-line bg-surface/92 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:px-2 md:hidden"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          {MOBILE_LEFT_TABS.map((item) => {
            const active = isNavItemActive(pathname, item);
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors',
                  active ? 'text-accent' : 'text-fg-muted',
                )}
              >
                <NavIcon icon={item.icon} className="h-5 w-5" />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickAdd}
              aria-label="Add transaction"
              className="-mt-5 flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl bg-accent text-accent-fg shadow-glow transition-transform focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none active:scale-95"
            >
              <Plus className="h-5 w-5" strokeWidth={2.5} />
            </button>
          </div>

          <Link
            href={MOBILE_RIGHT_INSIGHTS_TAB.href}
            aria-current={isNavItemActive(pathname, MOBILE_RIGHT_INSIGHTS_TAB) ? 'page' : undefined}
            className={cn(
              'flex min-h-[44px] min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors',
              isNavItemActive(pathname, MOBILE_RIGHT_INSIGHTS_TAB)
                ? 'text-accent'
                : 'text-fg-muted',
            )}
          >
            <NavIcon icon={MOBILE_RIGHT_INSIGHTS_TAB.icon} className="h-5 w-5" />
            <span className="max-w-full truncate">{MOBILE_RIGHT_INSIGHTS_TAB.label}</span>
          </Link>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            aria-controls="mobile-more-nav-drawer"
            className={cn(
              'flex min-h-[44px] min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors',
              moreOpen ? 'text-accent' : 'text-fg-muted',
            )}
          >
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            <span className="max-w-full truncate">More</span>
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {moreOpen ? (
          <div
            id="mobile-more-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="All workspace sections"
            className="fixed inset-0 z-50 flex flex-col justify-end md:hidden"
          >
            <motion.div
              variants={fadeIn}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={() => setMoreOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />

            <motion.div
              variants={scaleIn}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="relative z-10 max-h-[82dvh] space-y-5 overflow-y-auto rounded-t-3xl border-t border-line-strong bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            >
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h2 className="text-sm font-semibold text-fg">All Workspace Sections</h2>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close navigation menu"
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-fg-muted hover:bg-surface-subtle hover:text-fg"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {visibleGroups.map(({ group, items }) => (
                <div key={group.id} className="space-y-2">
                  <p className="px-1 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {items.map((item) => {
                      const active = isNavItemActive(pathname, item);
                      return (
                        <Link
                          key={item.id}
                          href={item.href}
                          onClick={() => setMoreOpen(false)}
                          className={cn(
                            'flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 text-xs font-medium transition-colors',
                            active
                              ? 'border-accent/40 bg-accent-soft text-accent'
                              : 'border-line bg-surface-subtle/50 text-fg-secondary hover:text-fg',
                          )}
                        >
                          <NavIcon icon={item.icon} className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
