'use client';

import { PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NavIcon } from '@/components/layout/nav-icon';
import { PWAInstallPrompt } from '@/components/pwa/pwa-install-prompt';
import { Button } from '@/components/ui/button';
import { getVisibleNavGroups, isNavItemActive } from '@/config/navigation';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { SMOOTH_EASE } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenQuickAdd: () => void;
}

export function Sidebar({ collapsed, onToggleCollapse, onOpenQuickAdd }: SidebarProps) {
  const pathname = usePathname();
  const visibleGroups = getVisibleNavGroups();

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 80 : 256 }}
      transition={{ duration: 0.22, ease: SMOOTH_EASE }}
      className="hidden md:flex flex-col shrink-0 h-dvh sticky top-0 border-r border-line bg-surface/85 backdrop-blur-xl z-30 overflow-hidden"
    >
      <div
        className={cn(
          'h-16 flex items-center border-b border-line shrink-0',
          collapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        {!collapsed ? (
          <Link
            href={ROUTES.DASHBOARD}
            className="flex items-center gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
          >
            <span className="h-9 w-9 rounded-xl bg-accent-soft text-accent font-bold text-base flex items-center justify-center shrink-0">
              F
            </span>
            <span className="text-lg font-semibold tracking-tight text-fg whitespace-nowrap truncate">
              {APP_CONFIG.NAME}
            </span>
          </Link>
        ) : null}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors shrink-0 cursor-pointer"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      <div className="p-3" data-tour="quick-add">
        <Button
          variant="primary"
          size={collapsed ? 'icon' : 'md'}
          onClick={onOpenQuickAdd}
          leftIcon={!collapsed ? <Plus className="h-4 w-4" /> : undefined}
          className={cn(collapsed ? 'w-full' : 'w-full justify-center')}
          aria-label="Quick add transaction"
        >
          {collapsed ? <Plus className="h-4 w-4" /> : 'New Transaction'}
        </Button>
      </div>

      <nav
        aria-label="Primary navigation"
        data-tour="sidebar-nav"
        className="flex-1 px-3 py-2 space-y-5 overflow-y-auto"
      >
        {visibleGroups.map(({ group, items }) => (
          <div
            key={group.id}
            className={cn(
              'space-y-1',
              group.id === 'system' && 'pt-4 border-t border-line',
            )}
          >
            {!collapsed && group.id !== 'advisor' ? (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                {group.label}
              </p>
            ) : null}

            {items.map((item) => {
              const active = isNavItemActive(pathname, item);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  data-tour={item.id === 'settings' ? 'settings-nav' : undefined}
                  aria-current={active ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'relative flex items-center gap-3 rounded-xl px-3 h-11 text-sm font-medium transition-colors whitespace-nowrap',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    active
                      ? 'bg-accent-soft text-accent'
                      : item.highlight
                        ? 'border border-accent/25 bg-accent-soft/40 text-fg hover:bg-accent-soft/70'
                        : 'text-fg-secondary hover:text-fg hover:bg-surface-subtle',
                    collapsed && 'justify-center px-0',
                  )}
                >
                  <NavIcon icon={item.icon} className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed ? <span className="truncate">{item.label}</span> : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {!collapsed ? (
        <div className="p-3 border-t border-line">
          <PWAInstallPrompt />
        </div>
      ) : null}
    </motion.aside>
  );
}
