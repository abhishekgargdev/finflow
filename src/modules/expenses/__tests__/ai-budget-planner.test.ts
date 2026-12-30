import { describe, expect, it } from 'vitest';
import { buildDeterministicBudgetPlan } from '../ai-budget-planner';

describe('buildDeterministicBudgetPlan', () => {
  it('generates overall and category budgets scaled to savings target', () => {
    const plan = buildDeterministicBudgetPlan({
      currency: 'INR',
      monthlyIncomeMinor: 10_000_000, // ₹1,00,000
      savingsGoalPercent: 25,
      overallExistingBudgetId: 'bud-overall',
      overallExistingAmountMinor: 8_000_000,
      categories: [
        {
          id: 'cat-rent',
          name: 'Rent',
          avgMonthlySpendMinor: 3_000_000,
          existingBudgetId: 'bud-rent',
          existingAmountMinor: 3_000_000,
        },
        {
          id: 'cat-food',
          name: 'Food',
          avgMonthlySpendMinor: 2_000_000,
          existingBudgetId: null,
          existingAmountMinor: null,
        },
        {
          id: 'cat-travel',
          name: 'Travel',
          avgMonthlySpendMinor: 4_000_000,
          existingBudgetId: null,
          existingAmountMinor: null,
        },
      ],
    });

    expect(plan.source).toBe('smart_rules');
    expect(plan.targetSavingsPercent).toBe(25);
    const overall = plan.suggestions.find((s) => s.categoryId === null);
    expect(overall?.action).toBe('update');
    expect(overall?.amountMinor).toBe(7_500_000); // ₹75,000 (75% of ₹1L)
    expect(plan.estimatedSavingsMinor).toBe(2_500_000);

    const rent = plan.suggestions.find((s) => s.categoryId === 'cat-rent');
    expect(rent?.action).toBe('update');
    const food = plan.suggestions.find((s) => s.categoryId === 'cat-food');
    expect(food?.action).toBe('create');
    expect(food!.amountMinor).toBeLessThan(food!.avgSpendMinor);
  });

  it('distributes starter budgets evenly when income is set with no spend history', () => {
    const plan = buildDeterministicBudgetPlan({
      currency: 'INR',
      monthlyIncomeMinor: 6_000_000, // ₹60,000
      savingsGoalPercent: 20,
      overallExistingBudgetId: null,
      overallExistingAmountMinor: null,
      categories: [
        {
          id: 'c1',
          name: 'Food',
          avgMonthlySpendMinor: 0,
          existingBudgetId: null,
          existingAmountMinor: null,
        },
        {
          id: 'c2',
          name: 'Rent',
          avgMonthlySpendMinor: 0,
          existingBudgetId: null,
          existingAmountMinor: null,
        },
        {
          id: 'c3',
          name: 'Utilities',
          avgMonthlySpendMinor: 0,
          existingBudgetId: null,
          existingAmountMinor: null,
        },
      ],
    });

    expect(plan.suggestions).toHaveLength(4); // Overall + 3 categories
    expect(plan.suggestions[0]?.categoryId).toBeNull();
    expect(plan.suggestions[0]?.amountMinor).toBe(4_800_000); // 80% of ₹60,000
    expect(plan.suggestions[1]?.amountMinor).toBe(1_600_000); // ₹16,000 each
  });
});
