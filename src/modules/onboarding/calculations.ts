import {
  BUDGET_STYLE_OPTIONS,
  ONBOARDING_TOTAL_STEPS,
  type OnboardingBudgetStyle,
} from '@/constants/onboarding';

export interface BudgetSplitResult {
  monthlyIncomeMinor: number;
  style: OnboardingBudgetStyle;
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
  needsMinor: number;
  wantsMinor: number;
  savingsMinor: number;
  overallSpendingCapMinor: number;
}

/**
 * Splits monthly income (integer minor units) into Needs, Wants, and Savings buckets
 * without floating-point loss. Any rounding remainder paise are assigned to Savings
 * so needs + wants + savings always equals monthlyIncomeMinor exactly.
 */
export function calculateBudgetSplit(
  monthlyIncomeMinor: number,
  style: OnboardingBudgetStyle,
  custom?: { needsPct?: number; wantsPct?: number; savingsPct?: number },
): BudgetSplitResult {
  const safeIncome = Math.max(0, Math.trunc(monthlyIncomeMinor));
  const preset =
    BUDGET_STYLE_OPTIONS.find((item) => item.id === style) ?? BUDGET_STYLE_OPTIONS[0];

  let needsPct = preset.needsPct;
  let wantsPct = preset.wantsPct;
  let savingsPct = preset.savingsPct;

  if (style === 'custom' && custom) {
    const rawNeeds = Math.max(0, Math.min(100, Math.trunc(custom.needsPct ?? preset.needsPct)));
    const rawWants = Math.max(0, Math.min(100, Math.trunc(custom.wantsPct ?? preset.wantsPct)));
    const rawSavings = Math.max(
      0,
      Math.min(100, Math.trunc(custom.savingsPct ?? 100 - rawNeeds - rawWants)),
    );
    const total = rawNeeds + rawWants + rawSavings;
    if (total === 100) {
      needsPct = rawNeeds;
      wantsPct = rawWants;
      savingsPct = rawSavings;
    } else if (total > 0) {
      needsPct = Math.round((rawNeeds / total) * 100);
      wantsPct = Math.round((rawWants / total) * 100);
      savingsPct = Math.max(0, 100 - needsPct - wantsPct);
    }
  }

  const needsMinor = Math.floor((safeIncome * needsPct) / 100);
  const wantsMinor = Math.floor((safeIncome * wantsPct) / 100);
  const savingsMinor = Math.max(0, safeIncome - needsMinor - wantsMinor);

  return {
    monthlyIncomeMinor: safeIncome,
    style,
    needsPct,
    wantsPct,
    savingsPct,
    needsMinor,
    wantsMinor,
    savingsMinor,
    overallSpendingCapMinor: needsMinor + wantsMinor,
  };
}

/**
 * Merges completed onboarding step numbers into a sorted unique list within 1..8.
 */
export function mergeCompletedSteps(existing: readonly number[], added?: number): number[] {
  const set = new Set<number>();
  for (const num of existing) {
    if (Number.isInteger(num) && num >= 1 && num <= ONBOARDING_TOTAL_STEPS) {
      set.add(num);
    }
  }
  if (
    typeof added === 'number' &&
    Number.isInteger(added) &&
    added >= 1 &&
    added <= ONBOARDING_TOTAL_STEPS
  ) {
    set.add(added);
  }
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Computes wizard completion percentage (0..100).
 */
export function computeOnboardingProgress(
  step: number,
  completedSteps: readonly number[],
  completedAt: string | Date | null,
): number {
  if (completedAt) return 100;
  const clampedStep = Math.max(1, Math.min(ONBOARDING_TOTAL_STEPS, Math.trunc(step)));
  const byCompleted = Math.round((completedSteps.length / ONBOARDING_TOTAL_STEPS) * 100);
  const byStep = Math.round(((clampedStep - 1) / ONBOARDING_TOTAL_STEPS) * 100);
  return Math.min(99, Math.max(byCompleted, byStep));
}

/**
 * Computes Getting-Started checklist completion stats.
 */
export function computeChecklistProgress(items: readonly { completed: boolean }[]): {
  completedCount: number;
  totalCount: number;
  percent: number;
  isComplete: boolean;
} {
  const totalCount = items.length;
  const completedCount = items.filter((item) => item.completed).length;
  const percent = totalCount === 0 ? 100 : Math.round((completedCount / totalCount) * 100);
  return {
    completedCount,
    totalCount,
    percent,
    isComplete: totalCount > 0 && completedCount === totalCount,
  };
}
