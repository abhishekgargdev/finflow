'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { useToast } from '@/components/ui/toast';
import type { CurrencyCode } from '@/constants/currencies';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { formatMoney } from '@/lib/money';
import type {
  AiBudgetPlanResponseDTO,
  AiBudgetSuggestionDTO,
} from '@/modules/expenses/ai-budget-planner';
import { budgetQueryKeys } from '@/modules/expenses/hooks';

interface AiBudgetPlannerModalProps {
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  month?: string;
}

const QUICK_PROMPTS = [
  'Balanced 50/30/20 budget based on my spending',
  'Aggressive savings — trim discretionary spend',
  'Match my 3-month average spending with buffer',
] as const;

export function AiBudgetPlannerModal({
  open,
  onClose,
  currency,
  month,
}: AiBudgetPlannerModalProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [monthlyIncomeMinor, setMonthlyIncomeMinor] = useState(0);
  const [savingsGoalPercent, setSavingsGoalPercent] = useState(20);
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [plan, setPlan] = useState<AiBudgetPlanResponseDTO | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [amountOverrides, setAmountOverrides] = useState<Record<string, number>>({});

  const getRowKey = (s: AiBudgetSuggestionDTO) => s.categoryId ?? '__overall__';

  const selectedSuggestions = useMemo(() => {
    if (!plan) return [];
    return plan.suggestions.filter((s) => selectedKeys.has(getRowKey(s)));
  }, [plan, selectedKeys]);

  const handleGenerate = async (promptOverride?: string) => {
    setGenerating(true);
    try {
      const res = await http.post<AiBudgetPlanResponseDTO>(API_ROUTES.BUDGETS_AI_PLAN, {
        monthlyIncomeMinor: monthlyIncomeMinor > 0 ? monthlyIncomeMinor : null,
        savingsGoalPercent,
        prompt: (promptOverride ?? prompt).trim() || undefined,
        month,
      });
      const data = res.data;
      setPlan(data);
      setSelectedKeys(new Set(data.suggestions.map(getRowKey)));
      setAmountOverrides(
        Object.fromEntries(data.suggestions.map((s) => [getRowKey(s), s.amountMinor])),
      );
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not generate budget plan',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleToggle = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleApply = async () => {
    if (selectedSuggestions.length === 0) return;
    setApplying(true);
    let createdCount = 0;
    let updatedCount = 0;
    let failedCount = 0;

    try {
      for (const item of selectedSuggestions) {
        const key = getRowKey(item);
        const amount = amountOverrides[key] ?? item.amountMinor;
        if (amount <= 0) {
          failedCount += 1;
          continue;
        }
        try {
          if (item.existingBudgetId) {
            await http.patch(`${API_ROUTES.BUDGETS}/${item.existingBudgetId}`, {
              amount,
              alertThreshold: item.alertThreshold,
            });
            updatedCount += 1;
          } else {
            await http.post(API_ROUTES.BUDGETS, {
              categoryId: item.categoryId,
              period: 'monthly',
              amount,
              alertThreshold: item.alertThreshold,
            });
            createdCount += 1;
          }
        } catch {
          failedCount += 1;
        }
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: budgetQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['categories'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);

      toast({
        variant: failedCount > 0 ? 'warning' : 'success',
        title: 'Budgets applied',
        description: `${createdCount} created, ${updatedCount} updated${failedCount > 0 ? `, ${failedCount} failed` : ''}.`,
      });
      setPlan(null);
      onClose();
    } finally {
      setApplying(false);
    }
  };

  const handleClose = () => {
    if (generating || applying) return;
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="AI Budget Planner"
      description="Automatically generate realistic monthly budgets from your income, savings goal, and 3-month spending history."
      size="lg"
      footer={
        plan ? (
          <>
            <Button variant="ghost" onClick={() => setPlan(null)} disabled={applying}>
              Back
            </Button>
            <Button
              variant="primary"
              loading={applying}
              disabled={selectedSuggestions.length === 0}
              onClick={() => void handleApply()}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              Apply {selectedSuggestions.length} selected{' '}
              {selectedSuggestions.length === 1 ? 'budget' : 'budgets'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={handleClose} disabled={generating}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={generating}
              onClick={() => void handleGenerate()}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              Generate Budgets
            </Button>
          </>
        )
      }
    >
      {!plan ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="ai-budget-income" className="text-xs font-medium text-fg-secondary">
                Monthly income (optional)
              </label>
              <MoneyInput
                id="ai-budget-income"
                currency={currency}
                value={monthlyIncomeMinor > 0 ? monthlyIncomeMinor : null}
                onChange={(nextMinor) => setMonthlyIncomeMinor(nextMinor ?? 0)}
                placeholder="Auto-detect from income history"
              />
              <p className="text-[11px] text-fg-muted">
                Leave as 0 to use your 3-month average received income.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ai-budget-savings" className="text-xs font-medium text-fg-secondary">
                Target savings rate (%)
              </label>
              <Input
                id="ai-budget-savings"
                type="number"
                min={0}
                max={80}
                value={savingsGoalPercent}
                onChange={(e) =>
                  setSavingsGoalPercent(Math.min(80, Math.max(0, Number(e.target.value) || 0)))
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ai-budget-prompt" className="text-xs font-medium text-fg-secondary">
              Goal or preference (optional)
            </label>
            <Input
              id="ai-budget-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Cut dining out by 20% and prioritize rent & groceries"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setPrompt(chip);
                  void handleGenerate(chip);
                }}
                className="cursor-pointer rounded-full border border-line bg-surface-subtle/60 px-3 py-1.5 text-xs text-fg-secondary transition-colors hover:border-accent/50 hover:text-fg"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-accent/35 bg-accent-soft/10 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-fg">{plan.summary}</span>
              <span className="rounded-full border border-accent/30 bg-surface px-2 py-0.5 text-[10px] font-medium text-accent">
                {plan.source === 'ai' ? `AI${plan.model ? ` · ${plan.model}` : ''}` : 'Smart Rules'}
              </span>
            </div>
            {plan.monthlyIncomeMinor > 0 ? (
              <p className="mt-1.5 text-fg-muted tabular-nums">
                Income: {formatMoney(plan.monthlyIncomeMinor, { currency })} · Estimated savings:{' '}
                {formatMoney(plan.estimatedSavingsMinor, { currency })}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedKeys(new Set(plan.suggestions.map(getRowKey)))}
                className="cursor-pointer font-medium text-accent hover:underline"
              >
                Select all ({plan.suggestions.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedKeys(new Set())}
                className="cursor-pointer text-fg-muted hover:text-fg hover:underline"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-surface">
            {plan.suggestions.map((item) => {
              const key = getRowKey(item);
              const checked = selectedKeys.has(key);
              const amount = amountOverrides[key] ?? item.amountMinor;
              return (
                <div
                  key={key}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggle(key)}
                      className="mt-1 shrink-0 rounded border-line accent-accent"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-fg">{item.label}</span>
                        <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-fg-muted uppercase">
                          {item.action}
                        </span>
                      </div>
                      <p className="text-[11px] text-fg-muted">{item.reason}</p>
                      {item.avgSpendMinor > 0 ? (
                        <p className="text-[11px] text-fg-muted tabular-nums">
                          3-mo avg: {formatMoney(item.avgSpendMinor, { currency })}
                          {item.existingAmountMinor !== null
                            ? ` · Current: ${formatMoney(item.existingAmountMinor, { currency })}`
                            : ''}
                        </p>
                      ) : null}
                    </div>
                  </label>

                  <div className="w-full pl-6 sm:w-40 sm:shrink-0 sm:pl-0">
                    <label htmlFor={`ai-budget-amt-${key}`} className="sr-only">
                      Monthly limit for {item.label}
                    </label>
                    <MoneyInput
                      id={`ai-budget-amt-${key}`}
                      currency={currency}
                      value={amount}
                      onChange={(nextMinor) =>
                        setAmountOverrides((prev) => ({ ...prev, [key]: nextMinor ?? 0 }))
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Modal>
  );
}
