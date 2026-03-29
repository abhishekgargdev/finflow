'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Delete, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { CURRENCIES, DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { INCOME_LIMITS } from '@/constants/income';
import { formatMoney, parseMoneyInput } from '@/lib/money';
import type { AccountDTO } from '@/modules/accounts/schema';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import {
  getLastUsedIncomeDefaults,
  useCreateIncomeMutation,
} from '@/modules/income/hooks';

const quickAddSchema = z.object({
  title: z
    .string()
    .trim()
    .min(INCOME_LIMITS.MIN_TITLE_LENGTH, 'Enter income source (min 2 chars)')
    .max(INCOME_LIMITS.MAX_TITLE_LENGTH),
  accountId: z.string().min(1, 'Select account'),
  categoryId: z.string().min(1, 'Select income category'),
  date: z.date(),
});

type QuickAddFormValues = z.infer<typeof quickAddSchema>;

export interface QuickAddIncomeSheetProps {
  open: boolean;
  onClose: () => void;
  accounts: readonly AccountDTO[];
  incomeCategories: readonly CategoryTreeNode[];
  onSwitchToFullForm: () => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACK'] as const;
const QUICK_AMOUNTS_MINOR = [100_000, 500_000, 1_000_000, 5_000_000] as const;

export function QuickAddIncomeSheet({
  open,
  onClose,
  accounts,
  incomeCategories,
  onSwitchToFullForm,
}: QuickAddIncomeSheetProps) {
  const createMutation = useCreateIncomeMutation();
  const [amountInput, setAmountInput] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);

  const flatCategories = useMemo(
    () =>
      incomeCategories.flatMap((parent) => [
        { id: parent.id, label: parent.name },
        ...parent.children.map((child) => ({
          id: child.id,
          label: `${parent.name} / ${child.name}`,
        })),
      ]),
    [incomeCategories],
  );

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<QuickAddFormValues>({
    resolver: zodResolver(quickAddSchema),
    defaultValues: {
      title: '',
      accountId: '',
      categoryId: '',
      date: new Date(),
    },
  });

  useEffect(() => {
    if (!open) return;
    const saved = getLastUsedIncomeDefaults();
    const defaultAccountId =
      (saved && accounts.some((a) => a.id === saved.accountId) ? saved.accountId : null) ??
      accounts.find((a) => a.isDefault)?.id ??
      accounts[0]?.id ??
      '';
    const defaultCategoryId =
      (saved && flatCategories.some((c) => c.id === saved.categoryId)
        ? saved.categoryId
        : null) ??
      flatCategories[0]?.id ??
      '';

    reset({
      title: '',
      accountId: defaultAccountId,
      categoryId: defaultCategoryId,
      date: new Date(),
    });
  }, [open, accounts, flatCategories, reset]);

