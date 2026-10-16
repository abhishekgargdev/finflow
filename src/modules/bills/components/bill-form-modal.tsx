'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import {
  BILL_AMOUNT_MODES,
  BILL_FREQUENCIES,
  BILL_FREQUENCY_LABELS,
  BILL_LIMITS,
  BILL_STATUSES,
  BILL_TYPE_META,
  BILL_TYPES,
  type BillAmountMode,
  type BillFrequency,
  type BillStatus,
  type BillType,
} from '@/constants/bills';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import { useCategoryTreeQuery } from '@/modules/categories/hooks';
import { useCreateBillMutation, useUpdateBillMutation } from '../hooks';
import type { BillDTO, DetectedSubscriptionSuggestionDTO } from '../schema';

export interface BillFormModalProps {
  open: boolean;
  onClose: () => void;
  bill?: BillDTO | null;
  prefill?: DetectedSubscriptionSuggestionDTO | null;
  defaultCurrency?: CurrencyCode;
}

export function BillFormModal({
  open,
  onClose,
  bill,
  prefill,
  defaultCurrency = DEFAULT_CURRENCY,
}: BillFormModalProps) {
  const formKey = `${open ? 'open' : 'closed'}:${bill?.id ?? prefill?.normalizedMerchant ?? 'new'}`;

  return (
    <BillFormModalInner
      key={formKey}
      open={open}
      onClose={onClose}
      bill={bill}
      prefill={prefill}
      defaultCurrency={defaultCurrency}
    />
  );
}

