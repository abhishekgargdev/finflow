'use client';

import { Bell, CheckCheck, Search, Settings, SlidersHorizontal } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ListItemSkeleton } from '@/components/ui/skeleton';
import {
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_TYPE_META,
  NOTIFICATION_TYPES,
  type NotificationSeverity,
  type NotificationType,
} from '@/constants/notifications';
import { ROUTES } from '@/constants/routes';
import { SMOOTH_EASE } from '@/lib/motion';
import { cn } from '@/lib/utils';
import {
  useDeleteNotificationMutation,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsInfiniteQuery,
  type NotificationFilterParams,
} from '../hooks';
import { SEVERITY_LABEL } from './notification-icon';
import { NotificationItemRow } from './notification-item-row';

type QuickTabKey = 'all' | 'unread' | NotificationType;

const QUICK_TABS: readonly { id: QuickTabKey; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'budget_alert', label: 'Budgets' },
  { id: 'loan_due', label: 'Loans' },
  { id: 'investment_alert', label: 'Investments' },
  { id: 'ai_insight', label: 'AI Insights' },
  { id: 'group_settlement', label: 'Groups' },
];

export function NotificationsWorkspace() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<QuickTabKey>('all');
  const [selectedType, setSelectedType] = useState<NotificationType | ''>('');
  const [selectedSeverity, setSelectedSeverity] = useState<NotificationSeverity | ''>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const filters: NotificationFilterParams = useMemo(() => {
    const tab: 'all' | 'unread' = activeTab === 'unread' ? 'unread' : 'all';
    const typeFromTab =
      activeTab !== 'all' && activeTab !== 'unread' ? activeTab : undefined;
    return {
      tab,
      type: selectedType || typeFromTab,
      severity: selectedSeverity || undefined,
      search: debouncedSearch || undefined,
    };
  }, [activeTab, selectedType, selectedSeverity, debouncedSearch]);

  const query = useNotificationsInfiniteQuery(filters);
  const markRead = useMarkNotificationReadMutation();
  const markAllRead = useMarkAllNotificationsReadMutation();
  const deleteNotification = useDeleteNotificationMutation();

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );
  const unreadCount = query.data?.pages[0]?.unreadCount ?? 0;
  const totalCount = query.data?.pages[0]?.total ?? 0;

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  // Infinite scroll sentinel
  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasNextPage || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchNextPage();
        }
      },
      { rootMargin: '200px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const typeSelectOptions = [
    { value: '', label: 'All types' },
    ...NOTIFICATION_TYPES.map((type) => ({
      value: type,
      label: NOTIFICATION_TYPE_META[type].label,
    })),
  ];

  const severitySelectOptions = [
    { value: '', label: 'All severities' },
    ...NOTIFICATION_SEVERITIES.map((sev) => ({
      value: sev,
      label: SEVERITY_LABEL[sev],
    })),
  ];

  const hasActiveFilters = Boolean(selectedType || selectedSeverity || debouncedSearch || activeTab !== 'all');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={
          unreadCount > 0
            ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'} across your FinFlow workspace.`
            : 'All caught up. Real-time alerts across budgets, loans, investments, groups, and AI advisor.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<CheckCheck className="h-4 w-4" />}
                loading={markAllRead.isPending}
                onClick={() => markAllRead.mutate(filters.type)}
              >
                Mark all read
              </Button>
            ) : null}
            <Link
              href={`${ROUTES.SETTINGS}?tab=notifications`}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 h-9 text-xs font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              Preferences
            </Link>
          </div>
        }
      />

      {/* Segmented Quick Tabs + Filters */}
      <Card padding="md" className="space-y-4">
        <div
          role="tablist"
          aria-label="Notification views"
          className="flex items-center gap-1 overflow-x-auto pb-1 -mb-1"
        >
          {QUICK_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id !== 'all' && tab.id !== 'unread') {
                    setSelectedType('');
                  }
                }}
                className={cn(
                  'px-3.5 h-9 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  active
                    ? 'bg-accent text-accent-fg shadow-sm'
                    : 'text-fg-secondary hover:text-fg hover:bg-surface-subtle',
                )}
              >
                {tab.label}
                {tab.id === 'unread' && unreadCount > 0 ? (
                  <span className="ml-1.5 tabular-nums opacity-85">({unreadCount})</span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_200px_180px_auto] gap-3 items-center pt-3 border-t border-line">
          <div className="relative">
            <Search
              className="h-4 w-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search notification title or details..."
              aria-label="Search notifications"
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by notification type"
            value={selectedType}
            onChange={(e) => {
              const next = e.target.value as NotificationType | '';
              setSelectedType(next);
              if (next && activeTab !== 'unread') {
                setActiveTab('all');
              }
            }}
            options={typeSelectOptions}
          />

          <Select
            aria-label="Filter by severity"
            value={selectedSeverity}
            onChange={(e) => setSelectedSeverity(e.target.value as NotificationSeverity | '')}
            options={severitySelectOptions}
          />

          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
              onClick={() => {
                setActiveTab('all');
                setSelectedType('');
                setSelectedSeverity('');
                setSearchTerm('');
              }}
            >
              Reset
            </Button>
          ) : (
            <span className="text-xs text-fg-subtle tabular-nums text-right px-1">
              {totalCount} total
            </span>
          )}
        </div>
      </Card>

      {/* Main Feed */}
      <Card padding="none" className="overflow-hidden">
        {query.isLoading ? (
          <div className="divide-y divide-line p-4 space-y-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <ListItemSkeleton key={index} />
            ))}
          </div>
        ) : query.isError ? (
          <div className="p-6">
            <ErrorState
              title="Could not load notifications"
              message="We couldn't fetch your notification feed right now."
              onRetry={() => void query.refetch()}
            />
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              illustration={hasActiveFilters ? 'searchNotFound' : 'notifications'}
              illustrationTone="info"
              title={
                hasActiveFilters
                  ? 'No matching notifications'
                  : 'No notifications yet'
              }
              description={
                hasActiveFilters
                  ? 'Try clearing your search or switching back to All notifications.'
                  : 'Budget thresholds, EMI reminders, investment alerts, group updates, and AI insights will show up here automatically.'
              }
              actionLabel={
                hasActiveFilters ? 'Show all notifications' : 'Configure alert channels'
              }
              onAction={() => {
                if (hasActiveFilters) {
                  setActiveTab('all');
                  setSelectedType('');
                  setSelectedSeverity('');
                  setSearchTerm('');
                } else {
                  router.push(`${ROUTES.SETTINGS}?tab=notifications`);
                }
              }}
            />
          </div>
        ) : (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, ease: SMOOTH_EASE }}
            className="divide-y divide-line"
          >
            {items.map((item) => (
              <NotificationItemRow
                key={item.id}
                notification={item}
                busy={markRead.isPending || deleteNotification.isPending}
                onToggleRead={(id, read) => markRead.mutate({ id, read })}
                onDelete={(id) => deleteNotification.mutate(id)}
              />
            ))}
          </motion.div>
        )}

        {/* Infinite Scroll Sentinel + Manual Fallback */}
        {query.hasNextPage ? (
          <div
            ref={loadMoreRef}
            className="p-4 border-t border-line flex items-center justify-center"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? 'Loading older notifications...' : 'Load more'}
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
