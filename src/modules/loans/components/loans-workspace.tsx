'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  Calculator,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  HandCoins,
  History,
  Mail,
  MessageCircle,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  LOAN_EMI_FREQUENCY_LABELS,
  LOAN_INTEREST_TYPE_LABELS,
  LOAN_STATUSES,
  LOAN_STATUS_LABELS,
  type LoanDirection,
  type LoanStatus,
} from '@/constants/loans';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import {
  buildWhatsAppReminderUrl,
  type MonthlyLoanPendingPoint,
  type TopCounterpartyItem,
} from '@/modules/loans/calculations';

const LoansAnalyticsCharts = dynamic(
  () =>
    import('@/modules/loans/components/loans-analytics-charts').then(
      (mod) => mod.LoansAnalyticsCharts,
    ),
  { ssr: false, loading: () => <Skeleton className="h-64 rounded-2xl" /> },
);
import {
  LoanEmiCalculator,
  type EmiCalculatorPreset,
} from '@/modules/loans/components/loan-emi-calculator';
import { LoanFormModal } from '@/modules/loans/components/loan-form-modal';
import { LoanPaymentModal } from '@/modules/loans/components/loan-payment-modal';
import { LoanStatusChip } from '@/modules/loans/components/loan-status-chip';
import { PeopleLedgerView } from '@/modules/loans/components/people-ledger-view';
import { groupLoansByPerson } from '@/modules/loans/grouping';
import {
  useCreateLoanMutation,
  useLoansListQuery,
  useLoansPeopleQuery,
  useLoansSummaryQuery,
  useMarkLoanNotificationsReadMutation,
  useRecordLoanPaymentMutation,
  useSendLoanReminderMutation,
} from '@/modules/loans/hooks';
import type { LoanDTO } from '@/modules/loans/schema';

type WorkspaceTab = 'lent' | 'borrowed' | 'people' | 'history' | 'analytics' | 'calculator';

interface LoansHistoryResponseDTO {
  repayments: Array<{
    id: string;
    loanId: string;
    counterpartyName: string;
    direction: LoanDirection;
    amountMinor: number;
    currency: CurrencyCode;
    type: string;
    date: string;
    notes: string;
  }>;
  monthlyTrend: MonthlyLoanPendingPoint[];
  comparison: Array<{
    group: string;
    totalMinor: number;
    returnedMinor: number;
    pendingMinor: number;
  }>;
  topBorrowers: TopCounterpartyItem[];
  topLenders: TopCounterpartyItem[];
}

function QuickRemindButton({ loan }: { loan: LoanDTO }) {
  const remindMutation = useSendLoanReminderMutation(loan.id);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      loading={remindMutation.isPending}
      disabled={!loan.counterparty.email}
      title={
        loan.counterparty.email
          ? `Email reminder to ${loan.counterparty.email}`
          : 'Add counterparty email to send email reminders'
      }
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        remindMutation.mutate({ notifyCounterparty: true, notifyOwner: false });
      }}
    >
      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="hidden sm:inline">Email</span>
    </Button>
  );
}

const ENTRIES_PER_PAGE = 8;

