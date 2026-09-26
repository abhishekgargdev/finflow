import { describe, expect, it } from 'bun:test';
import {
  calculateBudgetSplit,
  computeChecklistProgress,
  computeOnboardingProgress,
  mergeCompletedSteps,
} from '@/modules/onboarding/calculations';
import { updateOnboardingSchema } from '@/modules/onboarding/schema';

describe('Onboarding budget split calculations', () => {
  it('computes exact 50/30/20 minor units with zero paise lost', () => {
    const split = calculateBudgetSplit(10000001, '50_30_20');
    expect(split.needsPct).toBe(50);
    expect(split.wantsPct).toBe(30);
    expect(split.savingsPct).toBe(20);
    expect(split.needsMinor + split.wantsMinor + split.savingsMinor).toBe(10000001);
    expect(split.overallSpendingCapMinor).toBe(split.needsMinor + split.wantsMinor);
  });

  it('computes zero-based 55/15/30 allocation accurately', () => {
    const split = calculateBudgetSplit(10000000, 'zero_based');
    expect(split.needsMinor).toBe(5500000);
    expect(split.wantsMinor).toBe(1500000);
    expect(split.savingsMinor).toBe(3000000);
    expect(split.overallSpendingCapMinor).toBe(7000000);
  });

  it('normalizes custom percentages safely and preserves exact minor-unit sum', () => {
    const split = calculateBudgetSplit(1234567, 'custom', {
      needsPct: 45,
      wantsPct: 25,
      savingsPct: 30,
    });
    expect(split.needsPct + split.wantsPct + split.savingsPct).toBe(100);
    expect(split.needsMinor + split.wantsMinor + split.savingsMinor).toBe(1234567);
  });
});

describe('Onboarding step & checklist progress helpers', () => {
  it('merges and deduplicates completed steps in ascending order within 1..8', () => {
    expect(mergeCompletedSteps([3, 1, 3, 99, 0], 2)).toEqual([1, 2, 3]);
  });

  it('returns 100% once completedAt is present and caps incomplete progress at 99%', () => {
    expect(computeOnboardingProgress(8, [1, 2, 3, 4, 5, 6, 7], null)).toBe(88);
    expect(computeOnboardingProgress(8, [1, 2, 3, 4, 5, 6, 7, 8], '2026-12-14T00:00:00Z')).toBe(
      100,
    );
  });

  it('computes Getting-Started checklist progress and isComplete flag', () => {
    const partial = computeChecklistProgress([
      { completed: true },
      { completed: true },
      { completed: false },
      { completed: false },
      { completed: false },
      { completed: false },
    ]);
    expect(partial).toEqual({
      completedCount: 2,
      totalCount: 6,
      percent: 33,
      isComplete: false,
    });

    const full = computeChecklistProgress(
      Array.from({ length: 6 }, () => ({ completed: true })),
    );
    expect(full.isComplete).toBe(true);
    expect(full.percent).toBe(100);
  });
});

describe('Onboarding Zod validation schema', () => {
  it('accepts valid step updates with integer minor units', () => {
    const parsed = updateOnboardingSchema.parse({
      step: 5,
      completedStep: 4,
      budget: {
        monthlyIncomeMinor: 12000000,
        budgetStyle: '50_30_20',
        recordInitialIncome: false,
      },
    });
    expect(parsed.step).toBe(5);
    expect(parsed.budget?.monthlyIncomeMinor).toBe(12000000);
  });

  it('rejects floating-point money values and out-of-range steps', () => {
    const badStep = updateOnboardingSchema.safeParse({ step: 12 });
    expect(badStep.success).toBe(false);

    const floatMoney = updateOnboardingSchema.safeParse({
      budget: {
        monthlyIncomeMinor: 1200.55,
        budgetStyle: '50_30_20',
      },
    });
    expect(floatMoney.success).toBe(false);
  });
});
