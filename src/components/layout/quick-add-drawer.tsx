'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { WifiOff } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { PAYMENT_METHODS, PAYMENT_METHOD_META } from '@/constants/expenses';
import { API_ROUTES } from '@/constants/routes';
import { useOfflineQueue } from '@/hooks/use-offline-queue';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { http, HttpClientError } from '@/lib/http';
import { formatMoney } from '@/lib/money';
import {
  loadOfflineQuickRefs,
  saveOfflineQuickRefs,
  type OfflineExpensePayload,
  type OfflineIncomePayload,
  type OfflineQuickRefOption,
} from '@/lib/offline-queue';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import { useCategoryTreeQuery } from '@/modules/categories/hooks';
import { useCurrency } from '@/providers/currency-provider';

const quickTransactionSchema = z.object({
  type: z.enum(['expense', 'income']),
  amountMinor: z
    .number({ error: 'Enter a valid amount' })
    .int()
    .positive('Amount must be greater than zero'),
  title: z.string().trim().min(2, 'Enter a merchant or source').max(120),
  accountId: z.string().min(1, 'Select an account'),
  categoryId: z.string().min(1, 'Select a category'),
  paymentMethod: z.enum(PAYMENT_METHODS),
  occurredAt: z.date(),
  notes: z.string().max(240).optional(),
});

type QuickTransactionValues = z.infer<typeof quickTransactionSchema>;

export interface QuickAddDrawerProps {
  open: boolean;
  defaultType?: 'expense' | 'income';
  onClose: () => void;
}