function PersonLoanEntriesPanel({
  entries,
  onPay,
}: {
  entries: readonly LoanDTO[];
  onPay: (entry: LoanDTO) => void;
}) {
  const [entryFilter, setEntryFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [entrySearch, setEntrySearch] = useState('');
  const [entryPage, setEntryPage] = useState(1);

  const openCount = useMemo(() => entries.filter((e) => e.status !== 'closed').length, [entries]);
  const closedCount = entries.length - openCount;

  const filtered = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    return entries.filter((entry) => {
      if (entryFilter === 'open' && entry.status === 'closed') return false;
      if (entryFilter === 'closed' && entry.status !== 'closed') return false;
      if (!q) return true;
      return (
        entry.startDate.slice(0, 10).includes(q) ||
        (entry.notes ?? '').toLowerCase().includes(q) ||
        String(entry.principal / 100).includes(q)
      );
    });
  }, [entries, entryFilter, entrySearch]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ENTRIES_PER_PAGE));
  const safePage = Math.min(entryPage, totalPages);
  const startIdx = (safePage - 1) * ENTRIES_PER_PAGE;
  const pageItems = filtered.slice(startIdx, startIdx + ENTRIES_PER_PAGE);

  const showControls = entries.length > ENTRIES_PER_PAGE || (openCount > 0 && closedCount > 0);

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface-subtle/40">
      {showControls ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2">
          <div className="inline-flex items-center gap-1">
            {(
              [
                ['all', `All (${entries.length})`],
                ['open', `Open (${openCount})`],
                ['closed', `Settled (${closedCount})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setEntryFilter(id);
                  setEntryPage(1);
                }}
                className={cn(
                  'cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                  entryFilter === id
                    ? 'bg-accent/15 text-accent'
                    : 'text-fg-muted hover:bg-surface-subtle hover:text-fg',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {entries.length > ENTRIES_PER_PAGE ? (
            <div className="relative w-full sm:w-44">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3 w-3 -translate-y-1/2 text-fg-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                value={entrySearch}
                onChange={(e) => {
                  setEntrySearch(e.target.value);
                  setEntryPage(1);
                }}
                placeholder="Filter notes or date..."
                aria-label="Filter entries"
                className="h-7 w-full rounded-md border border-line bg-surface-subtle/60 pr-2.5 pl-7 text-[11px] text-fg placeholder:text-fg-muted focus:border-accent focus:outline-none"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {pageItems.length === 0 ? (
        <p className="px-3 py-4 text-center text-xs text-fg-muted">
          No entries match the current filter.
        </p>
      ) : (
        <div className="max-h-[360px] divide-y divide-line overflow-y-auto">
          {pageItems.map((entry) => {
            const metaText = `Paid ${formatMoney(entry.totalPaidMinor, {
              currency: entry.currency,
            })} · Left ${formatMoney(entry.outstandingMinor, {
              currency: entry.currency,
            })}${entry.notes ? ` · ${entry.notes}` : ''}`;

            return (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs transition-colors hover:bg-surface/60"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                      {entry.startDate.slice(0, 10)}
                    </span>
                    <span className="font-semibold text-fg tabular-nums">
                      {formatMoney(entry.principal, { currency: entry.currency })}
                    </span>
                    <LoanStatusChip status={entry.status} daysOverdue={entry.daysOverdue} />
                  </div>
                  <p className="truncate text-[11px] text-fg-muted tabular-nums" title={metaText}>
                    {metaText}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {entry.status !== 'closed' ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 px-2.5 text-[11px] whitespace-nowrap"
                      onClick={() => onPay(entry)}
                    >
                      Pay
                    </Button>
                  ) : null}
                  <Link
                    href={`${ROUTES.LOANS}/${entry.id}`}
                    className="inline-flex h-7 items-center rounded-lg px-2 text-[11px] font-medium whitespace-nowrap text-accent transition-colors hover:bg-surface"
                  >
                    Details
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filtered.length > ENTRIES_PER_PAGE ? (
        <div className="flex items-center justify-between gap-2 border-t border-line bg-surface px-3 py-2 text-[11px] text-fg-muted tabular-nums">
          <span>
            Showing {startIdx + 1}–{Math.min(startIdx + ENTRIES_PER_PAGE, filtered.length)} of{' '}
            {filtered.length}
          </span>
          <div className="inline-flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-[11px]"
              disabled={safePage <= 1}
              onClick={() => setEntryPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <span className="px-1 font-medium text-fg-secondary">
              {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-[11px]"
              disabled={safePage >= totalPages}
              onClick={() => setEntryPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function LoansWorkspace() {
  const reduceMotion = useReducedMotion();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('lent');
  const [statusFilter, setStatusFilter] = useState<LoanStatus | 'all'>('all');
  const [personFilter, setPersonFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loansPage, setLoansPage] = useState(1);
  const [loansPageSize, setLoansPageSize] = useState(10);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(10);

  const [createOpen, setCreateOpen] = useState(() => searchParams.get('add') === 'true');
  const [createCounterparty, setCreateCounterparty] = useState<{
    name: string;
    phone?: string | null;
    email?: string | null;
    currency?: CurrencyCode;
  } | null>(null);
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<Set<string>>(new Set());
  const [calcPreset, setCalcPreset] = useState<EmiCalculatorPreset | null>(null);
  const [payingLoan, setPayingLoan] = useState<LoanDTO | null>(null);

  const historyQuery = useQuery({
    queryKey: ['loans', 'history'],
    enabled: activeTab === 'history' || activeTab === 'analytics',
    queryFn: async () => {
      const res = await http.get<LoansHistoryResponseDTO>(API_ROUTES.LOANS_HISTORY);
      return res.data;
    },
    staleTime: 30_000,
  });

  const summaryQuery = useLoansSummaryQuery();
  const listQuery = useLoansListQuery({
    direction: activeTab === 'lent' || activeTab === 'borrowed' ? activeTab : undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
    person: personFilter || undefined,
    search: search.trim() || undefined,
    limit: 100,
  });
  const peopleQuery = useLoansPeopleQuery();

  const createMutation = useCreateLoanMutation();
  const paymentMutation = useRecordLoanPaymentMutation(payingLoan?.id ?? '');
  const markReadMutation = useMarkLoanNotificationsReadMutation();

  const summary = summaryQuery.data;
  const currency = summary?.currency ?? DEFAULT_CURRENCY;
  const unreadNotifications = summary?.unreadNotifications ?? [];
  const loans = useMemo(() => listQuery.data?.items ?? [], [listQuery.data?.items]);
  const groupedLentCards = useMemo(
    () => (activeTab === 'lent' ? groupLoansByPerson(loans) : []),
    [activeTab, loans],
  );
  const lentTotalPages = Math.max(1, Math.ceil(groupedLentCards.length / loansPageSize));
  const safeLentPage = Math.min(loansPage, lentTotalPages);
  const pagedLentCards = useMemo(
    () => groupedLentCards.slice((safeLentPage - 1) * loansPageSize, safeLentPage * loansPageSize),
    [groupedLentCards, safeLentPage, loansPageSize],
  );
  const borrowedTotalPages = Math.max(1, Math.ceil(loans.length / loansPageSize));
  const safeBorrowedPage = Math.min(loansPage, borrowedTotalPages);
  const pagedBorrowedLoans = useMemo(
    () => loans.slice((safeBorrowedPage - 1) * loansPageSize, safeBorrowedPage * loansPageSize),
    [loans, safeBorrowedPage, loansPageSize],
  );
  const allRepayments = useMemo(
    () => historyQuery.data?.repayments ?? [],
    [historyQuery.data?.repayments],
  );
  const historyTotalPages = Math.max(1, Math.ceil(allRepayments.length / historyPageSize));
  const safeHistoryPage = Math.min(historyPage, historyTotalPages);
  const pagedRepayments = useMemo(
    () =>
      allRepayments.slice(
        (safeHistoryPage - 1) * historyPageSize,
        safeHistoryPage * historyPageSize,
      ),
    [allRepayments, safeHistoryPage, historyPageSize],
  );

  const toggleGroupExpanded = (key: string) => {
    setExpandedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleOpenCreateFromPreset = (preset: EmiCalculatorPreset) => {
    setCalcPreset(preset);
    setCreateOpen(true);
  };

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Lending & Borrowing"
        description="Track personal loans, money lent to friends, EMIs, accrued interest, and per-person balances."
        actions={
          <Button
            type="button"
            onClick={() => {
              setCalcPreset(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Loan / EMI</span>
          </Button>
        }
      />

      {/* In-App Overdue Notifications Banner */}
      {unreadNotifications.length > 0 ? (
        <Card className="space-y-3 border-loss/30 bg-loss/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-loss">
              <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-sm font-semibold">
                {unreadNotifications.length} Overdue Loan Alert
                {unreadNotifications.length === 1 ? '' : 's'}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={markReadMutation.isPending}
              onClick={() => markReadMutation.mutate({ markAll: true })}
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dismiss All</span>
            </Button>
          </div>
          <div className="space-y-2">
            {unreadNotifications.slice(0, 3).map((notif) => (
              <div
                key={notif.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface/80 px-3 py-2 text-xs"
              >
                <Link
                  href={`${ROUTES.LOANS}/${notif.loanId}`}
                  className="font-medium text-fg hover:underline"
                >
                  {notif.title} ·{' '}
                  <span className="font-normal text-fg-secondary">{notif.message}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => markReadMutation.mutate({ notificationId: notif.id })}
                  className="p-1 text-fg-muted hover:text-fg"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* 4-Card KPI Strip */}
      {summaryQuery.isPending && !summary ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <StatCardSkeleton key={idx} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="You Will Receive"
            value={summary?.willReceiveMinor ?? 0}
            currency={currency}
            subtitle={`Principal lent: ${formatMoney(summary?.totalLentPrincipalMinor ?? 0, { currency })}`}
            icon={<ArrowDownLeft className="h-4 w-4 text-gain" />}
          />
          <StatCard
            label="You Owe"
            value={summary?.youOweMinor ?? 0}
            currency={currency}
            subtitle={`Monthly EMIs: ${formatMoney(summary?.monthlyEmiOutflowMinor ?? 0, { currency })}`}
            icon={<ArrowUpRight className="h-4 w-4 text-loss" />}
          />
          <StatCard
            label="Net Lending Position"
            value={summary?.netBalanceMinor ?? 0}
            currency={currency}
            subtitle={
              (summary?.netBalanceMinor ?? 0) >= 0
                ? 'Net receivable across all people'
                : 'Net payable across all lenders'
            }
            icon={<HandCoins className="h-4 w-4 text-accent" />}
          />
          <StatCard
            label="Open & Overdue"
            value={summary?.activeCount ?? 0}
            format="number"
            subtitle={
              (summary?.overdueCount ?? 0) > 0
                ? `${summary?.overdueCount} overdue · ${summary?.closedCount ?? 0} closed`
                : `0 overdue · ${summary?.closedCount ?? 0} closed`
            }
            icon={
              <AlertTriangle
                className={cn(
                  'h-4 w-4',
                  (summary?.overdueCount ?? 0) > 0 ? 'text-loss' : 'text-accent',
                )}
              />
            }
          />
        </div>
      )}

      {/* Primary Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Lending views"
          className="bg-surface-muted inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-line p-1"
        >
          {(
            [
              { id: 'lent', label: 'I lent', icon: ArrowDownLeft },
              { id: 'borrowed', label: 'I borrowed', icon: ArrowUpRight },
              { id: 'people', label: 'People Ledger', icon: Users },
              { id: 'history', label: 'Repayments', icon: History },
              { id: 'analytics', label: 'Analytics', icon: BarChart3 },
              { id: 'calculator', label: 'EMI Calculator', icon: Calculator },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(id);
                  setLoansPage(1);
                }}
                className={cn(
                  'inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg px-3.5 text-xs font-medium whitespace-nowrap transition-colors',
                  active
                    ? 'border border-line bg-surface text-fg shadow-sm'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {personFilter ? (
          <button
            type="button"
            onClick={() => setPersonFilter('')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/15"
          >
            <span>Filtered: {personFilter}</span>
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {/* Tab Content */}
      {activeTab === 'calculator' ? (
        <LoanEmiCalculator currency={currency} onApplyToNewLoan={handleOpenCreateFromPreset} />
      ) : activeTab === 'analytics' ? (
        historyQuery.isPending ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-72 rounded-2xl" />
          </div>
        ) : historyQuery.isError || !historyQuery.data ? (
          <ErrorState
            title="Could not load lending analytics"
            message="Please retry to load historical trends and comparisons."
            onRetry={() => void historyQuery.refetch()}
          />
        ) : (
          <LoansAnalyticsCharts
            currency={currency}
            monthlyTrend={historyQuery.data.monthlyTrend}
            comparison={historyQuery.data.comparison}
            topBorrowers={historyQuery.data.topBorrowers}
            topLenders={historyQuery.data.topLenders}
          />
        )
      ) : activeTab === 'history' ? (
        historyQuery.isPending ? (
          <Skeleton className="h-64 rounded-2xl" />
        ) : historyQuery.isError || !historyQuery.data ? (
          <ErrorState
            title="Could not load repayment history"
            message="Please retry to fetch repayment entries."
            onRetry={() => void historyQuery.refetch()}
          />
        ) : historyQuery.data.repayments.length === 0 ? (
          <EmptyState
            illustration="lendingHandshake"
            illustrationTone="info"
            title="No repayments recorded yet"
            description="Once you record returns or EMI payments on any loan, they will appear chronologically here."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-line bg-surface-subtle text-fg-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Person</th>
                    <th className="px-4 py-3 font-medium">Direction</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Notes</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {pagedRepayments.map((rep) => (
                    <tr key={rep.id} className="hover:bg-surface-subtle/40">
                      <td className="px-4 py-3 whitespace-nowrap text-fg-muted">
                        {rep.date.slice(0, 10)}
                      </td>
                      <td className="px-4 py-3 font-medium whitespace-nowrap text-fg">
                        <Link href={`${ROUTES.LOANS}/${rep.loanId}`} className="hover:text-accent">
                          {rep.counterpartyName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                            rep.direction === 'lent'
                              ? 'bg-gain-soft/20 text-gain'
                              : 'bg-loss-soft/30 text-loss',
                          )}
                        >
                          {rep.direction === 'lent' ? 'Returned to you' : 'Paid back'}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-fg-secondary capitalize">
                        {rep.type}
                      </td>
                      <td className="px-4 py-3 text-fg-muted">{rep.notes || '—'}</td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-semibold whitespace-nowrap',
                          rep.direction === 'lent' ? 'text-gain' : 'text-loss',
                        )}
                      >
                        {rep.direction === 'lent' ? '+' : '-'}
                        {formatMoney(rep.amountMinor, { currency: rep.currency })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {allRepayments.length > historyPageSize ? (
              <div className="px-4 pb-4">
                <Pagination
                  page={safeHistoryPage}
                  totalPages={historyTotalPages}
                  totalItems={allRepayments.length}
                  pageSize={historyPageSize}
                  onPageChange={setHistoryPage}
                  onPageSizeChange={(nextSize) => {
                    setHistoryPageSize(nextSize);
                    setHistoryPage(1);
                  }}
                />
              </div>
            ) : null}
          </Card>
        )
      ) : activeTab === 'people' ? (
        <PeopleLedgerView
          people={peopleQuery.data ?? []}
          isLoading={peopleQuery.isPending}
          isError={peopleQuery.isError}
          onRetry={() => peopleQuery.refetch()}
          onSelectPerson={(personName) => {
            setPersonFilter(personName);
            setActiveTab('lent');
          }}
        />
      ) : (
        <div className="space-y-4">
          {/* Filters & Search */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={cn(
                  'min-h-[36px] rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors',
                  statusFilter === 'all'
                    ? 'border-accent/40 bg-accent/15 text-accent'
                    : 'border-line bg-surface text-fg-muted hover:text-fg',
                )}
              >
                All
              </button>
              {LOAN_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    'min-h-[36px] rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors',
                    statusFilter === st
                      ? 'border-accent/40 bg-accent/15 text-accent'
                      : 'border-line bg-surface text-fg-muted hover:text-fg',
                  )}
                >
                  {LOAN_STATUS_LABELS[st]}
                </button>
              ))}
            </div>

            <div className="w-full sm:max-w-xs">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search person, phone, or notes..."
                leftSlot={<Search className="h-4 w-4" />}
                aria-label="Search loans"
              />
            </div>
          </div>

          {/* Loan Cards Grid */}
          {listQuery.isPending && loans.length === 0 ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-52 rounded-2xl" />
              ))}
            </div>
          ) : listQuery.isError ? (
            <ErrorState
              title="Could not load loans"
              message="Please check your connection and try again."
              onRetry={() => listQuery.refetch()}
            />
          ) : loans.length === 0 ? (
            <EmptyState
              illustration="lendingHandshake"
              illustrationTone={activeTab === 'lent' ? 'gain' : 'warning'}
              title={
                activeTab === 'lent' ? 'No money lent records yet' : 'No borrowed loans or EMIs yet'
              }
              description={
                activeTab === 'lent'
                  ? 'Track money you lend to friends or family with automatic interest and repayment reminders.'
                  : 'Track personal loans, bank EMIs, and repayment schedules with amortization tracking.'
              }
              actionLabel={activeTab === 'lent' ? 'Record Money Lent' : 'Add Borrowed Loan / EMI'}
              onAction={() => {
                setCalcPreset(null);
                setCreateCounterparty(null);
                setCreateOpen(true);
              }}
            />
          ) : activeTab === 'lent' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                {pagedLentCards.map((group, idx) => {
                  const isExpanded = expandedGroupKeys.has(group.key);
                  const hasMultiple = group.loans.length > 1;
                  const primaryLoan = group.primaryOpenLoan ?? group.loans[0];
                  const whatsAppUrl = buildWhatsAppReminderUrl({
                    phone: group.phone,
                    counterpartyName: group.name,
                    direction: 'lent',
                    formattedOutstanding: formatMoney(group.totalOutstandingMinor, {
                      currency: group.currency,
                    }),
                    dueDateLabel: group.earliestNextDueDate?.slice(0, 10) ?? null,
                  });

                  return (
                    <motion.div
                      key={group.key}
                      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.25) }}
                    >
                      <Card className="space-y-4 p-5 transition-colors hover:border-accent/40">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {hasMultiple ? (
                                <button
                                  type="button"
                                  onClick={() => toggleGroupExpanded(group.key)}
                                  className="cursor-pointer truncate text-left text-base font-semibold text-fg transition-colors hover:text-accent"
                                >
                                  {group.name}
                                </button>
                              ) : (
                                <Link
                                  href={`${ROUTES.LOANS}/${primaryLoan.id}`}
                                  className="block truncate text-base font-semibold text-fg transition-colors hover:text-accent"
                                >
                                  {group.name}
                                </Link>
                              )}
                              {hasMultiple ? (
                                <span className="shrink-0 rounded-full border border-line bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-fg-secondary tabular-nums">
                                  {group.loans.length} entries
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-fg-muted">
                              {hasMultiple
                                ? `${group.openCount} open${group.closedCount > 0 ? ` · ${group.closedCount} settled` : ''}${group.phone ? ` · ${group.phone}` : ''}`
                                : `${LOAN_INTEREST_TYPE_LABELS[primaryLoan.interestType]}${primaryLoan.interestRate > 0 ? ` · ${primaryLoan.interestRate}% p.a.` : ''}${primaryLoan.emi ? ` · ${formatMoney(primaryLoan.emi.amount, { currency: group.currency })} / ${LOAN_EMI_FREQUENCY_LABELS[primaryLoan.emi.frequency]}` : ''}`}
                            </p>
                          </div>
                          <LoanStatusChip
                            status={group.overallStatus}
                            daysOverdue={group.maxDaysOverdue}
                          />
                        </div>

                        {/* Combined Numbers */}
                        <div className="grid grid-cols-1 gap-2.5 text-xs tabular-nums min-[380px]:grid-cols-3 sm:gap-3">
                          <div className="min-w-0">
                            <p className="text-fg-muted">Total Lent</p>
                            <p className="mt-0.5 truncate font-semibold text-fg">
                              {formatMoney(group.totalPrincipalMinor, { currency: group.currency })}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-fg-muted">Returned</p>
                            <p className="mt-0.5 truncate font-semibold text-gain">
                              {formatMoney(group.totalPaidMinor, { currency: group.currency })}
                            </p>
                          </div>
                          <div className="min-w-0 min-[380px]:text-right">
                            <p className="text-fg-muted">Outstanding</p>
                            <AmountText
                              minorUnits={group.totalOutstandingMinor}
                              currency={group.currency}
                              className="mt-0.5 block font-semibold"
                            />
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-fg-muted tabular-nums">
                            <span>{group.repaidPercent}% repaid</span>
                            {group.earliestNextDueDate ? (
                              <span className="inline-flex items-center gap-1">
                                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                                Due {group.earliestNextDueDate.slice(0, 10)}
                              </span>
                            ) : group.overallStatus === 'closed' ? (
                              <span className="text-gain">Fully settled</span>
                            ) : (
                              <span>No fixed due date</span>
                            )}
                          </div>
                          <div className="bg-surface-muted h-2 w-full overflow-hidden rounded-full">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-300',
                                group.overallStatus === 'closed'
                                  ? 'bg-gain'
                                  : group.overallStatus === 'overdue'
                                    ? 'bg-loss'
                                    : 'bg-accent',
                              )}
                              style={{
                                width: `${Math.min(100, Math.max(0, group.repaidPercent))}%`,
                              }}
                            />
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                          <div className="flex flex-wrap items-center gap-1">
                            {group.primaryOpenLoan ? (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="whitespace-nowrap"
                                onClick={() => setPayingLoan(group.primaryOpenLoan)}
                              >
                                Record Payment
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="whitespace-nowrap"
                              onClick={() => {
                                setCalcPreset(null);
                                setCreateCounterparty({
                                  name: group.name,
                                  phone: group.phone,
                                  email: group.email,
                                  currency: group.currency,
                                });
                                setCreateOpen(true);
                              }}
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Lend More</span>
                            </Button>
                            {hasMultiple ? (
                              <button
                                type="button"
                                onClick={() => toggleGroupExpanded(group.key)}
                                className="hover:bg-surface-muted inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl px-2.5 text-xs font-medium whitespace-nowrap text-fg-secondary transition-colors hover:text-fg"
                              >
                                <span>
                                  {isExpanded ? 'Hide entries' : `Entries (${group.loans.length})`}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                            ) : (
                              <Link
                                href={`${ROUTES.LOANS}/${primaryLoan.id}`}
                                className="hover:bg-surface-muted inline-flex min-h-[36px] items-center justify-center rounded-xl px-3 text-xs font-medium whitespace-nowrap text-fg-secondary transition-colors hover:text-fg"
                              >
                                Timeline & EMI
                              </Link>
                            )}
                          </div>

                          {group.primaryOpenLoan ? (
                            <div className="flex shrink-0 items-center gap-1">
                              <a
                                href={whatsAppUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium whitespace-nowrap text-gain transition-colors hover:bg-gain/10"
                                title="Share total balance reminder on WhatsApp"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="hidden sm:inline">WhatsApp</span>
                              </a>
                              <QuickRemindButton loan={group.primaryOpenLoan} />
                            </div>
                          ) : null}
                        </div>

                        {/* Expandable per-entry breakdown inside the merged card */}
                        {hasMultiple && isExpanded ? (
                          <PersonLoanEntriesPanel entries={group.loans} onPay={setPayingLoan} />
                        ) : null}
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
              {groupedLentCards.length > loansPageSize ? (
                <Pagination
                  page={safeLentPage}
                  totalPages={lentTotalPages}
                  totalItems={groupedLentCards.length}
                  pageSize={loansPageSize}
                  onPageChange={setLoansPage}
                  onPageSizeChange={(nextSize) => {
                    setLoansPageSize(nextSize);
                    setLoansPage(1);
                  }}
                />
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                {pagedBorrowedLoans.map((loan, idx) => {
                  const whatsAppUrl = buildWhatsAppReminderUrl({
                    phone: loan.counterparty.phone,
                    counterpartyName: loan.counterparty.name,
                    direction: loan.direction,
                    formattedOutstanding: formatMoney(loan.outstandingMinor, {
                      currency: loan.currency,
                    }),
                    dueDateLabel: (loan.nextDueDate ?? loan.dueDate)?.slice(0, 10) ?? null,
                  });

                  return (
                    <motion.div
                      key={loan.id}
                      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.25) }}
                    >
                      <Card className="space-y-4 p-5 transition-colors hover:border-accent/40">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              href={`${ROUTES.LOANS}/${loan.id}`}
                              className="block truncate text-base font-semibold text-fg transition-colors hover:text-accent"
                            >
                              {loan.counterparty.name}
                            </Link>
                            <p className="mt-0.5 text-xs text-fg-muted">
                              {LOAN_INTEREST_TYPE_LABELS[loan.interestType]}
                              {loan.interestRate > 0 ? ` · ${loan.interestRate}% p.a.` : ''}
                              {loan.emi
                                ? ` · ${formatMoney(loan.emi.amount, { currency: loan.currency })} / ${LOAN_EMI_FREQUENCY_LABELS[loan.emi.frequency]}`
                                : ''}
                            </p>
                          </div>
                          <LoanStatusChip status={loan.status} daysOverdue={loan.daysOverdue} />
                        </div>

                        {/* Numbers */}
                        <div className="grid grid-cols-1 gap-2.5 text-xs tabular-nums min-[380px]:grid-cols-3 sm:gap-3">
                          <div className="min-w-0">
                            <p className="text-fg-muted">Principal</p>
                            <p className="mt-0.5 truncate font-semibold text-fg">
                              {formatMoney(loan.principal, { currency: loan.currency })}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-fg-muted">Paid</p>
                            <p className="mt-0.5 truncate font-semibold text-gain">
                              {formatMoney(loan.totalPaidMinor, { currency: loan.currency })}
                            </p>
                          </div>
                          <div className="min-w-0 min-[380px]:text-right">
                            <p className="text-fg-muted">Outstanding</p>
                            <AmountText
                              minorUnits={
                                loan.direction === 'lent'
                                  ? loan.outstandingMinor
                                  : -loan.outstandingMinor
                              }
                              currency={loan.currency}
                              className="mt-0.5 block font-semibold"
                            />
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-fg-muted tabular-nums">
                            <span>{loan.repaidPercent}% repaid</span>
                            {loan.nextDueDate ? (
                              <span className="inline-flex items-center gap-1">
                                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                                Due {loan.nextDueDate.slice(0, 10)}
                              </span>
                            ) : loan.status === 'closed' ? (
                              <span className="text-gain">Fully settled</span>
                            ) : (
                              <span>No fixed due date</span>
                            )}
                          </div>
                          <div className="bg-surface-muted h-2 w-full overflow-hidden rounded-full">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-300',
                                loan.status === 'closed'
                                  ? 'bg-gain'
                                  : loan.status === 'overdue'
                                    ? 'bg-loss'
                                    : 'bg-accent',
                              )}
                              style={{
                                width: `${Math.min(100, Math.max(0, loan.repaidPercent))}%`,
                              }}
                            />
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                          <div className="flex items-center gap-1">
                            {loan.status !== 'closed' ? (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setPayingLoan(loan)}
                              >
                                Record Payment
                              </Button>
                            ) : null}
                            <Link
                              href={`${ROUTES.LOANS}/${loan.id}`}
                              className="hover:bg-surface-muted inline-flex min-h-[36px] items-center justify-center rounded-xl px-3 text-xs font-medium text-fg-secondary transition-colors hover:text-fg"
                            >
                              Timeline & EMI
                            </Link>
                          </div>

                          {loan.status !== 'closed' ? (
                            <div className="flex items-center gap-1">
                              <a
                                href={whatsAppUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-gain transition-colors hover:bg-gain/10"
                                title="Share reminder on WhatsApp"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="hidden sm:inline">WhatsApp</span>
                              </a>
                              <QuickRemindButton loan={loan} />
                            </div>
                          ) : null}
                        </div>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
              {loans.length > loansPageSize ? (
                <Pagination
                  page={safeBorrowedPage}
                  totalPages={borrowedTotalPages}
                  totalItems={loans.length}
                  pageSize={loansPageSize}
                  onPageChange={setLoansPage}
                  onPageSizeChange={(nextSize) => {
                    setLoansPageSize(nextSize);
                    setLoansPage(1);
                  }}
                />
              ) : null}
            </div>
          )}
        </div>
      )}

      {/* Create Loan Modal */}
      {createOpen ? (
        <LoanFormModal
          open={createOpen}
          onClose={() => {
            setCreateOpen(false);
            setCreateCounterparty(null);
          }}
          defaultDirection={activeTab === 'borrowed' ? 'borrowed' : 'lent'}
          defaultCounterparty={createCounterparty}
          calculatorPreset={calcPreset}
          submitting={createMutation.isPending}
          onSubmit={async (input) => {
            await createMutation.mutateAsync(input);
            setCreateOpen(false);
            setCreateCounterparty(null);
          }}
        />
      ) : null}

      {/* Record Payment Modal */}
      {payingLoan ? (
        <LoanPaymentModal
          open={Boolean(payingLoan)}
          onClose={() => setPayingLoan(null)}
          loan={payingLoan}
          submitting={paymentMutation.isPending}
          onSubmit={async (input) => {
            await paymentMutation.mutateAsync(input);
            setPayingLoan(null);
          }}
        />
      ) : null}
    </div>
  );
}
