'use client';

import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Mail,
  MessageCircle,
  Paperclip,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import {
  LOAN_DIRECTION_LABELS,
  LOAN_EMI_FREQUENCY_LABELS,
  LOAN_INTEREST_TYPE_LABELS,
  LOAN_PAYMENT_TYPE_LABELS,
} from '@/constants/loans';
import { ROUTES } from '@/constants/routes';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { LoanFormModal } from '@/modules/loans/components/loan-form-modal';
import { LoanPaymentModal } from '@/modules/loans/components/loan-payment-modal';
import { LoanStatusChip } from '@/modules/loans/components/loan-status-chip';
import {
  useDeleteLoanMutation,
  useDeleteLoanPaymentMutation,
  useLoanDetailQuery,
  useRecordLoanPaymentMutation,
  useSendLoanReminderMutation,
  useUpdateLoanMutation,
} from '@/modules/loans/hooks';

export function LoanDetailWorkspace({ loanId }: { loanId: string }) {
  const router = useRouter();
  const detailQuery = useLoanDetailQuery(loanId);
  const updateMutation = useUpdateLoanMutation(loanId);
  const deleteMutation = useDeleteLoanMutation();
  const paymentMutation = useRecordLoanPaymentMutation(loanId);
  const deletePaymentMutation = useDeleteLoanPaymentMutation(loanId);
  const remindMutation = useSendLoanReminderMutation(loanId);

  const [editOpen, setEditOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [confirmDeleteLoan, setConfirmDeleteLoan] = useState(false);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);

  if (detailQuery.isPending) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-64 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        title="Could not load loan details"
        message="This loan may have been deleted or you no longer have access."
        onRetry={() => detailQuery.refetch()}
      />
    );
  }

  const { loan, payments, amortizationSchedule, whatsAppReminderUrl } = detailQuery.data;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center gap-2 text-xs text-fg-muted">
        <Link
          href={ROUTES.LOANS}
          className="inline-flex items-center gap-1.5 hover:text-fg transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Lending & Borrowing</span>
        </Link>
      </div>

      <PageHeader
        title={loan.counterparty.name}
        description={`${LOAN_DIRECTION_LABELS[loan.direction]} · ${LOAN_INTEREST_TYPE_LABELS[loan.interestType]}${loan.interestRate > 0 ? ` (${loan.interestRate}% p.a.)` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {loan.status !== 'closed' ? (
              <>
                <Button type="button" onClick={() => setPaymentOpen(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Record Payment</span>
                </Button>
                <a
                  href={whatsAppReminderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-gain/30 bg-gain/10 text-xs font-medium text-gain hover:bg-gain/15 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
                <Button
                  type="button"
                  variant="secondary"
                  loading={remindMutation.isPending}
                  disabled={!loan.counterparty.email}
                  title={
                    loan.counterparty.email
                      ? `Send email reminder to ${loan.counterparty.email}`
                      : 'Add counterparty email first'
                  }
                  onClick={() =>
                    remindMutation.mutate({ notifyCounterparty: true, notifyOwner: false })
                  }
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>Email Remind</span>
                </Button>
              </>
            ) : null}
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditOpen(true)}>
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              <span>Edit</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDeleteLoan(true)}
              aria-label="Delete loan"
            >
              <Trash2 className="h-4 w-4 text-loss" aria-hidden="true" />
            </Button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Principal"
          value={loan.principal}
          currency={loan.currency}
          subtitle={`Started ${loan.startDate.slice(0, 10)}`}
        />
        <StatCard
          label={loan.emi ? 'Scheduled Interest' : 'Accrued Interest'}
          value={loan.accruedInterestMinor}
          currency={loan.currency}
          subtitle={`Total payable: ${formatMoney(loan.totalPayableMinor, { currency: loan.currency })}`}
        />
        <StatCard
          label="Total Repaid"
          value={loan.totalPaidMinor}
          currency={loan.currency}
          subtitle={`${loan.repaidPercent}% settled across ${loan.paymentCount} payment(s)`}
        />
        <StatCard
          label="Outstanding Balance"
          value={loan.outstandingMinor}
          currency={loan.currency}
          subtitle={
            loan.nextDueDate
              ? `Next due ${loan.nextDueDate.slice(0, 10)}`
              : loan.status === 'closed'
                ? 'Closed'
                : 'Open-ended'
          }
        />
      </div>

      {/* Progress & Counterparty Metadata Card */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-fg-secondary">
            <LoanStatusChip status={loan.status} daysOverdue={loan.daysOverdue} />
            {loan.counterparty.phone ? (
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
                {loan.counterparty.phone}
              </span>
            ) : null}
            {loan.counterparty.email ? (
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
                {loan.counterparty.email}
              </span>
            ) : null}
            {loan.emi ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CalendarClock className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
                {formatMoney(loan.emi.amount, { currency: loan.currency })} ·{' '}
                {LOAN_EMI_FREQUENCY_LABELS[loan.emi.frequency]} ({loan.emi.totalInstallments} EMIs)
              </span>
            ) : null}
          </div>
          <span className="text-xs font-semibold text-fg tabular-nums">
            {loan.repaidPercent}% Repaid
          </span>
        </div>

        <div className="h-3 w-full rounded-full bg-surface-muted overflow-hidden">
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

        {loan.notes ? <p className="text-xs text-fg-secondary pt-1">{loan.notes}</p> : null}

        {loan.attachments.length > 0 ? (
          <div className="flex flex-wrap gap-2 pt-2 border-t border-line">
            {loan.attachments.map((att, idx) => (
              <a
                key={`${att.name}-${idx}`}
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-muted px-2.5 py-1 text-xs text-accent hover:underline"
              >
                <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{att.name}</span>
              </a>
            ))}
          </div>
        ) : null}
      </Card>

      {/* Two-Column Detail: Payment Timeline + Amortization Schedule */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Payment Timeline */}
        <Card className="xl:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">Payment Timeline</h2>
            <span className="text-xs text-fg-muted tabular-nums">{payments.length} entries</span>
          </div>

          {payments.length === 0 ? (
            <EmptyState
              illustration="lendingHandshake"
              illustrationTone="gain"
              title="No repayments recorded yet"
              description="Log a partial or full payment to track progress and update your balance."
              actionLabel={loan.status !== 'closed' ? 'Record First Payment' : undefined}
              onAction={loan.status !== 'closed' ? () => setPaymentOpen(true) : undefined}
            />
          ) : (
            <ol className="relative border-l border-line ml-2.5 space-y-4 pl-5">
              {payments.map((payment) => (
                <li key={payment.id} className="relative">
                  <span
                    className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-accent ring-4 ring-surface"
                    aria-hidden="true"
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <AmountText
                          minorUnits={loan.direction === 'lent' ? payment.amount : -payment.amount}
                          currency={loan.currency}
                          className="text-sm font-semibold"
                        />
                        <span className="text-[11px] text-fg-muted">
                          {LOAN_PAYMENT_TYPE_LABELS[payment.type]}
                        </span>
                      </div>
                      <p className="text-xs text-fg-muted tabular-nums mt-0.5">
                        {payment.date.slice(0, 10)}
                        {payment.linkedTransactionKind
                          ? ` · Synced to ${payment.linkedTransactionKind}`
                          : ''}
                      </p>
                      {payment.notes ? (
                        <p className="text-xs text-fg-secondary mt-1">{payment.notes}</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeletingPaymentId(payment.id)}
                      className="text-fg-muted hover:text-loss p-1.5 rounded-lg"
                      aria-label="Delete payment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>

        {/* Amortization Schedule */}
        <Card className="xl:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-fg">EMI Amortization Schedule</h2>
              <p className="text-xs text-fg-muted">
                Installment-by-installment principal, interest, and closing balance.
              </p>
            </div>
            {amortizationSchedule.length > 0 ? (
              <span className="text-xs text-fg-muted tabular-nums">
                {amortizationSchedule.filter((r) => r.status === 'paid').length}/
                {amortizationSchedule.length} paid
              </span>
            ) : null}
          </div>

          {amortizationSchedule.length === 0 ? (
            <EmptyState
              illustration="calendarBills"
              illustrationTone="info"
              title="No EMI schedule configured"
              description="Edit this loan and enable an EMI plan to view a full amortization schedule."
              actionLabel="Enable EMI Schedule"
              onAction={() => setEditOpen(true)}
            />
          ) : (
            <div className="max-h-[420px] overflow-auto rounded-xl border border-line">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted/60 text-fg-muted sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">#</th>
                    <th className="px-3 py-2.5 font-medium">Due Date</th>
                    <th className="px-3 py-2.5 font-medium text-right">EMI</th>
                    <th className="px-3 py-2.5 font-medium text-right">Principal</th>
                    <th className="px-3 py-2.5 font-medium text-right">Interest</th>
                    <th className="px-3 py-2.5 font-medium text-right">Balance</th>
                    <th className="px-3 py-2.5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {amortizationSchedule.map((row) => (
                    <tr key={row.installmentNo} className="hover:bg-surface-muted/30">
                      <td className="px-3 py-2 text-fg-muted">{row.installmentNo}</td>
                      <td className="px-3 py-2 text-fg-secondary">{row.dueDate.slice(0, 10)}</td>
                      <td className="px-3 py-2 text-right font-medium text-fg">
                        {formatMoney(row.emiMinor, { currency: loan.currency })}
                      </td>
                      <td className="px-3 py-2 text-right text-fg-secondary">
                        {formatMoney(row.principalComponentMinor, { currency: loan.currency })}
                      </td>
                      <td className="px-3 py-2 text-right text-amber-500">
                        {formatMoney(row.interestComponentMinor, { currency: loan.currency })}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-fg">
                        {formatMoney(row.closingBalanceMinor, { currency: loan.currency })}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={cn(
                            'text-[11px] font-medium capitalize',
                            row.status === 'paid'
                              ? 'text-gain'
                              : row.status === 'overdue'
                                ? 'text-loss'
                                : row.status === 'partial'
                                  ? 'text-amber-500'
                                  : 'text-fg-muted',
                          )}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Modals & Confirmations */}
      {editOpen ? (
        <LoanFormModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          editingLoan={loan}
          submitting={updateMutation.isPending}
          onSubmit={async (input) => {
            await updateMutation.mutateAsync(input);
            setEditOpen(false);
          }}
        />
      ) : null}

      {paymentOpen ? (
        <LoanPaymentModal
          open={paymentOpen}
          onClose={() => setPaymentOpen(false)}
          loan={loan}
          submitting={paymentMutation.isPending}
          onSubmit={async (input) => {
            await paymentMutation.mutateAsync(input);
            setPaymentOpen(false);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDeleteLoan}
        onClose={() => setConfirmDeleteLoan(false)}
        title="Delete Loan Record?"
        description={`Soft-delete the loan with ${loan.counterparty.name}. Linked personal income/expense entries are preserved.`}
        confirmLabel="Delete Loan"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          await deleteMutation.mutateAsync(loan.id);
          setConfirmDeleteLoan(false);
          router.push(ROUTES.LOANS);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingPaymentId)}
        onClose={() => setDeletingPaymentId(null)}
        title="Remove Payment Entry?"
        description="This removes the repayment from the loan timeline and recalculates the outstanding balance."
        confirmLabel="Remove Payment"
        variant="danger"
        loading={deletePaymentMutation.isPending}
        onConfirm={async () => {
          if (!deletingPaymentId) return;
          await deletePaymentMutation.mutateAsync(deletingPaymentId);
          setDeletingPaymentId(null);
        }}
      />
    </div>
  );
}