export function QuickAddDrawer({
  open,
  defaultType = 'expense',
  onClose,
}: QuickAddDrawerProps) {
  const { currency } = useCurrency();
  const { toast } = useToast();
  const isOnline = useOnlineStatus();
  const queryClient = useQueryClient();
  const { enqueue } = useOfflineQueue();

  const accountsQuery = useAccountsQuery({ includeArchived: false });
  const expenseCatsQuery = useCategoryTreeQuery({ type: 'expense' });
  const incomeCatsQuery = useCategoryTreeQuery({ type: 'income' });

  const cachedRefs = useMemo(() => loadOfflineQuickRefs(), []);

  const accounts: OfflineQuickRefOption[] = useMemo(() => {
    const live = accountsQuery.data?.accounts?.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
    }));
    if (live && live.length > 0) return live;
    return cachedRefs?.accounts ?? [];
  }, [accountsQuery.data?.accounts, cachedRefs?.accounts]);

  const expenseCategories: OfflineQuickRefOption[] = useMemo(() => {
    const live = expenseCatsQuery.data?.nodes?.map((c) => ({ id: c.id, name: c.name }));
    if (live && live.length > 0) return live;
    return cachedRefs?.expenseCategories ?? [];
  }, [expenseCatsQuery.data?.nodes, cachedRefs?.expenseCategories]);

  const incomeCategories: OfflineQuickRefOption[] = useMemo(() => {
    const live = incomeCatsQuery.data?.nodes?.map((c) => ({ id: c.id, name: c.name }));
    if (live && live.length > 0) return live;
    return cachedRefs?.incomeCategories ?? [];
  }, [incomeCatsQuery.data?.nodes, cachedRefs?.incomeCategories]);

  // Keep offline option snapshots fresh whenever live queries resolve
  useEffect(() => {
    if (
      accountsQuery.data?.accounts?.length ||
      expenseCatsQuery.data?.nodes?.length ||
      incomeCatsQuery.data?.nodes?.length
    ) {
      saveOfflineQuickRefs({
        accounts,
        expenseCategories,
        incomeCategories,
        updatedAt: new Date().toISOString(),
      });
    }
  }, [
    accounts,
    expenseCategories,
    incomeCategories,
    accountsQuery.data?.accounts?.length,
    expenseCatsQuery.data?.nodes?.length,
    incomeCatsQuery.data?.nodes?.length,
  ]);

  const {
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { isSubmitting },
  } = useForm<QuickTransactionValues>({
    resolver: zodResolver(quickTransactionSchema),
    defaultValues: {
      type: defaultType,
      amountMinor: 0,
      title: '',
      accountId: accounts[0]?.id ?? '',
      categoryId:
        defaultType === 'income'
          ? (incomeCategories[0]?.id ?? '')
          : (expenseCategories[0]?.id ?? ''),
      paymentMethod: 'upi',
      occurredAt: new Date(),
      notes: '',
    },
  });

  const txType = useWatch({ control, name: 'type' });
  const currentAccountId = useWatch({ control, name: 'accountId' });
  const currentCategoryId = useWatch({ control, name: 'categoryId' });

  const activeCategories = txType === 'income' ? incomeCategories : expenseCategories;

  useEffect(() => {
    if (open) {
      setValue('type', defaultType);
    }
  }, [open, defaultType, setValue]);

  useEffect(() => {
    if (!currentAccountId && accounts[0]?.id) {
      setValue('accountId', accounts[0].id);
    }
  }, [accounts, currentAccountId, setValue]);

  useEffect(() => {
    const valid = activeCategories.some((c) => c.id === currentCategoryId);
    if (!valid && activeCategories[0]?.id) {
      setValue('categoryId', activeCategories[0].id);
    }
  }, [activeCategories, currentCategoryId, setValue]);

  const accountOptions = useMemo(
    () => accounts.map((a) => ({ value: a.id, label: a.name })),
    [accounts],
  );
  const categoryOptions = useMemo(
    () => activeCategories.map((c) => ({ value: c.id, label: c.name })),
    [activeCategories],
  );
  const paymentMethodOptions = useMemo(
    () => PAYMENT_METHODS.map((method) => ({ value: method, label: PAYMENT_METHOD_META[method].label })),
    [],
  );

  const onSubmit = async (values: QuickTransactionValues) => {
    const isoDate = values.occurredAt.toISOString();
    const isIncome = values.type === 'income';
    const payload: OfflineExpensePayload | OfflineIncomePayload = isIncome
      ? {
          accountId: values.accountId,
          categoryId: values.categoryId,
          amount: values.amountMinor,
          currency,
          date: isoDate,
          title: values.title,
          notes: values.notes?.trim() ?? '',
          tags: [],
          status: 'received',
        }
      : {
          accountId: values.accountId,
          categoryId: values.categoryId,
          amount: values.amountMinor,
          currency,
          date: isoDate,
          merchant: values.title,
          notes: values.notes?.trim() ?? '',
          paymentMethod: values.paymentMethod,
          tags: [],
        };

    const queueOffline = async () => {
      await enqueue({
        kind: values.type,
        payload,
        displayTitle: values.title,
        amountMinor: values.amountMinor,
        currency,
      });
      toast({
        variant: 'warning',
        title: `${isIncome ? 'Income' : 'Expense'} saved offline`,
        description: `${values.title} · ${formatMoney(values.amountMinor, { currency })} will sync automatically when online.`,
      });
    };

    if (!isOnline) {
      await queueOffline();
    } else {
      try {
        await http.post(isIncome ? API_ROUTES.INCOME : API_ROUTES.EXPENSES, payload);
        queryClient.invalidateQueries({ queryKey: isIncome ? ['income'] : ['expenses'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        queryClient.invalidateQueries({ queryKey: ['accounts'] });
        queryClient.invalidateQueries({ queryKey: ['budgets'] });
        toast({
          variant: 'success',
          title: `${isIncome ? 'Income' : 'Expense'} recorded`,
          description: `${values.title} · ${formatMoney(values.amountMinor, { currency })}`,
        });
      } catch (error) {
        if (error instanceof HttpClientError && error.status === 0) {
          await queueOffline();
        } else {
          toast({
            variant: 'error',
            title: 'Could not save transaction',
            description:
              error instanceof Error ? error.message : 'Please check your inputs and try again.',
          });
          return;
        }
      }
    }

    reset({
      type: defaultType,
      amountMinor: 0,
      title: '',
      accountId: accounts[0]?.id ?? '',
      categoryId:
        defaultType === 'income'
          ? (incomeCategories[0]?.id ?? '')
          : (expenseCategories[0]?.id ?? ''),
      paymentMethod: 'upi',
      occurredAt: new Date(),
      notes: '',
    });
    onClose();
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Quick Transaction"
      description={
        isOnline
          ? 'Amounts are captured as integer minor units using your active currency.'
          : 'You are offline — this entry will be queued in IndexedDB and synced automatically.'
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="quick-add-form"
            loading={isSubmitting}
            disabled={accountOptions.length === 0 || categoryOptions.length === 0}
          >
            {isOnline ? 'Save Entry' : 'Queue Offline'}
          </Button>
        </>
      }
    >
      <form id="quick-add-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {!isOnline ? (
          <div className="rounded-xl border border-warning/30 bg-warning-soft px-3 py-2.5 flex items-center gap-2 text-xs text-warning">
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Offline mode active. Queued entries sync automatically via Background Sync.</span>
          </div>
        ) : null}

        <Tabs
          items={[
            { id: 'expense', label: 'Expense' },
            { id: 'income', label: 'Income' },
          ]}
          activeId={txType}
          onChange={(id) => {
            const next = id === 'income' ? 'income' : 'expense';
            setValue('type', next);
          }}
          className="w-full"
        />

        <FormField
          control={control}
          name="amountMinor"
          label="Amount"
          required
          render={({ field, hasError, id }) => (
            <MoneyInput
              id={id}
              value={field.value || null}
              onChange={(minor) => field.onChange(minor ?? 0)}
              currency={currency}
              hasError={hasError}
              disabled={isSubmitting}
            />
          )}
        />

        <FormField
          control={control}
          name="title"
          label={txType === 'income' ? 'Source / Title' : 'Merchant / Description'}
          required
          render={({ field, hasError, id }) => (
            <Input
              {...field}
              id={id}
              placeholder={txType === 'income' ? 'Monthly salary or retainer' : 'Swiggy, grocery store...'}
              hasError={hasError}
              disabled={isSubmitting}
            />
          )}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            control={control}
            name="accountId"
            label="Account"
            required
            render={({ field, hasError }) => (
              <Combobox
                options={accountOptions}
                value={field.value}
                onChange={field.onChange}
                placeholder="Select account"
                hasError={hasError}
                disabled={isSubmitting || accountOptions.length === 0}
              />
            )}
          />

          <FormField
            control={control}
            name="categoryId"
            label="Category"
            required
            render={({ field, hasError }) => (
              <Combobox
                options={categoryOptions}
                value={field.value}
                onChange={field.onChange}
                placeholder="Select category"
                hasError={hasError}
                disabled={isSubmitting || categoryOptions.length === 0}
              />
            )}
          />
        </div>

        {txType === 'expense' ? (
          <FormField
            control={control}
            name="paymentMethod"
            label="Payment Method"
            render={({ field, hasError }) => (
              <Select
                options={paymentMethodOptions}
                value={field.value}
                onChange={(val) => field.onChange(val)}
                hasError={hasError}
                disabled={isSubmitting}
              />
            )}
          />
        ) : null}

        <FormField
          control={control}
          name="occurredAt"
          label="Date"
          required
          render={({ field, hasError }) => (
            <DatePicker
              value={field.value}
              onChange={(date) => field.onChange(date ?? new Date())}
              hasError={hasError}
              disabled={isSubmitting}
            />
          )}
        />

        <FormField
          control={control}
          name="notes"
          label="Notes"
          render={({ field, hasError, id }) => (
            <Textarea
              {...field}
              id={id}
              placeholder="Optional reference or split details"
              hasError={hasError}
              disabled={isSubmitting}
            />
          )}
        />
      </form>
    </Drawer>
  );
}
