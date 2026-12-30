'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Pencil,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { ChartCard } from '@/components/common/chart-card';
import { DataTable, type DataTableColumn } from '@/components/common/data-table';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChartSkeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { ACCOUNT_TYPE_MAP } from '@/constants/accounts';
import { getCategoryColorOption } from '@/constants/categories';
import { ROUTES } from '@/constants/routes';
import { CategoryIcon } from '@/components/common/category-icon';
import { formatDate } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { maskLast4 } from '@/modules/accounts/calculations';
import { AccountFormModal } from '@/modules/accounts/components/account-form-modal';
import { AccountDetailSkeleton } from '@/modules/accounts/components/accounts-skeleton';
import { AdjustBalanceModal } from '@/modules/accounts/components/adjust-balance-modal';
import { TransferModal } from '@/modules/accounts/components/transfer-modal';
import {
  useAccountDetailQuery,
  useAccountsQuery,
  useReconcileAccountMutation,
} from '@/modules/accounts/hooks';
import type { AccountActivityRow } from '@/modules/accounts/schema';

const BalanceTrendChart = dynamic(
  () => import('@/modules/accounts/components/balance-trend-chart').then((m) => m.BalanceTrendChart),
  {
    ssr: false,
    loading: () => <ChartSkeleton heightClass="h-72" />,
  },
);

export interface AccountDetailViewProps {
  accountId: string;
}

const CHART_MODE_TABS = [
  { id: 'balance', label: 'Balance' },
  { id: 'flow', label: 'Monthly In / Out' },
] as const;

const ACTIVITY_FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'transaction', label: 'Transactions' },
  { value: 'transfer', label: 'Transfers' },
  { value: 'adjustment', label: 'Adjustments' },
] as const;

