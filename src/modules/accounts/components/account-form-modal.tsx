'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { IconColorPicker } from '@/components/common/icon-color-picker';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import {
  ACCOUNT_LIMITS,
  ACCOUNT_TYPE_MAP,
  ACCOUNT_TYPE_OPTIONS,
  ACCOUNT_TYPES,
  type AccountType,
} from '@/constants/accounts';
import { CATEGORY_COLOR_KEYS, CATEGORY_ICON_KEYS } from '@/constants/categories';
import { CURRENCIES, SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import { useCreateAccountMutation, useUpdateAccountMutation } from '@/modules/accounts/hooks';
import type { AccountDTO } from '@/modules/accounts/schema';
import { useCurrency } from '@/providers/currency-provider';

const accountFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(ACCOUNT_LIMITS.MIN_NAME_LENGTH, 'Enter at least 2 characters')
      .max(ACCOUNT_LIMITS.MAX_NAME_LENGTH, 'Maximum 60 characters'),
    type: z.enum(ACCOUNT_TYPES),
    bankName: z.string().trim().max(ACCOUNT_LIMITS.MAX_BANK_NAME_LENGTH),
    last4: z
      .string()
      .trim()
      .refine((value) => value === '' || /^\d{4}$/.test(value), {
        message: 'Enter exactly 4 digits or leave blank',
      }),
    currency: z.enum(SUPPORTED_CURRENCY_CODES),
    openingBalance: z.number().int(),
    minimumBalance: z.number().int().nonnegative().nullable(),
    isDefault: z.boolean(),
    creditLimit: z.number().int().positive().nullable(),
    billingDay: z.string(),
    dueDay: z.string(),
    icon: z.enum(CATEGORY_ICON_KEYS),
    color: z.enum(CATEGORY_COLOR_KEYS),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'credit_card' && (!data.creditLimit || data.creditLimit <= 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['creditLimit'],
        message: 'Credit limit is required for credit cards',
      });
    }
    for (const key of ['billingDay', 'dueDay'] as const) {
      if (data[key] !== '') {
        const num = Number(data[key]);
        if (!Number.isInteger(num) || num < 1 || num > 31) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: 'Enter a day between 1 and 31',
          });
        }
      }
    }
  });

type AccountFormValues = z.infer<typeof accountFormSchema>;

export interface AccountFormModalProps {
  open: boolean;
  onClose: () => void;
  editingAccount: AccountDTO | null;
}

