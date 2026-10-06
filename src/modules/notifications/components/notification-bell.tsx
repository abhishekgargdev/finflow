'use client';

import { Bell, CheckCheck, ChevronRight, Settings } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { NOTIFICATION_TYPE_META } from '@/constants/notifications';
import { ROUTES } from '@/constants/routes';
import { SMOOTH_EASE } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { formatRelativeNotificationTime } from '../calculations';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsDropdownQuery,
  useNotificationStream,
} from '../hooks';
import { NotificationTypeIcon } from './notification-icon';

export interface NotificationBellProps {
  onOpenChange?: (open: boolean) => void;
}

export function NotificationBell({ onOpenChange }: NotificationBellProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const dropdownQuery = useNotificationsDropdownQuery(true);
  const { lastIncomingId } = useNotificationStream(true);
  const markRead = useMarkNotificationReadMutation();
  const markAllRead = useMarkAllNotificationsReadMutation();

  const items = dropdownQuery.data?.items ?? [];
  const unreadCount = dropdownQuery.data?.unreadCount ?? 0;
  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      onOpenChange?.(next);
      return next;
    });
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="menu"
        className="relative h-11 w-11 md:h-10 md:w-10 min-h-[44px] min-w-[44px] md:min-h-[40px] md:min-w-[40px] rounded-xl flex items-center justify-center text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <motion.span
          key={lastIncomingId ?? 'bell-idle'}
          initial={false}
          animate={
            lastIncomingId && !prefersReducedMotion
              ? { rotate: [0, -14, 14, -8, 8, 0] }
              : { rotate: 0 }
          }
          transition={{ duration: 0.55, ease: SMOOTH_EASE }}
          className="inline-flex"
        >
          <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        </motion.span>

        <AnimatePresence>
          {unreadCount > 0 ? (
            <motion.span
              key={badgeLabel}
              initial={prefersReducedMotion ? false : { scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { scale: 0.6, opacity: 0 }}
              transition={{ duration: 0.18, ease: SMOOTH_EASE }}
              className="absolute top-1.5 right-1.5 h-4 min-w-[16px] px-1 rounded-full bg-accent text-accent-fg text-[10px] font-semibold flex items-center justify-center tabular-nums"
            >
              {badgeLabel}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="menu"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: SMOOTH_EASE }}
            className="absolute right-0 mt-2 w-[min(23rem,calc(100vw-1.5rem))] rounded-2xl glass-elevated shadow-float z-50 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-line">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-fg">Notifications</span>
                {unreadCount > 0 ? (
                  <span className="text-xs text-fg-muted tabular-nums">
                    {unreadCount} unread
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1">
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    disabled={markAllRead.isPending}
                    onClick={() => markAllRead.mutate(undefined)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-accent hover:bg-accent-soft transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark all read
                  </button>
                ) : null}
                <Link
                  href={`${ROUTES.SETTINGS}?tab=notifications`}
                  onClick={() => setOpen(false)}
                  aria-label="Notification preferences"
                  className="h-7 w-7 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-line">
              {dropdownQuery.isLoading ? (
                <div className="p-3 space-y-3">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="flex items-start gap-3">
                      <Skeleton className="h-8 w-8 rounded-xl shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-3.5 w-2/3" />
                        <Skeleton className="h-3 w-full" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <Bell className="h-7 w-7 text-fg-subtle mx-auto mb-2" aria-hidden="true" />
                  <p className="text-sm font-medium text-fg">You&apos;re all caught up</p>
                  <p className="text-xs text-fg-muted mt-1">
                    Budget alerts, due dates, group updates, and AI insights will appear here.
                  </p>
                </div>
              ) : (
                items.map((item) => {
                  const isUnread = !item.readAt;
                  const meta = NOTIFICATION_TYPE_META[item.type];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (isUnread) {
                          markRead.mutate({ id: item.id, read: true });
                        }
                        setOpen(false);
                        router.push(item.link ?? ROUTES.NOTIFICATIONS);
                      }}
                      className={cn(
                        'w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer',
                        isUnread ? 'bg-accent-soft/20 hover:bg-accent-soft/30' : 'hover:bg-surface-subtle/60',
                      )}
                    >
                      <NotificationTypeIcon
                        type={item.type}
                        severity={item.severity}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={cn(
                              'text-xs leading-snug line-clamp-1',
                              isUnread ? 'font-semibold text-fg' : 'font-medium text-fg-secondary',
                            )}
                          >
                            {item.title}
                          </p>
                          <span className="text-[11px] text-fg-subtle shrink-0 tabular-nums">
                            {formatRelativeNotificationTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-fg-muted mt-0.5 line-clamp-2 leading-relaxed">
                          {item.body}
                        </p>
                        <p className="text-[11px] text-fg-subtle mt-1">{meta.shortLabel}</p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="border-t border-line px-3 py-2 bg-surface/60">
              <Link
                href={ROUTES.NOTIFICATIONS}
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-medium text-accent hover:bg-accent-soft transition-colors"
              >
                View all notifications
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
