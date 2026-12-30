'use client';

import { Paperclip, Trash2 } from 'lucide-react';
import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import {
  CURRENCIES,
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  LOAN_DIRECTIONS,
  LOAN_DIRECTION_LABELS,
  LOAN_EMI_FREQUENCIES,
  LOAN_EMI_FREQUENCY_LABELS,
  LOAN_INTEREST_TYPES,
  LOAN_INTEREST_TYPE_LABELS,
  type LoanDirection,
  type LoanEmiFrequency,
  type LoanInterestType,
} from '@/constants/loans';
import { API_ROUTES } from '@/constants/routes';
import { toInputDateString } from '@/lib/date';
import { http } from '@/lib/http';
import { formatMoney } from '@/lib/money';
import { calculateEmiMinor } from '@/modules/loans/calculations';
import type { EmiCalculatorPreset } from '@/modules/loans/components/loan-emi-calculator';
import type { CreateLoanInput, LoanAttachmentDTO, LoanDTO } from '@/modules/loans/schema';

export interface LoanFormModalProps {
  open: boolean;
  onClose: () => void;
  defaultDirection?: LoanDirection;
  defaultCounterparty?: {
    name: string;
    phone?: string | null;
    email?: string | null;
    currency?: CurrencyCode;
  } | null;
  editingLoan?: LoanDTO | null;
  calculatorPreset?: EmiCalculatorPreset | null;
  submitting: boolean;
  onSubmit: (input: CreateLoanInput) => Promise<void> | void;
}

const CURRENCY_OPTIONS = SUPPORTED_CURRENCY_CODES.map((code) => ({
  value: code,
  label: `${CURRENCIES[code].symbol} ${code}`,
}));

const INTEREST_OPTIONS = LOAN_INTEREST_TYPES.map((t) => ({
  value: t,
  label: LOAN_INTEREST_TYPE_LABELS[t],
}));

const FREQUENCY_OPTIONS = LOAN_EMI_FREQUENCIES.map((f) => ({
  value: f,
  label: LOAN_EMI_FREQUENCY_LABELS[f],
}));

