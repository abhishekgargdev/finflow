'use client';

import { FieldWrapper } from '@/components/common/form-field';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import type { CurrencyCode } from '@/constants/currencies';
import { BUDGET_STYLE_OPTIONS, type OnboardingBudgetStyle } from '@/constants/onboarding';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { calculateBudgetSplit } from '@/modules/onboarding/calculations';

interface StepBudgetProps {
  currency: CurrencyCode;
  monthlyIncomeMinor: number;
  budgetStyle: OnboardingBudgetStyle;
  customNeedsPct: number;
  customWantsPct: number;
  customSavingsPct: number;
  recordInitialIncome: boolean;
  onChangeIncome: (minor: number) => void;
  onChangeStyle: (style: OnboardingBudgetStyle) => void;
  onChangeCustomSplit: (split: { needsPct: number; wantsPct: number; savingsPct: number }) => void;
  onChangeRecordIncome: (val: boolean) => void;
  disabled?: boolean;
}

export function StepBudget({
  currency,
  monthlyIncomeMinor,
  budgetStyle,
  customNeedsPct,
  customWantsPct,
  customSavingsPct,
  recordInitialIncome,
  onChangeIncome,
  onChangeStyle,
  onChangeCustomSplit,
  onChangeRecordIncome,
  disabled = false,
}: StepBudgetProps) {
  const split = calculateBudgetSplit(monthlyIncomeMinor, budgetStyle, {
    needsPct: customNeedsPct,
    wantsPct: customWantsPct,
    savingsPct: customSavingsPct,
  });

  const handleNeedsChange = (nextNeeds: number) => {
    const clampedNeeds = Math.max(0, Math.min(100, Math.trunc(nextNeeds || 0)));
    const clampedWants = Math.min(customWantsPct, 100 - clampedNeeds);
    onChangeCustomSplit({
      needsPct: clampedNeeds,
      wantsPct: clampedWants,
      savingsPct: Math.max(0, 100 - clampedNeeds - clampedWants),
    });
  };

  const handleWantsChange = (nextWants: number) => {
    const clampedWants = Math.max(0, Math.min(100 - customNeedsPct, Math.trunc(nextWants || 0)));
    onChangeCustomSplit({
      needsPct: customNeedsPct,
      wantsPct: clampedWants,
      savingsPct: Math.max(0, 100 - customNeedsPct - clampedWants),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <p className="text-xs font-medium text-accent">Step 4 of 8 · Budget style</p>
          <h2 className="text-2xl font-semibold tracking-tight text-fg">
            Set your monthly income &amp; budget style
          </h2>
          <p className="max-w-2xl text-sm text-fg-muted">
            We&apos;ll calculate your monthly spending cap and savings target using exact minor-unit
            math. Existing budgets are never overwritten.
          </p>
        </div>
        <IllustrationFrame
          size="sm"
          tone="warning"
          floating={false}
          className="self-start sm:self-center"
        >
          <Illustration name="expense" size="sm" decorative animated={false} />
        </IllustrationFrame>
      </div>

      <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-2">
        <FieldWrapper
          label="Estimated Monthly Take-Home Income"
          htmlFor="onboarding-monthly-income"
          hint="Used to calculate your monthly budget cap."
        >
          <MoneyInput
            id="onboarding-monthly-income"
            value={monthlyIncomeMinor}
            currency={currency}
            disabled={disabled}
            onChange={(minor) => onChangeIncome(minor ?? 0)}
          />
        </FieldWrapper>

        <div className="pb-2">
          <Checkbox
            id="onboarding-record-income"
            checked={recordInitialIncome}
            disabled={disabled || monthlyIncomeMinor <= 0}
            onChange={(e) => onChangeRecordIncome(e.target.checked)}
            label="Also log this as this month's first income entry (if none exists)"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {BUDGET_STYLE_OPTIONS.map((opt) => {
          const active = budgetStyle === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChangeStyle(opt.id)}
              className={cn(
                'cursor-pointer space-y-1.5 rounded-xl border p-4 text-left transition-colors',
                active
                  ? 'border-accent bg-accent-soft/70'
                  : 'border-line bg-surface hover:border-line-strong',
              )}
            >
              <p className="text-sm font-semibold text-fg">{opt.label}</p>
              <p className="text-xs leading-relaxed text-fg-muted">{opt.tagline}</p>
            </button>
          );
        })}
      </div>

      {budgetStyle === 'custom' ? (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-surface-subtle/40 p-4 sm:grid-cols-3">
          <FieldWrapper label="Needs %" htmlFor="custom-needs-pct">
            <Input
              id="custom-needs-pct"
              type="number"
              min={0}
              max={100}
              value={customNeedsPct}
              disabled={disabled}
              onChange={(e) => handleNeedsChange(Number(e.target.value))}
            />
          </FieldWrapper>
          <FieldWrapper label="Wants %" htmlFor="custom-wants-pct">
            <Input
              id="custom-wants-pct"
              type="number"
              min={0}
              max={100 - customNeedsPct}
              value={customWantsPct}
              disabled={disabled}
              onChange={(e) => handleWantsChange(Number(e.target.value))}
            />
          </FieldWrapper>
          <FieldWrapper label="Savings %" htmlFor="custom-savings-pct">
            <Input id="custom-savings-pct" type="number" value={split.savingsPct} disabled />
          </FieldWrapper>
        </div>
      ) : null}

      {/* Live Split Breakdown */}
      <div className="space-y-3 rounded-xl border border-line bg-surface-subtle/30 p-4">
        <div className="flex items-center justify-between text-xs text-fg-muted">
          <span>Monthly spending cap ({split.needsPct + split.wantsPct}%)</span>
          <span className="font-semibold text-fg tabular-nums">
            {formatMoney(split.overallSpendingCapMinor, { currency })}
          </span>
        </div>

        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle">
          <div
            className="h-full bg-accent transition-all"
            style={{ width: `${split.needsPct}%` }}
          />
          <div
            className="h-full bg-warning transition-all"
            style={{ width: `${split.wantsPct}%` }}
          />
          <div
            className="h-full bg-gain transition-all"
            style={{ width: `${split.savingsPct}%` }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
          <div>
            <p className="text-xs text-fg-muted">Needs ({split.needsPct}%)</p>
            <p className="text-sm font-semibold text-fg tabular-nums">
              {formatMoney(split.needsMinor, { currency })}
            </p>
          </div>
          <div>
            <p className="text-xs text-fg-muted">Wants ({split.wantsPct}%)</p>
            <p className="text-sm font-semibold text-fg tabular-nums">
              {formatMoney(split.wantsMinor, { currency })}
            </p>
          </div>
          <div>
            <p className="text-xs text-fg-muted">Savings ({split.savingsPct}%)</p>
            <p className="text-sm font-semibold text-gain tabular-nums">
              {formatMoney(split.savingsMinor, { currency })}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
