'use client';

import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Plus,
  ReceiptText,
  Repeat,
  Search,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ListItemSkeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import {
  BILL_FREQUENCY_LABELS,
  BILL_TYPE_META,
  BILL_TYPES,
  type BillType,
} from '@/constants/bills';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { SMOOTH_EASE } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { useBillsQuery, useDeleteBillMutation } from '../hooks';
import type { BillDTO, DetectedSubscriptionSuggestionDTO } from '../schema';
import { BillDetailDrawer } from './bill-detail-drawer';
import { BillFormModal } from './bill-form-modal';
import { DueSoonTimeline } from './due-soon-timeline';
import { PayBillModal } from './pay-bill-modal';
import { SubscriptionInsightsPanel } from './subscription-insights-panel';

type FilterTab = 'all' | 'overdue' | 'due_soon' | 'subscriptions';

const FILTER_TABS: readonly { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All bills' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'due_soon', label: 'Due soon' },
  { id: 'subscriptions', label: 'Subscriptions' },
];

export function BillsWorkspace() {
  const prefersReducedMotion = useReducedMotion();
  const [dueFilter, setDueFilter] = useState<FilterTab>('all');
  const [typeFilter, setTypeFilter] = useState<BillType | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<BillDTO | null>(null);
  const [prefillSuggestion, setPrefillSuggestion] =
    useState<DetectedSubscriptionSuggestionDTO | null>(null);
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [payingBill, setPayingBill] = useState<BillDTO | null>(null);
  const [deletingBill, setDeletingBill] = useState<BillDTO | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const billsQuery = useBillsQuery({
    dueFilter,
    type: typeFilter || undefined,
    search: debouncedSearch || undefined,
    limit: 100,
    sortBy: 'nextDue',
    sortOrder: 'asc',
  });

  const deleteMutation = useDeleteBillMutation();

  const items = useMemo(() => billsQuery.data?.items ?? [], [billsQuery.data]);
  const summary = billsQuery.data?.summary;
  const currency = summary?.currency ?? DEFAULT_CURRENCY;

  const selectedBill = useMemo(
    () => items.find((b) => b.id === selectedBillId) ?? null,
    [items, selectedBillId],
  );

  const openAddBill = () => {
    setEditingBill(null);
    setPrefillSuggestion(null);
    setFormOpen(true);
  };

  const handleTrackSuggestion = (suggestion: DetectedSubscriptionSuggestionDTO) => {
    setEditingBill(null);
    setPrefillSuggestion(suggestion);
    setFormOpen(true);
  };

  const handleQuickPayById = (billId: string) => {
    const found = items.find((b) => b.id === billId);
    if (found) setPayingBill(found);
  };

  const handleConfirmDelete = async () => {
    if (!deletingBill) return;
    await deleteMutation.mutateAsync({ id: deletingBill.id, name: deletingBill.name });
    if (selectedBillId === deletingBill.id) setSelectedBillId(null);
    setDeletingBill(null);
  };

  const hasFilters = dueFilter !== 'all' || Boolean(typeFilter) || Boolean(debouncedSearch);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bills & Subscriptions"
        description="Track recurring utility bills, EMIs, insurance renewals, and memberships with atomic payments and price-change history."
        actions={
          <>
            <Link
              href={ROUTES.CALENDAR}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-xs font-medium whitespace-nowrap text-fg transition-colors hover:bg-surface-subtle"
            >
              <CalendarDays className="h-4 w-4 text-accent" />
              Financial Calendar
            </Link>
            <Button type="button" onClick={openAddBill} className="shrink-0 whitespace-nowrap">
              <Plus className="mr-1.5 h-4 w-4" />
              Add bill
            </Button>
          </>
        }
      />

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {billsQuery.isLoading ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              label="Monthly recurring bills"
              value={summary?.totalMonthlyBillsMinor ?? 0}
              format="currency"
              currency={currency}
              subtitle={`${summary?.activeCount ?? 0} active schedules`}
              icon={<ReceiptText className="h-4 w-4" />}
            />
            <StatCard
              label="Monthly subscriptions"
              value={summary?.totalMonthlySubscriptionsMinor ?? 0}
              format="currency"
              currency={currency}
              subtitle={`${summary?.subscriptionCount ?? 0} active subscriptions`}
              icon={<Repeat className="h-4 w-4" />}
            />
            <StatCard
              label="Yearly subscription cost"
              value={summary?.totalYearlySubscriptionsMinor ?? 0}
              format="currency"
              currency={currency}
              subtitle="Annualized across all cadences"
              icon={<Clock className="h-4 w-4" />}
            />
            <StatCard
              label="Upcoming 30-day outflow"
              value={summary?.upcoming30DaysMinor ?? 0}
              format="currency"
              currency={currency}
              subtitle={
                (summary?.overdueCount ?? 0) > 0
                  ? `${summary?.overdueCount} overdue · ${summary?.dueSoonCount ?? 0} due in 7d`
                  : `${summary?.dueSoonCount ?? 0} due within 7 days`
              }
              icon={<AlertTriangle className="h-4 w-4" />}
            />
          </>
        )}
      </div>

      {/* Due-Soon Timeline */}
      {!billsQuery.isLoading && (billsQuery.data?.dueTimeline.length ?? 0) > 0 ? (
        <DueSoonTimeline
          items={billsQuery.data?.dueTimeline ?? []}
          onSelectBill={(id) => setSelectedBillId(id)}
          onQuickPay={handleQuickPayById}
        />
      ) : null}

      {/* Filter Toolbar & Bills List */}
      <Card className="overflow-hidden">
        <div className="flex flex-col justify-between gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-surface-subtle p-1">
            {FILTER_TABS.map((tab) => {
              const active = dueFilter === tab.id;
              const overdueBadgeCount = tab.id === 'overdue' ? (summary?.overdueCount ?? 0) : 0;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDueFilter(tab.id)}
                  className={cn(
                    'flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                    active ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg',
                  )}
                >
                  <span>{tab.label}</span>
                  {overdueBadgeCount > 0 ? (
                    <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-loss px-1 text-[10px] font-semibold text-white tabular-nums">
                      {overdueBadgeCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-auto sm:min-w-[200px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search bills or providers..."
                className="pl-9"
                aria-label="Search bills"
              />
            </div>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as BillType | '')}
              aria-label="Filter by bill type"
              className="sm:w-44"
              options={[
                { value: '', label: 'All types' },
                ...BILL_TYPES.map((t) => ({ value: t, label: BILL_TYPE_META[t].label })),
              ]}
            />
          </div>
        </div>

        {billsQuery.isLoading ? (
          <div className="space-y-3 p-4">
            <ListItemSkeleton />
            <ListItemSkeleton />
            <ListItemSkeleton />
            <ListItemSkeleton />
          </div>
        ) : billsQuery.isError ? (
          <div className="p-6">
            <ErrorState
              title="Unable to load bills"
              message="We could not fetch your recurring bills right now."
              onRetry={() => void billsQuery.refetch()}
            />
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              illustration={hasFilters ? 'searchNotFound' : 'calendarBills'}
              illustrationTone="info"
              title={hasFilters ? 'No matching bills' : 'No bills or subscriptions yet'}
              description={
                hasFilters
                  ? 'Clear your search or active filters to see all scheduled bills.'
                  : 'Add your recurring rent, utilities, EMIs, and subscriptions to track due dates and get automated reminders.'
              }
              actionLabel={hasFilters ? 'Clear filters' : 'Add your first bill'}
              onAction={() => {
                if (hasFilters) {
                  setDueFilter('all');
                  setTypeFilter('');
                  setSearchInput('');
                } else {
                  openAddBill();
                }
              }}
            />
          </div>
        ) : (
          <div className="divide-y divide-line">
            {items.map((bill, idx) => {
              const isOverdue = bill.currentCycleStatus === 'overdue';
              const isDueToday = bill.daysUntilDue === 0;
              const latestPriceChange = bill.priceHistory[0];

              return (
                <motion.div
                  key={bill.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.18,
                    delay: Math.min(idx * 0.025, 0.18),
                    ease: SMOOTH_EASE,
                  }}
                  className="flex flex-col justify-between gap-3.5 p-4 transition-colors hover:bg-surface-subtle/50 md:flex-row md:items-center"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedBillId(bill.id)}
                    className="min-w-0 flex-1 space-y-1 rounded-md text-left focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="truncate text-sm font-semibold text-fg">{bill.name}</span>
                      {isOverdue ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-loss">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Overdue
                        </span>
                      ) : isDueToday ? (
                        <span className="text-xs font-semibold text-warning">Due today</span>
                      ) : bill.status !== 'active' ? (
                        <span className="text-xs text-fg-muted capitalize">· {bill.status}</span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-muted">
                      <span>{BILL_TYPE_META[bill.type].label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{BILL_FREQUENCY_LABELS[bill.frequency]}</span>
                      {bill.provider ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{bill.provider}</span>
                        </>
                      ) : null}
                      {bill.accountName ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{bill.accountName}</span>
                        </>
                      ) : null}
                      {bill.autoPay ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-fg">Auto-pay</span>
                        </>
                      ) : null}
                      {latestPriceChange ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              latestPriceChange.deltaMinor > 0
                                ? 'text-loss tabular-nums'
                                : 'text-gain tabular-nums'
                            }
                          >
                            {latestPriceChange.deltaMinor > 0 ? '+' : ''}
                            {latestPriceChange.deltaPercent}% rate change
                          </span>
                        </>
                      ) : null}
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center justify-between gap-4 md:justify-end">
                    <div className="text-left md:text-right">
                      <AmountText
                        amountMinor={bill.amount}
                        currency={bill.currency}
                        kind="expense"
                        className="block text-sm font-semibold"
                      />
                      <span className="text-xs text-fg-muted tabular-nums">
                        {bill.nextDueDate
                          ? `Due ${bill.nextDueDate.slice(0, 10)}`
                          : 'No upcoming due'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {bill.status === 'active' ? (
                        <Button
                          type="button"
                          variant={isOverdue ? 'primary' : 'secondary'}
                          size="sm"
                          onClick={() => setPayingBill(bill)}
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                          Mark paid
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedBillId(bill.id)}
                      >
                        Details
                      </Button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Subscription Detection & AI Unused Hints */}
      <SubscriptionInsightsPanel
        onTrackSuggestion={handleTrackSuggestion}
        onInspectBill={(id) => setSelectedBillId(id)}
      />

      {/* Modals & Detail Drawer */}
      <BillFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        bill={editingBill}
        prefill={prefillSuggestion}
        defaultCurrency={currency}
      />

      <PayBillModal
        open={Boolean(payingBill)}
        onClose={() => setPayingBill(null)}
        bill={payingBill}
      />

      <BillDetailDrawer
        open={Boolean(selectedBill)}
        onClose={() => setSelectedBillId(null)}
        bill={selectedBill}
        onPay={(b) => setPayingBill(b)}
        onEdit={(b) => {
          setEditingBill(b);
          setPrefillSuggestion(null);
          setFormOpen(true);
        }}
        onDelete={(b) => setDeletingBill(b)}
      />

      <ConfirmDialog
        open={Boolean(deletingBill)}
        onClose={() => setDeletingBill(null)}
        onConfirm={handleConfirmDelete}
        loading={deleteMutation.isPending}
        title={`Remove ${deletingBill?.name ?? 'bill'}?`}
        description="This removes the recurring bill from your active schedule and calendar. Existing logged expenses remain intact, and you can undo right after."
        confirmLabel="Remove bill"
      />
    </div>
  );
}
