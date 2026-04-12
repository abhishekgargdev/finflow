'use client';

import { CalendarClock, Repeat } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { StatCard } from '@/components/common/stat-card';
import { Skeleton } from '@/components/ui/skeleton';
import { PAYMENT_METHOD_META } from '@/constants/expenses';
import { RECURRENCE_FREQUENCY_LABELS } from '@/constants/income';
import { formatDate } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import { stagger, staggerItem } from '@/lib/motion';
import type { AccountDTO } from '@/modules/accounts/schema';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import { useSubscriptionsQuery } from '@/modules/expenses/hooks';

export interface SubscriptionsPanelProps {
  accounts: readonly AccountDTO[];
  categories: readonly CategoryTreeNode[];
  onAddRecurring: () => void;
}

export function SubscriptionsPanel({
  accounts,
  categories,
  onAddRecurring,
}: SubscriptionsPanelProps) {
  const query = useSubscriptionsQuery();

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <ErrorState
        title="Could not load recurring expenses"
        message={query.error?.message ?? 'Unable to load your recurring bills and subscriptions.'}
        onRetry={() => query.refetch()}
      />
    );
  }

  const { items, monthlyTotalMinor, activeCount, currency } = query.data;

  if (items.length === 0) {
    return (
      <EmptyState
        illustration="calendarBills"
        illustrationTone="info"
        title="No recurring expenses or subscriptions"
        description="Turn on the recurring toggle when logging rent, broadband, OTT, or SaaS bills to track next due dates and monthly commitments."
        actionLabel="Add Recurring Expense"
        onAction={onAddRecurring}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard
          label="Estimated Monthly Subscriptions"
          value={monthlyTotalMinor}
          format="currency"
          currency={currency}
          subtitle="Normalized across daily, weekly, monthly & yearly bills"
          icon={<Repeat className="h-4 w-4 text-accent" />}
        />
        <StatCard
          label="Active Recurring Bills"
          value={activeCount}
          format="number"
          subtitle="Automatically generated on due date via cron"
          icon={<CalendarClock className="h-4 w-4 text-warning" />}
        />
      </div>

      <motion.div
        variants={stagger}
        initial="hidden"
        animate="visible"
        className="glass-panel rounded-2xl divide-y divide-line/60 overflow-hidden"
      >
        {items.map((item) => {
          const cadenceLabel =
            item.interval === 1
              ? RECURRENCE_FREQUENCY_LABELS[item.frequency]
              : `Every ${item.interval} ${item.frequency}`;

          return (
            <motion.div
              key={item.id}
              variants={staggerItem}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-semibold text-fg truncate">{item.merchant}</p>
                <p className="text-xs text-fg-muted truncate">
                  {categoryMap.get(item.categoryId) ?? 'Subscriptions'} ·{' '}
                  {accountMap.get(item.accountId) ?? 'Account'} ·{' '}
                  {PAYMENT_METHOD_META[item.paymentMethod].shortLabel} · {cadenceLabel}
                </p>
              </div>

              <div className="flex sm:flex-col items-baseline sm:items-end justify-between gap-1 shrink-0 tabular-nums">
                <AmountText
                  amountMinor={item.amountMinor}
                  currency={item.currency}
                  kind="expense"
                  showSign
                  className="text-sm font-semibold"
                />
                <p className="text-xs text-fg-muted">
                  {item.nextDueDate
                    ? `Next due ${formatDate(item.nextDueDate, { style: 'medium' })}`
                    : 'Schedule complete'}
                  {item.frequency !== 'monthly' || item.interval !== 1
                    ? ` · ~${formatMoney(item.normalizedMonthlyMinor, { currency: item.currency })}/mo`
                    : ''}
                </p>
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}