export function AccountDetailView({ accountId }: AccountDetailViewProps) {
  const detailQuery = useAccountDetailQuery(accountId);
  const allAccountsQuery = useAccountsQuery({ includeArchived: false });
  const reconcileMutation = useReconcileAccountMutation();

  const [chartMode, setChartMode] = useState<'balance' | 'flow'>('balance');
  const [editOpen, setEditOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);

  const accountCurrency = detailQuery.data?.account.currency ?? 'INR';

  const activityColumns = useMemo<readonly DataTableColumn<AccountActivityRow>[]>(
    () => [
      {
        id: 'occurredAt',
        header: 'Date',
        sortValue: (row) => new Date(row.occurredAt).getTime(),
        accessor: (row) => (
          <span className="text-xs text-fg-secondary tabular-nums whitespace-nowrap">
            {formatDate(row.occurredAt, { style: 'medium' })}
          </span>
        ),
      },
      {
        id: 'title',
        header: 'Description',
        sortValue: (row) => row.title.toLowerCase(),
        accessor: (row) => (
          <div className="min-w-0">
            <p className="text-sm font-medium text-fg truncate max-w-xs">{row.title}</p>
            {row.subtitle ? (
              <p className="text-xs text-fg-muted truncate max-w-xs">{row.subtitle}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'kind',
        header: 'Type',
        sortValue: (row) => row.kind,
        accessor: (row) => (
          <Badge
            variant={
              row.kind === 'transfer'
                ? 'info'
                : row.kind === 'adjustment'
                  ? 'warning'
                  : 'neutral'
            }
          >
            {row.kind === 'transaction'
              ? 'Transaction'
              : row.kind === 'transfer'
                ? 'Transfer'
                : 'Adjustment'}
          </Badge>
        ),
      },
      {
        id: 'amount',
        header: 'Amount',
        align: 'right',
        sortValue: (row) => (row.direction === 'out' ? -row.amountMinor : row.amountMinor),
        accessor: (row) => (
          <AmountText
            amountMinor={row.direction === 'out' ? -row.amountMinor : row.amountMinor}
            currency={accountCurrency}
            showSign={row.direction !== 'neutral'}
          />
        ),
      },
    ],
    [accountCurrency],
  );

  if (detailQuery.isLoading) {
    return <AccountDetailSkeleton />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="space-y-6">
        <Link
          href={ROUTES.ACCOUNTS}
          className="inline-flex items-center gap-2 text-sm text-fg-secondary hover:text-fg transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Accounts
        </Link>
        <ErrorState
          message={detailQuery.error?.message ?? 'Account not found or could not be loaded.'}
          onRetry={() => detailQuery.refetch()}
        />
      </div>
    );
  }

  const {
    account,
    monthlyInflowMinor,
    monthlyOutflowMinor,
    netMonthlyMinor,
    balanceTrend,
    recentActivity,
    reconciliation,
  } = detailQuery.data;

  const colorOption = getCategoryColorOption(account.color);
  const typeMeta = ACCOUNT_TYPE_MAP[account.type];
  const masked = maskLast4(account.last4);
  const isCreditCard = account.type === 'credit_card';
  const metrics = account.creditMetrics;
  const transfersNetMinor =
    reconciliation.transferInMinor -
    reconciliation.transferOutMinor -
    reconciliation.transferFeesMinor;

  const utilizationBarColor =
    metrics?.status === 'critical'
      ? 'bg-loss'
      : metrics?.status === 'warning'
        ? 'bg-warning'
        : 'bg-gain';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href={ROUTES.ACCOUNTS}
          className="inline-flex items-center gap-2 text-sm font-medium text-fg-secondary hover:text-fg transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Accounts
        </Link>
      </div>

      <PageHeader
        title={account.name}
        description={[typeMeta.label, account.bankName, masked].filter(Boolean).join(' · ')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setTransferOpen(true)}
              disabled={account.isArchived || (allAccountsQuery.data?.accounts.length ?? 0) < 2}
              leftIcon={<ArrowLeftRight className="h-4 w-4" />}
            >
              Transfer
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAdjustOpen(true)}
              disabled={account.isArchived}
              leftIcon={<SlidersHorizontal className="h-4 w-4" />}
            >
              Adjust Balance
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEditOpen(true)}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Edit
            </Button>
          </div>
        }
      />

      {/* Identity Strip */}
      <Card variant="glass" padding="md" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            className={cn(
              'h-12 w-12 rounded-2xl flex items-center justify-center shrink-0',
              colorOption.softBgClass,
              colorOption.textClass,
            )}
          >
            <CategoryIcon icon={account.icon} className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-fg">{account.name}</span>
              <Badge variant="neutral" className="border border-line">
                {account.currency}
              </Badge>
              {account.isDefault ? <Badge variant="accent">Default</Badge> : null}
              {account.isArchived ? <Badge variant="warning">Archived</Badge> : null}
            </div>
            <p className="text-xs text-fg-muted mt-0.5">
              Opening balance:{' '}
              <span className="tabular-nums font-medium text-fg-secondary">
                {formatMoney(account.openingBalance, { currency: account.currency })}
              </span>
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-xs text-fg-muted">
            {isCreditCard ? 'Current Amount Owed' : 'Current Balance'}
          </p>
          <p className="text-2xl font-bold tabular-nums tracking-tight text-fg mt-0.5">
            {formatMoney(isCreditCard ? Math.abs(account.currentBalance) : account.currentBalance, {
              currency: account.currency,
            })}
          </p>
        </div>
      </Card>

      {/* Monthly KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Monthly Inflow"
          value={monthlyInflowMinor}
          format="currency"
          currency={account.currency}
          subtitle="Current calendar month"
          icon={<ArrowDownLeft className="h-4 w-4 text-gain" />}
        />
        <StatCard
          label="Monthly Outflow"
          value={monthlyOutflowMinor}
          format="currency"
          currency={account.currency}
          subtitle="Current calendar month"
          icon={<ArrowUpRight className="h-4 w-4 text-loss" />}
        />
        <StatCard
          label="Monthly Net Flow"
          value={netMonthlyMinor}
          format="currency"
          currency={account.currency}
          subtitle="Inflow minus outflow"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Reconciliation Drift"
          value={reconciliation.discrepancyMinor}
          format="currency"
          currency={account.currency}
          subtitle={reconciliation.isReconciled ? 'Ledger matches balance' : 'Action available below'}
          icon={<Scale className="h-4 w-4" />}
        />
      </div>

      {/* Credit Card Utilization & Due Date Panel */}
      {isCreditCard && metrics ? (
        <Card variant="glass" padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CreditCard className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-fg">Credit Limit & Billing Cycle</h2>
            </div>
            {metrics.dueReminderText ? (
              <Badge variant={metrics.dueSoon ? 'loss' : 'warning'}>
                <CalendarClock className="h-3.5 w-3.5 mr-1 inline" aria-hidden="true" />
                {metrics.dueReminderText}
              </Badge>
            ) : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-fg-muted">
                Used{' '}
                <strong className="text-fg tabular-nums">
                  {formatMoney(metrics.usedMinor, { currency: account.currency })}
                </strong>{' '}
                of{' '}
                <strong className="text-fg tabular-nums">
                  {formatMoney(metrics.creditLimitMinor, { currency: account.currency })}
                </strong>
              </span>
              <span className="font-semibold tabular-nums text-fg">
                {metrics.utilizationPercent}% used
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-surface-subtle overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-300', utilizationBarColor)}
                style={{ width: `${Math.min(100, metrics.utilizationPercent)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
            <div className="rounded-xl bg-surface-subtle/70 border border-line px-3.5 py-2.5">
              <span className="text-fg-muted block">Available Credit</span>
              <span className="text-sm font-semibold text-gain tabular-nums">
                {formatMoney(metrics.availableMinor, { currency: account.currency })}
              </span>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 border border-line px-3.5 py-2.5">
              <span className="text-fg-muted block">Statement / Billing Day</span>
              <span className="text-sm font-semibold text-fg tabular-nums">
                {account.billingDay ? `Day ${account.billingDay} of month` : 'Not set'}
              </span>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 border border-line px-3.5 py-2.5">
              <span className="text-fg-muted block">Payment Due Day</span>
              <span className="text-sm font-semibold text-fg tabular-nums">
                {account.dueDay ? `Day ${account.dueDay} of month` : 'Not set'}
              </span>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Trend Chart + Reconciliation Split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2">
          <ChartCard
            title={chartMode === 'balance' ? '6-Month Balance Trend' : '6-Month Inflow vs Outflow'}
            description="Derived from opening balance, transactions, transfers, and adjustments."
            heightClass="h-72"
            action={
              <Tabs
                items={CHART_MODE_TABS}
                activeId={chartMode}
                onChange={(id) => setChartMode(id as 'balance' | 'flow')}
              />
            }
          >
            <BalanceTrendChart
              data={balanceTrend}
              currency={account.currency}
              mode={chartMode}
            />
          </ChartCard>
        </div>

        <Card variant="glass" padding="md" className="flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-fg">Balance Reconciliation</h2>
              <Badge variant={reconciliation.isReconciled ? 'gain' : 'warning'}>
                {reconciliation.isReconciled ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1 inline" aria-hidden="true" />
                    Matched
                  </>
                ) : (
                  'Drift Detected'
                )}
              </Badge>
            </div>
            <p className="text-xs text-fg-muted leading-relaxed">
              Derived balance sums opening balance plus every posted transaction, transfer, and
              audited balance adjustment.
            </p>

            <dl className="space-y-2 text-xs pt-1">
              <div className="flex items-center justify-between py-1 border-b border-line/60">
                <dt className="text-fg-muted">Opening Balance</dt>
                <dd className="tabular-nums font-medium text-fg">
                  {formatMoney(reconciliation.openingBalanceMinor, { currency: account.currency })}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-line/60">
                <dt className="text-fg-muted">Transactions Net</dt>
                <dd className="tabular-nums font-medium text-fg">
                  {formatMoney(reconciliation.transactionDeltaMinor, {
                    currency: account.currency,
                    showSign: true,
                  })}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-line/60">
                <dt className="text-fg-muted">Transfers Net (incl. fees)</dt>
                <dd className="tabular-nums font-medium text-fg">
                  {formatMoney(transfersNetMinor, {
                    currency: account.currency,
                    showSign: true,
                  })}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-line/60">
                <dt className="text-fg-muted">Adjustments Net</dt>
                <dd className="tabular-nums font-medium text-fg">
                  {formatMoney(reconciliation.adjustmentDeltaMinor, {
                    currency: account.currency,
                    showSign: true,
                  })}
                </dd>
              </div>
              <div className="flex items-center justify-between pt-2 text-sm font-semibold">
                <dt className="text-fg">Derived Balance</dt>
                <dd className="tabular-nums text-fg">
                  {formatMoney(reconciliation.derivedBalanceMinor, { currency: account.currency })}
                </dd>
              </div>
            </dl>
          </div>

          <Button
            variant={reconciliation.isReconciled ? 'secondary' : 'primary'}
            size="sm"
            loading={reconcileMutation.isPending}
            disabled={account.isArchived}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() =>
              reconcileMutation.mutate({
                accountId: account.id,
                input: { applyFix: !reconciliation.isReconciled },
              })
            }
          >
            {reconciliation.isReconciled ? 'Verify Ledger' : 'Apply Reconciled Balance'}
          </Button>
        </Card>
      </div>

      {/* Recent Activity Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-fg">Recent Activity</h2>
          <span className="text-xs text-fg-muted tabular-nums">
            {recentActivity.length} recorded {recentActivity.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        <DataTable<AccountActivityRow>
          data={recentActivity}
          columns={activityColumns}
          rowKey={(row) => `${row.kind}-${row.id}`}
          searchPlaceholder="Search activity, counterparties, or reasons..."
          searchPredicate={(row, q) =>
            row.title.toLowerCase().includes(q) ||
            (row.subtitle?.toLowerCase().includes(q) ?? false)
          }
          filterOptions={ACTIVITY_FILTER_OPTIONS}
          filterPredicate={(row, filter) => row.kind === filter}
          initialPageSize={8}
          emptyTitle="No activity on this account yet"
          emptyDescription="Transfers, transactions, and balance adjustments will appear here automatically."
          mobileCardTitle={(row) => row.title}
          mobileCardSubtitle={(row) =>
            `${formatDate(row.occurredAt, { style: 'short' })}${row.subtitle ? ` · ${row.subtitle}` : ''}`
          }
          mobileCardRight={(row) => (
            <AmountText
              amountMinor={row.direction === 'out' ? -row.amountMinor : row.amountMinor}
              currency={account.currency}
              showSign={row.direction !== 'neutral'}
            />
          )}
        />
      </div>

      {/* Modals */}
      <AccountFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingAccount={account}
      />

      <TransferModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        accounts={allAccountsQuery.data?.accounts ?? [account]}
        presetFromAccountId={account.id}
      />

      <AdjustBalanceModal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        account={account}
      />
    </div>
  );
}