function BillFormModalInner({
  open,
  onClose,
  bill,
  prefill,
  defaultCurrency = DEFAULT_CURRENCY,
}: BillFormModalProps) {
  const isEditing = Boolean(bill);
  const accountsQuery = useAccountsQuery();
  const categoriesQuery = useCategoryTreeQuery({ type: 'expense' });
  const createMutation = useCreateBillMutation();
  const updateMutation = useUpdateBillMutation();

  const [name, setName] = useState(() => bill?.name ?? prefill?.merchant ?? '');
  const [provider, setProvider] = useState(() => bill?.provider ?? prefill?.merchant ?? '');
  const [type, setType] = useState<BillType>(
    () => bill?.type ?? (prefill ? 'subscription' : 'utility'),
  );
  const [amountMinor, setAmountMinor] = useState<number | null>(
    () => bill?.amount ?? prefill?.estimatedAmountMinor ?? null,
  );
  const [amountType, setAmountType] = useState<BillAmountMode>(() => bill?.amountType ?? 'fixed');
  const [currency, setCurrency] = useState<CurrencyCode>(
    () => bill?.currency ?? prefill?.currency ?? defaultCurrency,
  );
  const [frequency, setFrequency] = useState<BillFrequency>(
    () => bill?.frequency ?? prefill?.detectedFrequency ?? 'monthly',
  );
  const [customIntervalDays, setCustomIntervalDays] = useState(() =>
    String(bill?.customIntervalDays ?? 30),
  );
  const [dueDay, setDueDay] = useState(() =>
    bill
      ? bill.dueDay
        ? String(bill.dueDay)
        : ''
      : prefill
        ? String(prefill.suggestedDueDay)
        : String(new Date().getUTCDate()),
  );
  const [dueDate, setDueDate] = useState(() => (bill?.dueDate ? bill.dueDate.slice(0, 10) : ''));
  const [reminderCsv, setReminderCsv] = useState(() =>
    (bill?.reminderDaysBefore ?? BILL_LIMITS.DEFAULT_REMINDER_DAYS).join(', '),
  );
  const [accountId, setAccountId] = useState(() => bill?.accountId ?? prefill?.accountId ?? '');
  const [categoryId, setCategoryId] = useState(() => bill?.categoryId ?? prefill?.categoryId ?? '');
  const [autoPay, setAutoPay] = useState(() => bill?.autoPay ?? Boolean(prefill));
  const [status, setStatus] = useState<BillStatus>(() => bill?.status ?? 'active');
  const [startDate, setStartDate] = useState(() =>
    bill ? bill.startDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState(() => (bill?.endDate ? bill.endDate.slice(0, 10) : ''));
  const [url, setUrl] = useState(() => bill?.url ?? '');
  const [notes, setNotes] = useState(
    () =>
      bill?.notes ??
      (prefill ? `Detected from ${prefill.occurrencesCount} repeated merchant charges.` : ''),
  );
  const [priceChangeNote, setPriceChangeNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const accounts = accountsQuery.data?.accounts ?? [];
  const flatCategories = (categoriesQuery.data?.nodes ?? []).flatMap((node) => [
    { id: node.id, label: node.name },
    ...node.children.map((child) => ({ id: child.id, label: `${node.name} / ${child.name}` })),
  ]);

  const isPending = createMutation.isPending || updateMutation.isPending;
  const amountChanged = Boolean(bill && amountMinor !== null && amountMinor !== bill.amount);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim()) {
      setErrorMsg('Please enter a bill or subscription name.');
      return;
    }
    if (!amountMinor || amountMinor <= 0) {
      setErrorMsg('Amount must be greater than zero.');
      return;
    }

    const parsedDueDay = dueDay.trim() ? Number.parseInt(dueDay, 10) : null;
    if (parsedDueDay !== null && (Number.isNaN(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 31)) {
      setErrorMsg('Due day must be between 1 and 31.');
      return;
    }
    if (parsedDueDay === null && !dueDate.trim()) {
      setErrorMsg('Provide either a recurring due day (1–31) or a specific due date.');
      return;
    }

    const reminderDaysBefore = reminderCsv
      .split(',')
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n >= 0 && n <= BILL_LIMITS.MAX_REMINDER_DAYS)
      .slice(0, BILL_LIMITS.MAX_REMINDER_ENTRIES);

    const payload = {
      name: name.trim(),
      provider: provider.trim(),
      type,
      amount: amountMinor,
      amountType,
      currency,
      frequency,
      customIntervalDays:
        frequency === 'custom' ? Math.max(1, Number.parseInt(customIntervalDays, 10) || 30) : null,
      dueDay: parsedDueDay,
      dueDate: dueDate.trim() ? `${dueDate.trim()}T00:00:00.000Z` : null,
      reminderDaysBefore:
        reminderDaysBefore.length > 0 ? reminderDaysBefore : [...BILL_LIMITS.DEFAULT_REMINDER_DAYS],
      accountId: accountId || null,
      categoryId: categoryId || null,
      autoPay,
      status,
      startDate: startDate ? `${startDate}T00:00:00.000Z` : new Date().toISOString(),
      endDate: endDate.trim() ? `${endDate.trim()}T00:00:00.000Z` : null,
      url: url.trim(),
      notes: notes.trim(),
    };

    try {
      if (bill) {
        await updateMutation.mutateAsync({
          id: bill.id,
          data: {
            ...payload,
            ...(amountChanged && priceChangeNote.trim()
              ? { priceChangeNote: priceChangeNote.trim() }
              : {}),
          },
        });
      } else {
        await createMutation.mutateAsync(payload);
      }
      onClose();
    } catch {
      // Toast handled by mutation
    }
  };

  return (
    <Modal
      open={open}
      onClose={isPending ? () => undefined : onClose}
      title={isEditing ? 'Edit bill or subscription' : 'Add bill or subscription'}
      description="Track recurring bills, memberships, EMIs, and automated payment reminders."
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" form="bill-form" loading={isPending}>
            {isEditing ? 'Save changes' : 'Add bill'}
          </Button>
        </>
      }
    >
      <form id="bill-form" onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <div className="rounded-xl border border-loss/30 bg-loss-soft px-3.5 py-2.5 text-xs text-loss">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-name">
              Name
            </label>
            <Input
              id="bill-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Netflix Premium, Electricity Bill"
              disabled={isPending}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-provider">
              Provider / Merchant
            </label>
            <Input
              id="bill-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              placeholder="e.g. BESCOM, Netflix, HDFC"
              disabled={isPending}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-type">
              Type
            </label>
            <Select
              id="bill-type"
              value={type}
              onChange={(e) => setType(e.target.value as BillType)}
              disabled={isPending}
              options={BILL_TYPES.map((t) => ({ value: t, label: BILL_TYPE_META[t].label }))}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-amount">
              Amount
            </label>
            <MoneyInput
              id="bill-amount"
              value={amountMinor}
              onChange={setAmountMinor}
              currency={currency}
              disabled={isPending}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-amount-mode">
              Amount Type
            </label>
            <Select
              id="bill-amount-mode"
              value={amountType}
              onChange={(e) => setAmountType(e.target.value as BillAmountMode)}
              disabled={isPending}
              options={BILL_AMOUNT_MODES.map((m) => ({
                value: m,
                label: m === 'fixed' ? 'Fixed' : 'Estimated (variable)',
              }))}
            />
          </div>
        </div>

        {amountChanged ? (
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-price-note">
              Price change note (recorded in price history)
            </label>
            <Input
              id="bill-price-note"
              value={priceChangeNote}
              onChange={(e) => setPriceChangeNote(e.target.value)}
              placeholder="e.g. Annual plan tariff increase"
              disabled={isPending}
            />
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-freq">
              Frequency
            </label>
            <Select
              id="bill-freq"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as BillFrequency)}
              disabled={isPending}
              options={BILL_FREQUENCIES.map((f) => ({ value: f, label: BILL_FREQUENCY_LABELS[f] }))}
            />
          </div>
          {frequency === 'custom' ? (
            <div>
              <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-interval">
                Every (days)
              </label>
              <Input
                id="bill-interval"
                type="number"
                min={1}
                max={365}
                value={customIntervalDays}
                onChange={(e) => setCustomIntervalDays(e.target.value)}
                disabled={isPending}
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-due-day">
                Due day (1–31)
              </label>
              <Input
                id="bill-due-day"
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                disabled={isPending}
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-due-date">
              Specific due date
            </label>
            <Input
              id="bill-due-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              disabled={isPending}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-currency">
              Currency
            </label>
            <Select
              id="bill-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              disabled={isPending}
              options={SUPPORTED_CURRENCY_CODES.map((c) => ({ value: c, label: c }))}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-account">
              Payment Account
            </label>
            <Select
              id="bill-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              disabled={isPending}
              options={[
                { value: '', label: 'Select account (optional)' },
                ...accounts.map((acc) => ({ value: acc.id, label: acc.name })),
              ]}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-category">
              Expense Category
            </label>
            <Select
              id="bill-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              disabled={isPending}
              options={[
                { value: '', label: 'Select category (optional)' },
                ...flatCategories.map((c) => ({ value: c.id, label: c.label })),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-reminders">
              Remind days before
            </label>
            <Input
              id="bill-reminders"
              value={reminderCsv}
              onChange={(e) => setReminderCsv(e.target.value)}
              placeholder="7, 3, 1"
              disabled={isPending}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-start">
              Start date
            </label>
            <Input
              id="bill-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              disabled={isPending}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-end">
              End date (optional)
            </label>
            <Input
              id="bill-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              disabled={isPending}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-url">
              Billing portal URL (https://)
            </label>
            <Input
              id="bill-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://billing.provider.com"
              disabled={isPending}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-status">
              Status
            </label>
            <Select
              id="bill-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as BillStatus)}
              disabled={isPending}
              options={BILL_STATUSES.map((s) => ({
                value: s,
                label: s.charAt(0).toUpperCase() + s.slice(1),
              }))}
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
          <div>
            <p className="text-sm font-medium text-fg">Auto-pay enabled</p>
            <p className="text-xs text-fg-muted">
              Mark whether this bill debits automatically on its due date
            </p>
          </div>
          <input
            type="checkbox"
            checked={autoPay}
            onChange={(e) => setAutoPay(e.target.checked)}
            disabled={isPending}
            aria-label="Auto-pay enabled"
            className="h-4 w-4 accent-accent cursor-pointer"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="bill-notes">
            Notes
          </label>
          <Input
            id="bill-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Consumer number, policy ID, or cancellation instructions"
            disabled={isPending}
          />
        </div>
      </form>
    </Modal>
  );
}
