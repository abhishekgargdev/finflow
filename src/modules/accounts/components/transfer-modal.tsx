'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftRight } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { ACCOUNT_LIMITS } from '@/constants/accounts';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import { useTransferMutation } from '@/modules/accounts/hooks';
import type { AccountDTO } from '@/modules/accounts/schema';

const transferFormSchema = z
  .object({
    fromAccountId: z.string().min(1, 'Select source account'),
    toAccountId: z.string().min(1, 'Select destination account'),
    amountMinor: z
      .number({ error: 'Enter a valid amount' })
      .int()
      .positive('Transfer amount must be greater than zero'),
    feeMinor: z.number().int().nonnegative(),
    note: z.string().trim().max(ACCOUNT_LIMITS.MAX_NOTE_LENGTH),
    occurredAt: z.date(),
  })
  .refine((data) => data.fromAccountId !== data.toAccountId, {
    message: 'Source and destination accounts must be different',
    path: ['toAccountId'],
  });

type TransferFormValues = z.infer<typeof transferFormSchema>;

export interface TransferModalProps {
  open: boolean;
  onClose: () => void;
  accounts: readonly AccountDTO[];
  presetFromAccountId?: string | null;
}

export function TransferModal({
  open,
  onClose,
  accounts,
  presetFromAccountId = null,
}: TransferModalProps) {
  const transferMutation = useTransferMutation();
  const activeAccounts = useMemo(
    () => accounts.filter((account) => !account.isArchived),
    [accounts],
  );

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<TransferFormValues>({
    resolver: zodResolver(transferFormSchema),
    defaultValues: {
      fromAccountId: '',
      toAccountId: '',
      amountMinor: 0,
      feeMinor: 0,
      note: '',
      occurredAt: new Date(),
    },
  });

  useEffect(() => {
    if (!open) return;
    const initialFrom =
      presetFromAccountId && activeAccounts.some((a) => a.id === presetFromAccountId)
        ? presetFromAccountId
        : (activeAccounts[0]?.id ?? '');
    const fromAcc = activeAccounts.find((a) => a.id === initialFrom);
    const initialTo =
      activeAccounts.find(
        (a) => a.id !== initialFrom && (!fromAcc || a.currency === fromAcc.currency),
      )?.id ?? '';

    reset({
      fromAccountId: initialFrom,
      toAccountId: initialTo,
      amountMinor: 0,
      feeMinor: 0,
      note: '',
      occurredAt: new Date(),
    });
  }, [open, presetFromAccountId, activeAccounts, reset]);

  const fromId = useWatch({ control, name: 'fromAccountId' });
  const toId = useWatch({ control, name: 'toAccountId' });
  const amountMinor = useWatch({ control, name: 'amountMinor' }) || 0;
  const feeMinor = useWatch({ control, name: 'feeMinor' }) || 0;

  const fromAccount = activeAccounts.find((a) => a.id === fromId) ?? null;
  const toAccount = activeAccounts.find((a) => a.id === toId) ?? null;
  const currency = fromAccount?.currency ?? DEFAULT_CURRENCY;
  const busy = isSubmitting || transferMutation.isPending;

  const fromCurrency = fromAccount?.currency ?? null;
  const destinationOptions = activeAccounts
    .filter((acc) => acc.id !== fromId && (!fromCurrency || acc.currency === fromCurrency))
    .map((acc) => ({
      value: acc.id,
      label: `${acc.name} (${formatMoney(acc.currentBalance, { currency: acc.currency })})`,
    }));

  const onSubmit = async (values: TransferFormValues) => {
    await transferMutation.mutateAsync({
      fromAccountId: values.fromAccountId,
      toAccountId: values.toAccountId,
      amountMinor: values.amountMinor,
      feeMinor: values.feeMinor,
      note: values.note,
      occurredAt: values.occurredAt.toISOString(),
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transfer Between Accounts"
      description="Atomically updates both account balances inside a single database transaction."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="transfer-accounts-form"
            loading={busy}
            disabled={activeAccounts.length < 2}
            leftIcon={<ArrowLeftRight className="h-4 w-4" />}
          >
            Confirm Transfer
          </Button>
        </>
      }
    >
      <form id="transfer-accounts-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={control}
          name="fromAccountId"
          label="From account"
          required
          render={({ field, hasError, id }) => (
            <Select
              id={id}
              value={field.value}
              onChange={(event) => field.onChange(event.target.value)}
              options={activeAccounts.map((acc) => ({
                value: acc.id,
                label: `${acc.name} (${formatMoney(acc.currentBalance, { currency: acc.currency })})`,
              }))}
              hasError={hasError}
              disabled={busy}
            />
          )}
        />

        <FormField
          control={control}
          name="toAccountId"
          label="To account"
          required
          render={({ field, hasError, id }) => (
            <Select
              id={id}
              value={field.value}
              onChange={(event) => field.onChange(event.target.value)}
              options={
                destinationOptions.length > 0
                  ? destinationOptions
                  : [{ value: '', label: 'No matching-currency destination account' }]
              }
              hasError={hasError}
              disabled={busy || destinationOptions.length === 0}
            />
          )}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={control}
            name="amountMinor"
            label="Transfer amount"
            required
            render={({ field, hasError, id }) => (
              <MoneyInput
                id={id}
                value={field.value || null}
                onChange={(minor) => field.onChange(minor ?? 0)}
                currency={currency}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="feeMinor"
            label="Transfer fee (optional)"
            hint="Deducted from source account"
            render={({ field, hasError, id }) => (
              <MoneyInput
                id={id}
                value={field.value || null}
                onChange={(minor) => field.onChange(minor ?? 0)}
                currency={currency}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={control}
            name="occurredAt"
            label="Transfer date"
            required
            render={({ field, hasError }) => (
              <DatePicker
                value={field.value}
                onChange={(date) => field.onChange(date ?? new Date())}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="note"
            label="Reference note"
            render={({ field, hasError, id }) => (
              <Input
                {...field}
                id={id}
                placeholder="e.g. Credit card bill payment"
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        </div>

        {fromAccount && toAccount && amountMinor > 0 ? (
          <div className="rounded-xl border border-line bg-surface-subtle/60 p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-fg-muted">{fromAccount.name} after transfer</span>
              <span className="font-semibold text-fg tabular-nums">
                {formatMoney(fromAccount.currentBalance - amountMinor - feeMinor, { currency })}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-fg-muted">{toAccount.name} after transfer</span>
              <span className="font-semibold text-gain tabular-nums">
                {formatMoney(toAccount.currentBalance + amountMinor, { currency })}
              </span>
            </div>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
