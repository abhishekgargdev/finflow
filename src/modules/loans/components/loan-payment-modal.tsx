'use client';

import { useState, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import {
  LOAN_PAYMENT_TYPES,
  LOAN_PAYMENT_TYPE_LABELS,
  type LoanPaymentType,
} from '@/constants/loans';
import { toInputDateString } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import type { LoanDTO, RecordLoanPaymentInput } from '@/modules/loans/schema';

export interface LoanPaymentModalProps {
  open: boolean;
  onClose: () => void;
  loan: LoanDTO | null;
  submitting: boolean;
  onSubmit: (input: RecordLoanPaymentInput) => Promise<void> | void;
}

const PAYMENT_TYPE_OPTIONS = LOAN_PAYMENT_TYPES.map((t) => ({
  value: t,
  label: LOAN_PAYMENT_TYPE_LABELS[t],
}));

export function LoanPaymentModal({
  open,
  onClose,
  loan,
  submitting,
  onSubmit,
}: LoanPaymentModalProps) {
  const accountsQuery = useAccountsQuery();
  const accounts = accountsQuery.data?.accounts ?? [];

  const [amount, setAmount] = useState<number>(
    loan?.emi?.amount && loan.emi.amount < (loan?.outstandingMinor ?? 0)
      ? loan.emi.amount
      : (loan?.outstandingMinor ?? 0),
  );
  const [dateStr, setDateStr] = useState(toInputDateString(new Date()));
  const [type, setType] = useState<LoanPaymentType>('full');
  const [accountId, setAccountId] = useState('');
  const [syncTransaction, setSyncTransaction] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!loan) return null;

  const accountOptions = [
    { value: '', label: 'Do not link an account' },
    ...accounts.map((acc) => ({
      value: acc.id,
      label: `${acc.name} (${formatMoney(acc.currentBalance, { currency: acc.currency })})`,
    })),
  ];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (amount <= 0) {
      setError('Payment amount must be greater than zero.');
      return;
    }
    if (syncTransaction && !accountId) {
      setError('Select an account to sync this payment with your balance and ledger.');
      return;
    }

    await onSubmit({
      amount: Math.trunc(amount),
      date: new Date(`${dateStr}T00:00:00.000Z`),
      accountId: accountId || null,
      type,
      notes: notes.trim(),
      syncTransaction,
      categoryId: null,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Record Payment · ${loan.counterparty.name}`}
      description={`Outstanding balance: ${formatMoney(loan.outstandingMinor, { currency: loan.currency })}`}
      size="md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="loan-payment-form" loading={submitting}>
            Record Payment
          </Button>
        </div>
      }
    >
      <form id="loan-payment-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Quick Fill Buttons */}
        <div className="flex flex-wrap gap-2">
          {loan.emi && loan.emi.amount > 0 ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAmount(Math.min(loan.emi!.amount, loan.outstandingMinor))}
            >
              1 EMI ({formatMoney(loan.emi.amount, { currency: loan.currency })})
            </Button>
          ) : null}
          {loan.outstandingMinor > 0 ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setAmount(loan.outstandingMinor);
                setType('full');
              }}
            >
              Full Outstanding ({formatMoney(loan.outstandingMinor, { currency: loan.currency })})
            </Button>
          ) : null}
        </div>

        <FieldWrapper label="Payment Amount" htmlFor="lp-amount" required>
          <MoneyInput
            id="lp-amount"
            value={amount}
            onChange={(v) => setAmount(v ?? 0)}
            currency={loan.currency}
            disabled={submitting}
          />
        </FieldWrapper>

        <div className="grid grid-cols-2 gap-3">
          <FieldWrapper label="Payment Type" htmlFor="lp-type">
            <Select
              id="lp-type"
              value={type}
              onChange={(e) => setType(e.target.value as LoanPaymentType)}
              options={PAYMENT_TYPE_OPTIONS}
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Payment Date" htmlFor="lp-date" required>
            <Input
              id="lp-date"
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              disabled={submitting}
            />
          </FieldWrapper>
        </div>

        <FieldWrapper label="Account (optional)" htmlFor="lp-account">
          <Select
            id="lp-account"
            value={accountId}
            onChange={(e) => {
              const val = e.target.value;
              setAccountId(val);
              if (val) setSyncTransaction(true);
              else setSyncTransaction(false);
            }}
            options={accountOptions}
            disabled={submitting}
          />
        </FieldWrapper>

        {accountId ? (
          <label className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-muted/40 p-3 text-xs text-fg-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={syncTransaction}
              onChange={(e) => setSyncTransaction(e.target.checked)}
              className="h-4 w-4 mt-0.5 rounded accent-accent"
            />
            <span>
              Automatically create a matching{' '}
              <strong className="text-fg">
                {loan.direction === 'lent' ? 'Income' : 'Expense'}
              </strong>{' '}
              entry and update the selected account balance atomically.
            </span>
          </label>
        ) : null}

        <FieldWrapper label="Notes (optional)" htmlFor="lp-notes">
          <Input
            id="lp-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., UPI Ref #8821 or EMI #4"
            disabled={submitting}
          />
        </FieldWrapper>

        {error ? (
          <p role="alert" className="text-xs text-loss">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
