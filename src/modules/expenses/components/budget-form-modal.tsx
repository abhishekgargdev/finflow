'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import type { CurrencyCode } from '@/constants/currencies';
import { EXPENSE_LIMITS } from '@/constants/expenses';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import {
  useCreateBudgetMutation,
  useUpdateBudgetMutation,
} from '@/modules/expenses/hooks';
import type { BudgetWithProgressDTO } from '@/modules/expenses/schema';

const budgetFormSchema = z.object({
  categoryId: z.string(),
  amount: z.number().int().positive('Budget limit must be greater than zero'),
  alertThreshold: z
    .number()
    .int()
    .min(EXPENSE_LIMITS.MIN_BUDGET_ALERT_THRESHOLD, 'Minimum alert threshold is 50%')
    .max(EXPENSE_LIMITS.MAX_BUDGET_ALERT_THRESHOLD, 'Maximum alert threshold is 100%'),
});

type BudgetFormValues = z.infer<typeof budgetFormSchema>;

export interface BudgetFormModalProps {
  open: boolean;
  onClose: () => void;
  editingBudget: BudgetWithProgressDTO | null;
  expenseCategories: readonly CategoryTreeNode[];
  existingCategoryIds: ReadonlySet<string | null>;
  currency: CurrencyCode;
}

export function BudgetFormModal({
  open,
  onClose,
  editingBudget,
  expenseCategories,
  existingCategoryIds,
  currency,
}: BudgetFormModalProps) {
  const createMutation = useCreateBudgetMutation();
  const updateMutation = useUpdateBudgetMutation();

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetFormSchema),
    defaultValues: {
      categoryId: '__overall__',
      amount: 0,
      alertThreshold: EXPENSE_LIMITS.DEFAULT_BUDGET_ALERT_THRESHOLD,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingBudget) {
      reset({
        categoryId: editingBudget.categoryId ?? '__overall__',
        amount: editingBudget.amount,
        alertThreshold: editingBudget.alertThreshold,
      });
      return;
    }

    const firstAvailableCategory = expenseCategories.find((c) => !existingCategoryIds.has(c.id));
    reset({
      categoryId: !existingCategoryIds.has(null)
        ? '__overall__'
        : (firstAvailableCategory?.id ?? '__overall__'),
      amount: 0,
      alertThreshold: EXPENSE_LIMITS.DEFAULT_BUDGET_ALERT_THRESHOLD,
    });
  }, [open, editingBudget, expenseCategories, existingCategoryIds, reset]);

  const busy = isSubmitting || createMutation.isPending || updateMutation.isPending;

  const scopeOptions = [
    ...(!existingCategoryIds.has(null) || editingBudget?.categoryId === null
      ? [{ value: '__overall__', label: 'Overall Monthly Budget (All Categories)' }]
      : []),
    ...expenseCategories
      .filter((c) => !existingCategoryIds.has(c.id) || editingBudget?.categoryId === c.id)
      .map((c) => ({ value: c.id, label: c.name })),
  ];

  const onSubmit = async (values: BudgetFormValues) => {
    if (editingBudget) {
      await updateMutation.mutateAsync({
        id: editingBudget.id,
        input: {
          amount: values.amount,
          alertThreshold: values.alertThreshold,
        },
      });
    } else {
      await createMutation.mutateAsync({
        categoryId: values.categoryId === '__overall__' ? null : values.categoryId,
        period: 'monthly',
        amount: values.amount,
        alertThreshold: values.alertThreshold,
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingBudget ? `Edit ${editingBudget.label}` : 'Create Monthly Budget'}
      description="Receive in-app and email alerts when spending crosses your threshold and at 100%."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="budget-form" loading={busy}>
            {editingBudget ? 'Save Budget' : 'Create Budget'}
          </Button>
        </>
      }
    >
      <form id="budget-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={control}
          name="categoryId"
          label="Budget Scope"
          required
          render={({ field, hasError, id }) => (
            <Select
              id={id}
              value={field.value}
              onChange={(event) => field.onChange(event.target.value)}
              options={scopeOptions}
              hasError={hasError}
              disabled={busy || Boolean(editingBudget)}
            />
          )}
        />

        <FormField
          control={control}
          name="amount"
          label="Monthly Spending Limit"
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
          name="alertThreshold"
          label="Alert Threshold (%)"
          hint="In-app & email warning fires at this % (default 80%) and again at 100%."
          required
          render={({ field, hasError, id }) => (
            <Input
              id={id}
              type="number"
              min={EXPENSE_LIMITS.MIN_BUDGET_ALERT_THRESHOLD}
              max={EXPENSE_LIMITS.MAX_BUDGET_ALERT_THRESHOLD}
              value={String(field.value)}
              onChange={(event) => field.onChange(Number(event.target.value) || 80)}
              hasError={hasError}
              disabled={busy}
            />
          )}
        />
      </form>
    </Modal>
  );
}