  const selectedAccountId = useWatch({ control, name: 'accountId' });
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0];
  const currency: CurrencyCode = selectedAccount?.currency ?? DEFAULT_CURRENCY;
  const currencyConfig = CURRENCIES[currency] ?? CURRENCIES[DEFAULT_CURRENCY];
  const minorUnits = parseMoneyInput(amountInput, currency) ?? 0;

  const busy = isSubmitting || createMutation.isPending;

  const handleKeypadPress = (key: (typeof KEYPAD_KEYS)[number]) => {
    setAmountError(null);
    if (key === 'BACK') {
      setAmountInput((prev) => prev.slice(0, -1));
      return;
    }
    if (key === '.') {
      setAmountInput((prev) => {
        if (prev.includes('.')) return prev;
        return prev === '' ? '0.' : `${prev}.`;
      });
      return;
    }
    setAmountInput((prev) => {
      const next = prev === '0' ? key : `${prev}${key}`;
      const [, dec] = next.split('.');
      if (dec && dec.length > currencyConfig.minorUnitDigits) return prev;
      if (next.length > 12) return prev;
      return next;
    });
  };

  const handleQuickAddPreset = (addMinor: number) => {
    setAmountError(null);
    const nextMinor = minorUnits + addMinor;
    const major = nextMinor / currencyConfig.minorUnitFactor;
    setAmountInput(Number.isInteger(major) ? String(major) : major.toFixed(currencyConfig.minorUnitDigits));
  };

  const onSubmit = async (values: QuickAddFormValues) => {
    if (minorUnits <= 0) {
      setAmountError('Enter an amount greater than zero');
      return;
    }

    await createMutation.mutateAsync({
      accountId: values.accountId,
      categoryId: values.categoryId,
      amount: minorUnits,
      currency,
      date: values.date.toISOString(),
      title: values.title,
      notes: '',
      tags: [],
      attachments: [],
      isRecurring: false,
      recurrenceRule: null,
      status: 'received',
    });

    setAmountInput('');
    setAmountError(null);
    onClose();
  };

  return (
    <Drawer
      open={open}
      onClose={() => {
        setAmountInput('');
        setAmountError(null);
        onClose();
      }}
      title="Quick Add Income"
      description="Last-used account and category are prefilled for fast entry."
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onClose();
              onSwitchToFullForm();
            }}
            leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
            disabled={busy}
          >
            Full Form
          </Button>
          <Button type="submit" form="quick-add-income-form" loading={busy}>
            Save Income
          </Button>
        </>
      }
    >
      <form id="quick-add-income-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Live Amount Display */}
        <div className="rounded-2xl bg-surface-subtle/80 border border-line px-4 py-3.5 text-center">
          <p className="text-[11px] font-medium text-fg-muted">Amount ({currency})</p>
          <p className="text-3xl font-bold text-gain tabular-nums tracking-tight mt-0.5">
            {amountInput
              ? `${currencyConfig.symbol}${amountInput}`
              : formatMoney(0, { currency })}
          </p>
          {amountError ? <p className="text-xs text-loss mt-1">{amountError}</p> : null}

          {/* Quick increment buttons */}
          <div className="mt-3 flex items-center justify-center gap-1.5 flex-wrap">
            {QUICK_AMOUNTS_MINOR.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={busy}
                onClick={() => handleQuickAddPreset(preset)}
                className="h-8 px-2.5 rounded-lg bg-surface border border-line text-xs font-medium text-fg-secondary hover:text-fg hover:border-line-strong tabular-nums transition-colors cursor-pointer"
              >
                +{formatMoney(preset, { currency, hideDecimals: true })}
              </button>
            ))}
          </div>
        </div>

        {/* Tactile Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Amount keypad">
          {KEYPAD_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              disabled={busy}
              onClick={() => handleKeypadPress(key)}
              aria-label={key === 'BACK' ? 'Backspace' : `Digit ${key}`}
              className="h-12 min-h-[44px] rounded-xl bg-surface border border-line text-base font-semibold text-fg tabular-nums hover:bg-surface-subtle active:scale-[0.98] transition-all flex items-center justify-center cursor-pointer"
            >
              {key === 'BACK' ? <Delete className="h-4 w-4 text-fg-muted" /> : key}
            </button>
          ))}
        </div>

        <FormField
          control={control}
          name="title"
          label="Source / Title"
          required
          render={({ field, hasError, id }) => (
            <Input
              {...field}
              id={id}
              placeholder="e.g. Monthly Salary, Freelance Invoice"
              hasError={hasError}
              disabled={busy}
            />
          )}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            control={control}
            name="accountId"
            label="Account"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                options={accounts.map((acc) => ({
                  value: acc.id,
                  label: acc.name,
                }))}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="categoryId"
            label="Category"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                options={flatCategories.map((cat) => ({
                  value: cat.id,
                  label: cat.label,
                }))}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        </div>

        <FormField
          control={control}
          name="date"
          label="Date"
          required
          render={({ field, hasError }) => (
            <DatePicker
              value={field.value}
              onChange={(next) => field.onChange(next ?? new Date())}
              hasError={hasError}
              disabled={busy}
            />
          )}
        />
      </form>
    </Drawer>
  );
}