export function LoanFormModal({
  open,
  onClose,
  defaultDirection = 'lent',
  defaultCounterparty,
  editingLoan,
  calculatorPreset,
  submitting,
  onSubmit,
}: LoanFormModalProps) {
  const [direction, setDirection] = useState<LoanDirection>(
    editingLoan?.direction ?? defaultDirection,
  );
  const [name, setName] = useState(
    editingLoan?.counterparty.name ?? defaultCounterparty?.name ?? '',
  );
  const [phone, setPhone] = useState(
    editingLoan?.counterparty.phone ?? defaultCounterparty?.phone ?? '',
  );
  const [email, setEmail] = useState(
    editingLoan?.counterparty.email ?? defaultCounterparty?.email ?? '',
  );
  const [principal, setPrincipal] = useState(
    editingLoan?.principal ?? calculatorPreset?.principalMinor ?? 0,
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    editingLoan?.currency ?? defaultCounterparty?.currency ?? DEFAULT_CURRENCY,
  );
  const [interestType, setInterestType] = useState<LoanInterestType>(
    editingLoan?.interestType ??
      (calculatorPreset && calculatorPreset.annualRatePercent > 0 ? 'compound' : 'none'),
  );
  const [interestRate, setInterestRate] = useState(
    editingLoan
      ? String(editingLoan.interestRate)
      : calculatorPreset
        ? String(calculatorPreset.annualRatePercent)
        : '0',
  );
  const [startDate, setStartDate] = useState(
    toInputDateString(editingLoan ? new Date(editingLoan.startDate) : new Date()),
  );
  const [dueDate, setDueDate] = useState(
    editingLoan?.dueDate ? toInputDateString(new Date(editingLoan.dueDate)) : '',
  );
  const [hasEmi, setHasEmi] = useState(Boolean(editingLoan?.emi || calculatorPreset));
  const [emiFrequency, setEmiFrequency] = useState<LoanEmiFrequency>(
    editingLoan?.emi?.frequency ?? calculatorPreset?.frequency ?? 'monthly',
  );
  const [emiInstallments, setEmiInstallments] = useState(
    String(editingLoan?.emi?.totalInstallments ?? calculatorPreset?.totalInstallments ?? 12),
  );
  const [emiAmountOverride, setEmiAmountOverride] = useState<number>(editingLoan?.emi?.amount ?? 0);
  const [notes, setNotes] = useState(editingLoan?.notes ?? '');
  const [notifyCounterparty, setNotifyCounterparty] = useState(
    Boolean(editingLoan?.notifyCounterpartyOnOverdue),
  );
  const [attachments, setAttachments] = useState<LoanAttachmentDTO[]>(
    editingLoan?.attachments ?? [],
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedRate =
    interestType === 'none' ? 0 : Math.max(0, Number.parseFloat(interestRate) || 0);
  const parsedInstallments = Math.max(1, Math.min(600, Math.trunc(Number(emiInstallments) || 12)));

  const autoEmiMinor = useMemo(() => {
    if (!hasEmi || principal <= 0) return 0;
    return calculateEmiMinor({
      principalMinor: principal,
      annualRatePercent: parsedRate,
      totalInstallments: parsedInstallments,
      frequency: emiFrequency,
    });
  }, [hasEmi, principal, parsedRate, parsedInstallments, emiFrequency]);

  const handleAttachmentUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await http.postFormData<{
        url: string;
        name: string;
        size: number;
        mimeType: string;
      }>(API_ROUTES.EXPENSES_RECEIPTS, formData);
      setAttachments((prev) => [
        ...prev.slice(0, 4),
        {
          name: res.data.name,
          url: res.data.url,
          size: res.data.size,
          mimeType: res.data.mimeType,
        },
      ]);
    } catch {
      setError('Could not upload attachment (max 500KB JPEG/PNG/WebP).');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Counterparty name is required.');
      return;
    }
    if (principal <= 0) {
      setError('Enter a principal amount greater than zero.');
      return;
    }
    if (
      dueDate &&
      new Date(`${dueDate}T00:00:00.000Z`).getTime() <
        new Date(`${startDate}T00:00:00.000Z`).getTime()
    ) {
      setError('Due date cannot be earlier than start date.');
      return;
    }

    await onSubmit({
      direction,
      counterparty: {
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim().toLowerCase() || null,
      },
      principal: Math.trunc(principal),
      currency,
      interestType,
      interestRate: parsedRate,
      startDate: new Date(`${startDate}T00:00:00.000Z`),
      dueDate: dueDate ? new Date(`${dueDate}T00:00:00.000Z`) : null,
      emi: hasEmi
        ? {
            amount: emiAmountOverride > 0 ? Math.trunc(emiAmountOverride) : autoEmiMinor,
            frequency: emiFrequency,
            totalInstallments: parsedInstallments,
          }
        : null,
      notes: notes.trim(),
      attachments,
      notifyCounterpartyOnOverdue: notifyCounterparty,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingLoan ? 'Edit Loan Record' : 'New Lending / Borrowing Record'}
      description="Track personal loans, money lent to friends, or bank EMIs with automatic interest."
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="loan-form" loading={submitting} disabled={uploading}>
            {editingLoan ? 'Save Changes' : 'Create Record'}
          </Button>
        </div>
      }
    >
      <form id="loan-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Direction Switcher */}
        <div className="bg-surface-muted grid grid-cols-2 gap-2 rounded-xl border border-line p-1">
          {LOAN_DIRECTIONS.map((dir) => {
            const active = direction === dir;
            return (
              <button
                key={dir}
                type="button"
                onClick={() => setDirection(dir)}
                className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'border border-line bg-surface text-fg shadow-sm'
                    : 'text-fg-muted hover:text-fg'
                }`}
              >
                {LOAN_DIRECTION_LABELS[dir]}
              </button>
            );
          })}
        </div>

        {/* Counterparty */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FieldWrapper
            label={direction === 'lent' ? 'Borrower Name' : 'Lender / Bank Name'}
            htmlFor="loan-cp-name"
            required
          >
            <Input
              id="loan-cp-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={direction === 'lent' ? 'e.g., Rohan Verma' : 'e.g., HDFC Home Loan'}
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Phone (for WhatsApp)" htmlFor="loan-cp-phone">
            <Input
              id="loan-cp-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Email (for Reminders)" htmlFor="loan-cp-email">
            <Input
              id="loan-cp-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              disabled={submitting}
            />
          </FieldWrapper>
        </div>

        {/* Principal, Currency, Interest */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <FieldWrapper label="Principal Amount" htmlFor="loan-principal" required>
              <MoneyInput
                id="loan-principal"
                value={principal}
                onChange={(v) => setPrincipal(v ?? 0)}
                currency={currency}
                disabled={submitting}
              />
            </FieldWrapper>
          </div>

          <FieldWrapper label="Currency" htmlFor="loan-currency">
            <Select
              id="loan-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              options={CURRENCY_OPTIONS}
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Annual Rate (%)" htmlFor="loan-rate">
            <Input
              id="loan-rate"
              type="number"
              step="0.1"
              min="0"
              max="200"
              value={interestType === 'none' ? '0' : interestRate}
              onChange={(e) => setInterestRate(e.target.value)}
              disabled={submitting || interestType === 'none'}
            />
          </FieldWrapper>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FieldWrapper label="Interest Type" htmlFor="loan-interest-type">
            <Select
              id="loan-interest-type"
              value={interestType}
              onChange={(e) => {
                const next = e.target.value as LoanInterestType;
                setInterestType(next);
                if (next === 'none') setInterestRate('0');
              }}
              options={INTEREST_OPTIONS}
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Start Date" htmlFor="loan-start-date" required>
            <Input
              id="loan-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Due Date (optional)" htmlFor="loan-due-date">
            <Input
              id="loan-due-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              disabled={submitting}
            />
          </FieldWrapper>
        </div>

        {/* Optional EMI Schedule */}
        <div className="bg-surface-muted/30 space-y-3 rounded-xl border border-line p-3.5">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold text-fg">Enable EMI Schedule</span>
              <span className="text-[11px] text-fg-muted">
                Auto-calculates installment amount & full amortization table
              </span>
            </div>
            <input
              type="checkbox"
              checked={hasEmi}
              onChange={(e) => setHasEmi(e.target.checked)}
              className="h-4 w-4 rounded accent-accent"
            />
          </label>

          {hasEmi ? (
            <div className="grid grid-cols-1 gap-3 border-t border-line pt-2 sm:grid-cols-3">
              <FieldWrapper label="Frequency" htmlFor="loan-emi-freq">
                <Select
                  id="loan-emi-freq"
                  value={emiFrequency}
                  onChange={(e) => setEmiFrequency(e.target.value as LoanEmiFrequency)}
                  options={FREQUENCY_OPTIONS}
                  disabled={submitting}
                />
              </FieldWrapper>

              <FieldWrapper label="Total Installments" htmlFor="loan-emi-count">
                <Input
                  id="loan-emi-count"
                  type="number"
                  min="1"
                  max="600"
                  value={emiInstallments}
                  onChange={(e) => setEmiInstallments(e.target.value)}
                  disabled={submitting}
                />
              </FieldWrapper>

              <FieldWrapper
                label="EMI Amount (optional override)"
                htmlFor="loan-emi-amount"
                hint={
                  autoEmiMinor > 0
                    ? `Auto EMI: ${formatMoney(autoEmiMinor, { currency })}`
                    : undefined
                }
              >
                <MoneyInput
                  id="loan-emi-amount"
                  value={emiAmountOverride}
                  onChange={(v) => setEmiAmountOverride(v ?? 0)}
                  currency={currency}
                  disabled={submitting}
                />
              </FieldWrapper>
            </div>
          ) : null}
        </div>

        {/* Notes, Counterparty Overdue Reminder & Attachment */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FieldWrapper label="Notes (optional)" htmlFor="loan-notes">
            <Input
              id="loan-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Agreement terms, account reference..."
              disabled={submitting}
            />
          </FieldWrapper>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-fg-secondary">
              Document / Receipt (optional)
            </span>
            <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-surface px-3 text-xs text-fg-muted transition-colors hover:border-accent/50 hover:text-fg">
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{uploading ? 'Uploading...' : 'Attach receipt image (<=500KB)'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAttachmentUpload}
                className="sr-only"
                disabled={uploading || submitting}
              />
            </label>
          </div>
        </div>

        {attachments.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {attachments.map((att, idx) => (
              <div
                key={`${att.name}-${idx}`}
                className="bg-surface-muted inline-flex items-center gap-2 rounded-lg border border-line px-2.5 py-1 text-xs text-fg-secondary"
              >
                <span className="max-w-[160px] truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove ${att.name}`}
                  className="text-fg-muted hover:text-loss"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {direction === 'lent' ? (
          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-fg-secondary">
            <input
              type="checkbox"
              checked={notifyCounterparty}
              onChange={(e) => setNotifyCounterparty(e.target.checked)}
              className="h-4 w-4 rounded accent-accent"
            />
            <span>Also email counterparty automatically when overdue (requires email above)</span>
          </label>
        ) : null}

        {error ? (
          <p role="alert" className="text-xs text-loss">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
