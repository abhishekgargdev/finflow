'use client';

import { AlertTriangle, CheckCircle2, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/money';
import { stagger, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import { AiBudgetPlannerModal } from '@/modules/expenses/components/ai-budget-planner-modal';
import { BudgetFormModal } from '@/modules/expenses/components/budget-form-modal';
import { BudgetsGridSkeleton } from '@/modules/expenses/components/expenses-skeleton';
import { useBudgetsOverviewQuery, useDeleteBudgetMutation } from '@/modules/expenses/hooks';
import type { BudgetWithProgressDTO } from '@/modules/expenses/schema';
import { useCurrency } from '@/providers/currency-provider';

export interface BudgetsSectionProps {
  expenseCategories: readonly CategoryTreeNode[];
  month?: string;
}

export function BudgetsSection({ expenseCategories, month }: BudgetsSectionProps) {
  const { currency: userCurrency } = useCurrency();
  const budgetsQuery = useBudgetsOverviewQuery(month);
  const deleteMutation = useDeleteBudgetMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [aiPlannerOpen, setAiPlannerOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetWithProgressDTO | null>(null);
  const [deletingBudget, setDeletingBudget] = useState<BudgetWithProgressDTO | null>(null);

  const budgets = useMemo(() => budgetsQuery.data?.budgets ?? [], [budgetsQuery.data?.budgets]);
  const existingCategoryIds = useMemo(
    () => new Set<string | null>(budgets.map((b) => b.categoryId)),
    [budgets],
  );

  if (budgetsQuery.isLoading) {
    return <BudgetsGridSkeleton />;
  }

  if (budgetsQuery.isError || !budgetsQuery.data) {
    return (
      <ErrorState
        title="Could not load monthly budgets"
        message={budgetsQuery.error?.message ?? 'Unable to load your budget targets.'}
        onRetry={() => budgetsQuery.refetch()}
      />
    );
  }

  const currency = budgetsQuery.data.currency ?? userCurrency;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-fg">Monthly Spending Budgets</h2>
          <p className="mt-0.5 text-xs text-fg-muted tabular-nums">
            {budgetsQuery.data.monthKey} · Spent{' '}
            {formatMoney(budgetsQuery.data.totalSpentMinor, { currency })}
            {budgetsQuery.data.totalBudgetedMinor > 0
              ? ` of ${formatMoney(budgetsQuery.data.totalBudgetedMinor, { currency })} budgeted`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setAiPlannerOpen(true)}
            leftIcon={<Sparkles className="h-4 w-4 text-accent" />}
          >
            AI Create Budgets
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingBudget(null);
              setModalOpen(true);
            }}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Budget
          </Button>
        </div>
      </div>

      {budgets.length === 0 ? (
        <EmptyState
          illustration="goalTarget"
          illustrationTone="warning"
          title="No monthly budgets set"
          description="Set an overall monthly cap or category-level budgets to track progress bars and receive automatic 80% and 100% alerts."
          actionLabel="Create First Budget"
          onAction={() => {
            setEditingBudget(null);
            setModalOpen(true);
          }}
        />
      ) : (
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {budgets.map((budget) => {
            const barWidth = Math.min(100, Math.max(0, budget.percentUsed));
            const barClass =
              budget.status === 'exceeded'
                ? 'bg-loss'
                : budget.status === 'warning'
                  ? 'bg-warning'
                  : 'bg-gain';

            const statusLabel =
              budget.status === 'exceeded'
                ? 'Exceeded 100%'
                : budget.status === 'warning'
                  ? `Above ${budget.alertThreshold}% threshold`
                  : 'On track';

            return (
              <motion.div
                key={budget.id}
                variants={staggerItem}
                className="glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-fg">{budget.label}</h3>
                    <p
                      className={cn(
                        'mt-1 inline-flex items-center gap-1 text-xs font-medium',
                        budget.status === 'exceeded'
                          ? 'text-loss'
                          : budget.status === 'warning'
                            ? 'text-warning'
                            : 'text-gain',
                      )}
                    >
                      {budget.status === 'none' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      {statusLabel}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBudget(budget);
                        setModalOpen(true);
                      }}
                      aria-label={`Edit ${budget.label}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-surface-subtle hover:text-fg"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingBudget(budget)}
                      aria-label={`Delete ${budget.label}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-loss-soft hover:text-loss"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                    <span className="font-semibold text-fg">
                      {formatMoney(budget.spentMinor, { currency })}
                    </span>
                    <span className="text-fg-muted">
                      of {formatMoney(budget.amount, { currency })} ({budget.percentUsed.toFixed(0)}
                      %)
                    </span>
                  </div>

                  <div
                    className="relative h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle"
                    role="progressbar"
                    aria-valuenow={Math.min(100, Math.round(budget.percentUsed))}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${budget.label} spending progress`}
                  >
                    <div
                      className={cn('h-full rounded-full transition-all duration-300', barClass)}
                      style={{ width: `${barWidth}%` }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-0.5 bg-fg/40"
                      style={{ left: `${budget.alertThreshold}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-fg-muted tabular-nums">
                    <span>
                      {budget.overBudgetMinor > 0
                        ? `Over by ${formatMoney(budget.overBudgetMinor, { currency })}`
                        : `${formatMoney(budget.remainingMinor, { currency })} left`}
                    </span>
                    <span>Alert at {budget.alertThreshold}%</span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      <BudgetFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingBudget(null);
        }}
        editingBudget={editingBudget}
        expenseCategories={expenseCategories}
        existingCategoryIds={existingCategoryIds}
        currency={currency}
      />

      <AiBudgetPlannerModal
        open={aiPlannerOpen}
        onClose={() => setAiPlannerOpen(false)}
        currency={currency}
        month={month}
      />

      <ConfirmDialog
        open={Boolean(deletingBudget)}
        onClose={() => setDeletingBudget(null)}
        title={deletingBudget ? `Delete ${deletingBudget.label}?` : 'Delete budget?'}
        description="Your expense history stays untouched; only this monthly limit and its alert trigger will be removed."
        confirmLabel="Delete Budget"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          if (!deletingBudget) return;
          await deleteMutation.mutateAsync({
            id: deletingBudget.id,
            label: deletingBudget.label,
          });
          setDeletingBudget(null);
        }}
      />
    </div>
  );
}
