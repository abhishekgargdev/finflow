'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { SlidersHorizontal } from 'lucide-react';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useAdjustBalanceMutation } from '@/modules/accounts/hooks';
import {
  adjustBalanceSchema,
  type AccountDTO,
  type AdjustBalanceInput,
} from '@/modules/accounts/schema';

export interface AdjustBalanceModalProps {
  open?: boolean;
  account: AccountDTO | null;
  onClose: () => void;
}

export function AdjustBalanceModal({ open, account, onClose }: AdjustBalanceModalProps) {
  const isOpen = open ?? Boolean(account);
  const adjustMutation = useAdjustBalanceMutation();

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useForm<AdjustBalanceInput>({
    resolver: zodResolver(adjustBalanceSchema),
    defaultValues: {
      newBalanceMinor: 0,
      reason: '',
    },
  });

  useEffect(() => {
    if (!account || !isOpen) return;
    reset({
      newBalanceMinor: account.currentBalance,
      reason: '',
    });
  }, [account, isOpen, reset]);

  const newBalanceMinor = useWatch({ control, name: 'newBalanceMinor' }) ?? 0;
  const busy = isSubmitting || adjustMutation.isPending;

  if (!account || !isOpen) return null;

  const deltaMinor = newBalanceMinor - account.currentBalance;

  const onSubmit = async (values: AdjustBalanceInput) => {
    await adjustMutation.mutateAsync({
      accountId: account.id,
      input: values,
    });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Adjust Balance — ${account.name}`}
      description="Creates an audited balance adjustment entry so reconciliation remains exact."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="adjust-balance-form"
            loading={busy}
            disabled={deltaMinor === 0}
            leftIcon={<SlidersHorizontal className="h-4 w-4" />}
          >
            Save Adjustment
          </Button>
        </>
      }
    >
      <form id="adjust-balance-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle/60 p-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-fg-muted">Current balance:</span>
            <span className="font-semibold text-fg tabular-nums">
              {formatMoney(account.currentBalance, { currency: account.currency })}
            </span>
          </div>
          {account.type === 'credit_card' && account.currentBalance !== 0 ? (
            <button
              type="button"
              onClick={() => {
                setValue('newBalanceMinor', 0, { shouldDirty: true, shouldValidate: true });
                setValue('reason', 'Credit card balance settled', {
                  shouldDirty: true,
                  shouldValidate: true,
                });
              }}
              className="cursor-pointer rounded-lg border border-gain/40 bg-gain-soft/20 px-2.5 py-1 text-[11px] font-semibold text-gain transition-colors hover:bg-gain-soft/30"
            >
              Settle to 0
            </button>
          ) : null}
        </div>

        <FormField
          control={control}
          name="newBalanceMinor"
          label="Actual verified balance"
          required
          render={({ field, hasError, id }) => (
            <MoneyInput
              id={id}
              value={field.value}
              onChange={(minor) => field.onChange(minor ?? 0)}
              currency={account.currency}
              allowNegative
              hasError={hasError}
              disabled={busy}
            />
          )}
        />

        {deltaMinor !== 0 ? (
          <div className="flex items-center justify-between rounded-xl border border-line bg-surface-subtle/40 px-3 py-2 text-xs">
            <span className="text-fg-muted">Adjustment delta</span>
            <span
              className={cn(
                'font-semibold tabular-nums',
                deltaMinor > 0 ? 'text-gain' : 'text-loss',
              )}
            >
              {deltaMinor > 0 ? '+' : ''}
              {formatMoney(deltaMinor, { currency: account.currency })}
            </span>
          </div>
        ) : null}

        <FormField
          control={control}
          name="reason"
          label="Audit reason"
          required
          render={({ field, hasError, id }) => (
            <Textarea
              {...field}
              id={id}
              placeholder="e.g. Reconciled against bank statement dated 10 Dec"
              hasError={hasError}
              disabled={busy}
            />
          )}
        />
      </form>
    </Modal>
  );
}
