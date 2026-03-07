import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from '@/constants/categories';
import {
  buildCategoryTree,
  computeBudgetProgress,
  normalizeEntityName,
  resolveMonthWindowUtc,
  validateHierarchyPlacement,
  type MonthlyCategoryAggregate,
} from '@/modules/categories/calculations';
import {
  createCategorySchema,
  createTagSchema,
  mergeCategoriesSchema,
  type CategoryDTO,
} from '@/modules/categories/schema';

function makeCategory(overrides: Partial<CategoryDTO> & { id: string; name: string }): CategoryDTO {
  return {
    userId: 'user-1',
    type: 'expense',
    icon: 'folder',
    color: 'sky',
    parentId: null,
    budget: null,
    isDefault: false,
    isArchived: false,
    sortOrder: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('India default category seed lists', () => {
  it('contains all 19 required expense categories and 9 required income categories', () => {
    assert.equal(DEFAULT_EXPENSE_CATEGORIES.length, 19);
    assert.equal(DEFAULT_INCOME_CATEGORIES.length, 9);

    const expenseNames = DEFAULT_EXPENSE_CATEGORIES.map((c) => c.name);
    for (const expected of [
      'Food',
      'Groceries',
      'Rent',
      'Transport',
      'Fuel',
      'Bills and Utilities',
      'Mobile and Internet',
      'Shopping',
      'Health',
      'Insurance',
      'Education',
      'Entertainment',
      'Travel',
      'EMI and Loans',
      'Investments',
      'Gifts and Donations',
      'Personal Care',
      'Subscriptions',
      'Other',
    ]) {
      assert.equal(expenseNames.includes(expected), true, `Missing expense category: ${expected}`);
    }

    const incomeNames = DEFAULT_INCOME_CATEGORIES.map((c) => c.name);
    for (const expected of [
      'Salary',
      'Business',
      'Freelance',
      'Interest',
      'Dividend',
      'Rental',
      'Refund',
      'Gift',
      'Other',
    ]) {
      assert.equal(incomeNames.includes(expected), true, `Missing income category: ${expected}`);
    }
  });
});

describe('Category hierarchy & budget calculations', () => {
  it('normalizes category names for case-insensitive uniqueness', () => {
    assert.equal(normalizeEntityName('  Bills   and Utilities '), 'bills and utilities');
  });

  it('computes budget progress status accurately in integer minor units', () => {
    const unbudgeted = computeBudgetProgress(50_000, null);
    assert.equal(unbudgeted.status, 'unbudgeted');
    assert.equal(unbudgeted.remainingMinor, null);

    const normal = computeBudgetProgress(400_000, 1_000_000);
    assert.equal(normal.status, 'normal');
    assert.equal(normal.utilizationPercent, 40);
    assert.equal(normal.remainingMinor, 600_000);

    const warning = computeBudgetProgress(800_000, 1_000_000);
    assert.equal(warning.status, 'warning');
    assert.equal(warning.utilizationPercent, 80);

    const exceeded = computeBudgetProgress(1_250_000, 1_000_000);
    assert.equal(exceeded.status, 'exceeded');
    assert.equal(exceeded.utilizationPercent, 125);
    assert.equal(exceeded.remainingMinor, 0);
    assert.equal(exceeded.overBudgetMinor, 250_000);
  });

  it('enforces max 2-level hierarchy rules', () => {
    assert.equal(
      validateHierarchyPlacement({
        categoryId: 'cat-1',
        categoryType: 'expense',
        parent: { id: 'cat-1', type: 'expense', parentId: null },
        hasExistingChildren: false,
      }).valid,
      false,
    );

    assert.equal(
      validateHierarchyPlacement({
        categoryType: 'expense',
        parent: { id: 'cat-income', type: 'income', parentId: null },
        hasExistingChildren: false,
      }).valid,
      false,
    );

    assert.equal(
      validateHierarchyPlacement({
        categoryType: 'expense',
        parent: { id: 'cat-lvl2', type: 'expense', parentId: 'cat-root' },
        hasExistingChildren: false,
      }).valid,
      false,
    );

    assert.equal(
      validateHierarchyPlacement({
        categoryId: 'cat-parent',
        categoryType: 'expense',
        parent: { id: 'cat-root-2', type: 'expense', parentId: null },
        hasExistingChildren: true,
      }).valid,
      false,
    );

    assert.equal(
      validateHierarchyPlacement({
        categoryType: 'expense',
        parent: { id: 'cat-root', type: 'expense', parentId: null },
        hasExistingChildren: false,
      }).valid,
      true,
    );
  });

  it('builds a 2-level tree and rolls up subcategory monthly spending into parents', () => {
    const categories: CategoryDTO[] = [
      makeCategory({ id: 'root-food', name: 'Food', budget: 1_000_000, sortOrder: 1 }),
      makeCategory({
        id: 'sub-coffee',
        name: 'Coffee',
        parentId: 'root-food',
        budget: 300_000,
        sortOrder: 1,
      }),
      makeCategory({ id: 'root-rent', name: 'Rent', budget: 2_000_000, sortOrder: 2 }),
    ];

    const totals = new Map<string, MonthlyCategoryAggregate>([
      ['root-food', { spentMinor: 500_000, transactionCount: 5 }],
      ['sub-coffee', { spentMinor: 350_000, transactionCount: 4 }],
      ['root-rent', { spentMinor: 1_800_000, transactionCount: 1 }],
    ]);

    const tree = buildCategoryTree(categories, totals, '2026-12');
    assert.equal(tree.nodes.length, 2);
    assert.equal(tree.nodes[0].id, 'root-food');
    assert.equal(tree.nodes[0].children.length, 1);
    assert.equal(tree.nodes[0].metrics.directSpentMinor, 500_000);
    assert.equal(tree.nodes[0].metrics.spentThisMonthMinor, 850_000);
    assert.equal(tree.nodes[0].metrics.status, 'warning');
    assert.equal(tree.nodes[0].children[0].metrics.status, 'exceeded');
    assert.equal(tree.summary.totalSpentMinor, 2_650_000);
    assert.equal(tree.summary.exceededCount, 1);
  });

  it('resolves UTC month windows accurately', () => {
    const window = resolveMonthWindowUtc('2026-12');
    assert.equal(window.monthKey, '2026-12');
    assert.equal(window.startUtc.toISOString(), '2026-12-01T00:00:00.000Z');
    assert.equal(window.endUtc.toISOString(), '2027-01-01T00:00:00.000Z');
  });
});

describe('Category & Tag Zod schemas', () => {
  it('rejects floating-point budgets and self-merges', () => {
    assert.equal(
      createCategorySchema.safeParse({
        name: 'Food',
        type: 'expense',
        icon: 'utensils',
        color: 'amber',
        budget: 123.45,
      }).success,
      false,
    );

    assert.equal(
      createCategorySchema.safeParse({
        name: 'Food',
        type: 'expense',
        icon: 'utensils',
        color: 'amber',
        budget: 150_000,
      }).success,
      true,
    );

    assert.equal(
      mergeCategoriesSchema.safeParse({
        sourceCategoryId: '6758a1000000000000000001',
        targetCategoryId: '6758a1000000000000000001',
      }).success,
      false,
    );

    assert.equal(createTagSchema.safeParse({ name: 'Tax-80C', color: 'emerald' }).success, true);
  });
});