export function AccountFormModal({ open, onClose, editingAccount }: AccountFormModalProps) {
  const { currency: activeCurrency } = useCurrency();
  const createMutation = useCreateAccountMutation();
  const updateMutation = useUpdateAccountMutation();

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: {
      name: '',
      type: 'bank',
      bankName: '',
      last4: '',
      currency: activeCurrency,
      openingBalance: 0,
      minimumBalance: null,
      isDefault: false,
      creditLimit: null,
      billingDay: '',
      dueDay: '',
      icon: 'landmark',
      color: 'sky',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingAccount) {
      reset({
        name: editingAccount.name,
        type: editingAccount.type,
        bankName: editingAccount.bankName ?? '',
        last4: editingAccount.last4 ?? '',
        currency: editingAccount.currency,
        openingBalance: editingAccount.openingBalance,
        minimumBalance: editingAccount.minimumBalance,
        isDefault: editingAccount.isDefault,
        creditLimit: editingAccount.creditLimit,
        billingDay: editingAccount.billingDay ? String(editingAccount.billingDay) : '',
        dueDay: editingAccount.dueDay ? String(editingAccount.dueDay) : '',
        icon: editingAccount.icon,
        color: editingAccount.color,
      });
    } else {
      reset({
        name: '',
        type: 'bank',
        bankName: '',
        last4: '',
        currency: activeCurrency,
        openingBalance: 0,
        minimumBalance: null,
        isDefault: false,
        creditLimit: null,
        billingDay: '',
        dueDay: '',
        icon: 'landmark',
        color: 'sky',
      });
    }
  }, [open, editingAccount, activeCurrency, reset]);

  const watchedName = useWatch({ control, name: 'name' });
  const watchedType = useWatch({ control, name: 'type' });
  const watchedCurrency = useWatch({ control, name: 'currency' });
  const watchedIcon = useWatch({ control, name: 'icon' });
  const watchedColor = useWatch({ control, name: 'color' });

  const busy = isSubmitting || createMutation.isPending || updateMutation.isPending;

  const onSubmit = async (values: AccountFormValues) => {
    const billingDay = values.billingDay ? Number(values.billingDay) : null;
    const dueDay = values.dueDay ? Number(values.dueDay) : null;

    if (editingAccount) {
      await updateMutation.mutateAsync({
        id: editingAccount.id,
        input: {
          name: values.name,
          bankName: values.bankName || null,
          last4: values.last4 || null,
          icon: values.icon,
          color: values.color,
          isDefault: values.isDefault,
          ...(editingAccount.type !== 'credit_card'
            ? { minimumBalance: values.minimumBalance }
            : {}),
          ...(editingAccount.type === 'credit_card'
            ? {
                creditLimit: values.creditLimit,
                billingDay,
                dueDay,
              }
            : {}),
        },
      });
    } else {
      // For credit cards, a positive opening balance entered as "amount currently owed" is stored negative.
      const signedOpening =
        values.type === 'credit_card' && values.openingBalance > 0
          ? -values.openingBalance
          : values.openingBalance;

      await createMutation.mutateAsync({
        name: values.name,
        type: values.type,
        bankName: values.bankName || null,
        last4: values.last4 || null,
        currency: values.currency,
        openingBalance: signedOpening,
        minimumBalance: values.type === 'credit_card' ? null : values.minimumBalance,
        icon: values.icon,
        color: values.color,
        isDefault: values.isDefault,
        creditLimit: values.type === 'credit_card' ? values.creditLimit : null,
        billingDay: values.type === 'credit_card' ? billingDay : null,
        dueDay: values.type === 'credit_card' ? dueDay : null,
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingAccount ? `Edit ${editingAccount.name}` : 'Add Account'}
      description="Track bank accounts, savings, cash wallets, and credit cards in exact minor units."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="account-form" loading={busy}>
            {editingAccount ? 'Save Changes' : 'Create Account'}
          </Button>
        </>
      }
    >
      <form id="account-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            control={control}
            name="name"
            label="Account name"
            required
            render={({ field, hasError, id }) => (
              <Input
                {...field}
                id={id}
                placeholder="e.g. HDFC Primary Savings"
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="type"
            label="Account type"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => {
                  const nextType = event.target.value as AccountType;
                  field.onChange(nextType);
                  const defaults = ACCOUNT_TYPE_MAP[nextType];
                  setValue('icon', defaults.defaultIcon);
                  setValue('color', defaults.defaultColor);
                }}
                options={ACCOUNT_TYPE_OPTIONS.map((opt) => ({
                  value: opt.type,
                  label: opt.label,
                }))}
                hasError={hasError}
                disabled={busy || Boolean(editingAccount)}
              />
            )}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField
            control={control}
            name="bankName"
            label="Bank or issuer"
            render={({ field, hasError, id }) => (
              <Input
                {...field}
                id={id}
                placeholder="e.g. HDFC, ICICI, Paytm"
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="last4"
            label="Last 4 digits"
            render={({ field, hasError, id }) => (
              <Input
                {...field}
                id={id}
                maxLength={4}
                inputMode="numeric"
                placeholder="4821"
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="currency"
            label="Currency"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                options={SUPPORTED_CURRENCY_CODES.map((code) => ({
                  value: code,
                  label: `${CURRENCIES[code].symbol} ${code}`,
                }))}
                hasError={hasError}
                disabled={busy || Boolean(editingAccount)}
              />
            )}
          />
        </div>

        {!editingAccount ? (
          <FormField
            control={control}
            name="openingBalance"
            label={watchedType === 'credit_card' ? 'Current amount used / owed' : 'Opening balance'}
            hint={
              watchedType === 'credit_card'
                ? 'Entered as owed balance (stored negative for net worth calculations)'
                : 'Use Adjust Balance later for audited corrections'
            }
            render={({ field, hasError, id }) => (
              <MoneyInput
                id={id}
                value={field.value}
                onChange={(minor) => field.onChange(minor ?? 0)}
                currency={watchedCurrency}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        ) : null}

        {watchedType !== 'credit_card' ? (
          <FormField
            control={control}
            name="minimumBalance"
            label="Minimum balance reminder (optional)"
            hint="FinFlow reminds you whenever this account drops below this balance."
            render={({ field, hasError, id }) => (
              <MoneyInput
                id={id}
                value={field.value}
                onChange={(minor) => field.onChange(minor)}
                currency={watchedCurrency}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        ) : null}

        {watchedType === 'credit_card' ? (
          <div className="grid grid-cols-1 gap-4 border-t border-line pt-2 sm:grid-cols-3">
            <FormField
              control={control}
              name="creditLimit"
              label="Credit limit"
              required
              render={({ field, hasError, id }) => (
                <MoneyInput
                  id={id}
                  value={field.value}
                  onChange={(minor) => field.onChange(minor)}
                  currency={watchedCurrency}
                  hasError={hasError}
                  disabled={busy}
                />
              )}
            />

            <FormField
              control={control}
              name="billingDay"
              label="Billing day (1-31)"
              render={({ field, hasError, id }) => (
                <Input
                  {...field}
                  id={id}
                  type="number"
                  min={1}
                  max={31}
                  placeholder="5"
                  hasError={hasError}
                  disabled={busy}
                />
              )}
            />

            <FormField
              control={control}
              name="dueDay"
              label="Due day (1-31)"
              render={({ field, hasError, id }) => (
                <Input
                  {...field}
                  id={id}
                  type="number"
                  min={1}
                  max={31}
                  placeholder="25"
                  hasError={hasError}
                  disabled={busy}
                />
              )}
            />
          </div>
        ) : null}

        <FormField
          control={control}
          name="isDefault"
          render={({ field }) => (
            <Checkbox
              checked={field.value}
              onChange={(event) => field.onChange(event.target.checked)}
              label="Set as default account for quick transactions"
              disabled={busy}
            />
          )}
        />

        <IconColorPicker
          icon={watchedIcon}
          color={watchedColor}
          onIconChange={(nextIcon) => setValue('icon', nextIcon, { shouldDirty: true })}
          onColorChange={(nextColor) => setValue('color', nextColor, { shouldDirty: true })}
          disabled={busy}
          previewLabel={watchedName.trim() || 'Account preview'}
        />
      </form>
    </Modal>
  );
}
