'use client';

import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Calculator,
  CalendarClock,
  CheckCheck,
  HandCoins,
  Mail,
  MessageCircle,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import {
  LOAN_EMI_FREQUENCY_LABELS,
  LOAN_INTEREST_TYPE_LABELS,
  LOAN_STATUSES,
  LOAN_STATUS_LABELS,
  type LoanStatus,
} from '@/constants/loans';
import { ROUTES } from '@/constants/routes';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { buildWhatsAppReminderUrl } from '@/modules/loans/calculations';
import {
  LoanEmiCalculator,
  type EmiCalculatorPreset,
} from '@/modules/loans/components/loan-emi-calculator';
import { LoanFormModal } from '@/modules/loans/components/loan-form-modal';
import { LoanPaymentModal } from '@/modules/loans/components/loan-payment-modal';
import { LoanStatusChip } from '@/modules/loans/components/loan-status-chip';
import { PeopleLedgerView } from '@/modules/loans/components/people-ledger-view';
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

type WorkspaceTab = 'lent' | 'borrowed' | 'people' | 'calculator';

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

export function LoansWorkspace() {
  const reduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('lent');
  const [statusFilter, setStatusFilter] = useState<LoanStatus | 'all'>('all');
  const [personFilter, setPersonFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [calcPreset, setCalcPreset] = useState<EmiCalculatorPreset | null>(null);
  const [payingLoan, setPayingLoan] = useState<LoanDTO | null>(null);

  const summaryQuery = useLoansSummaryQuery();
  const listQuery = useLoansListQuery({
    direction: activeTab === 'lent' || activeTab === 'borrowed' ? activeTab : undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
    person: personFilter || undefined,
    search: search.trim() || undefined,
    limit: 50,
  });
  const peopleQuery = useLoansPeopleQuery();

  const createMutation = useCreateLoanMutation();
  const paymentMutation = useRecordLoanPaymentMutation(payingLoan?.id ?? '');
  const markReadMutation = useMarkLoanNotificationsReadMutation();

  const summary = summaryQuery.data;
  const currency = summary?.currency ?? DEFAULT_CURRENCY;
  const unreadNotifications = summary?.unreadNotifications ?? [];
  const loans = listQuery.data?.items ?? [];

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
        <Card className="p-4 border-loss/30 bg-loss/5 space-y-3">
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
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface/80 border border-line px-3 py-2 text-xs"
              >
                <Link
                  href={`${ROUTES.LOANS}/${notif.loanId}`}
                  className="hover:underline text-fg font-medium"
                >
                  {notif.title} · <span className="text-fg-secondary font-normal">{notif.message}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => markReadMutation.mutate({ notificationId: notif.id })}
                  className="text-fg-muted hover:text-fg p-1"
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
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <StatCardSkeleton key={idx} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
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
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface-muted border border-line"
        >
          {(
            [
              { id: 'lent', label: 'I lent', icon: ArrowDownLeft },
              { id: 'borrowed', label: 'I borrowed', icon: ArrowUpRight },
              { id: 'people', label: 'People Ledger', icon: Users },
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
                onClick={() => setActiveTab(id)}
                className={cn(
                  'inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                  active
                    ? 'bg-surface text-fg shadow-sm border border-line'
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={cn(
                  'min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap',
                  statusFilter === 'all'
                    ? 'bg-accent/15 border-accent/40 text-accent'
                    : 'bg-surface border-line text-fg-muted hover:text-fg',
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
                    'min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap',
                    statusFilter === st
                      ? 'bg-accent/15 border-accent/40 text-accent'
                      : 'bg-surface border-line text-fg-muted hover:text-fg',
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
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
                activeTab === 'lent'
                  ? 'No money lent records yet'
                  : 'No borrowed loans or EMIs yet'
              }
              description={
                activeTab === 'lent'
                  ? 'Track money you lend to friends or family with automatic interest and repayment reminders.'
                  : 'Track personal loans, bank EMIs, and repayment schedules with amortization tracking.'
              }
              actionLabel={activeTab === 'lent' ? 'Record Money Lent' : 'Add Borrowed Loan / EMI'}
              onAction={() => {
                setCalcPreset(null);
                setCreateOpen(true);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {loans.map((loan, idx) => {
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
                    <Card className="p-5 space-y-4 hover:border-accent/40 transition-colors">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            href={`${ROUTES.LOANS}/${loan.id}`}
                            className="text-base font-semibold text-fg hover:text-accent transition-colors truncate block"
                          >
                            {loan.counterparty.name}
                          </Link>
                          <p className="text-xs text-fg-muted mt-0.5">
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
                      <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                        <div>
                          <p className="text-fg-muted">Principal</p>
                          <p className="font-semibold text-fg mt-0.5">
                            {formatMoney(loan.principal, { currency: loan.currency })}
                          </p>
                        </div>
                        <div>
                          <p className="text-fg-muted">Paid</p>
                          <p className="font-semibold text-gain mt-0.5">
                            {formatMoney(loan.totalPaidMinor, { currency: loan.currency })}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-fg-muted">Outstanding</p>
                          <AmountText
                            minorUnits={
                              loan.direction === 'lent'
                                ? loan.outstandingMinor
                                : -loan.outstandingMinor
                            }
                            currency={loan.currency}
                            className="font-semibold mt-0.5 block"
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
                        <div className="h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-300',
                              loan.status === 'closed'
                                ? 'bg-gain'
                                : loan.status === 'overdue'
                                  ? 'bg-loss'
                                  : 'bg-accent',
                            )}
                            style={{ width: `${Math.min(100, Math.max(0, loan.repaidPercent))}%` }}
                          />
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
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
                            className="inline-flex items-center justify-center min-h-[36px] px-3 rounded-xl text-xs font-medium text-fg-secondary hover:text-fg hover:bg-surface-muted transition-colors"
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
                              className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-xl text-xs font-medium text-gain hover:bg-gain/10 transition-colors"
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
          )}
        </div>
      )}

      {/* Create Loan Modal */}
      {createOpen ? (
        <LoanFormModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          defaultDirection={activeTab === 'borrowed' ? 'borrowed' : 'lent'}
          calculatorPreset={calcPreset}
          submitting={createMutation.isPending}
          onSubmit={async (input) => {
            await createMutation.mutateAsync(input);
            setCreateOpen(false);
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
