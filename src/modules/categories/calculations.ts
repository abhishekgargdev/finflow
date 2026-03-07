import { CATEGORY_LIMITS } from '@/constants/categories';
import type {
  BudgetProgressStatus,
  CategoryBudgetProgress,
  CategoryDTO,
  CategoryTreeNode,
  CategoryTreeResponse,
} from '@/modules/categories/schema';

export interface MonthlyCategoryAggregate {
  spentMinor: number;
  transactionCount: number;
}

/**
 * Normalizes a category or tag name for case-insensitive uniqueness checks.
 */
export function normalizeEntityName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Resolves a YYYY-MM string (or current UTC month) into an inclusive-start, exclusive-end UTC window.
 */
export function resolveMonthWindowUtc(monthKey?: string, now: Date = new Date()): {
  monthKey: string;
  startUtc: Date;
  endUtc: Date;
} {
  let year = now.getUTCFullYear();
  let monthIndex = now.getUTCMonth();

  if (monthKey) {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(monthKey.trim());
    if (match) {
      year = Number(match[1]);
      monthIndex = Number(match[2]) - 1;
    }
  }

  const normalizedKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const startUtc = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
  const endUtc = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0));

  return { monthKey: normalizedKey, startUtc, endUtc };
}

/**
 * Computes monthly budget progress metrics from integer minor-unit totals.
 */
export function computeBudgetProgress(
  spentMinor: number,
  budgetMinor: number | null,
  directSpentMinor = spentMinor,
  transactionCount = 0,
): CategoryBudgetProgress {
  const safeSpent = Math.max(0, Math.trunc(spentMinor));
  const safeDirect = Math.max(0, Math.trunc(directSpentMinor));

  if (budgetMinor === null || budgetMinor <= 0) {
    return {
      spentThisMonthMinor: safeSpent,
      directSpentMinor: safeDirect,
      budgetMinor,
      utilizationPercent: 0,
      remainingMinor: null,
      overBudgetMinor: 0,
      status: 'unbudgeted',
      transactionCount,
    };
  }

  const rawPercent = (safeSpent / budgetMinor) * 100;
  const utilizationPercent = Math.round(rawPercent * 10) / 10;
  const remainingMinor = Math.max(0, budgetMinor - safeSpent);
  const overBudgetMinor = Math.max(0, safeSpent - budgetMinor);

  let status: BudgetProgressStatus = 'normal';
  if (utilizationPercent >= CATEGORY_LIMITS.BUDGET_EXCEEDED_PERCENT) {
    status = 'exceeded';
  } else if (utilizationPercent >= CATEGORY_LIMITS.BUDGET_WARNING_PERCENT) {
    status = 'warning';
  }

  return {
    spentThisMonthMinor: safeSpent,
    directSpentMinor: safeDirect,
    budgetMinor,
    utilizationPercent,
    remainingMinor,
    overBudgetMinor,
    status,
    transactionCount,
  };
}

/**
 * Validates that assigning parentId preserves the maximum 2-level hierarchy invariant.
 */
export function validateHierarchyPlacement(params: {
  categoryId?: string;
  categoryType: 'income' | 'expense';
  parent: { id: string; type: 'income' | 'expense'; parentId: string | null } | null;
  hasExistingChildren: boolean;
}): { valid: true } | { valid: false; reason: string } {
  const { categoryId, categoryType, parent, hasExistingChildren } = params;

  if (!parent) {
    return { valid: true };
  }

  if (categoryId && parent.id === categoryId) {
    return { valid: false, reason: 'A category cannot be its own parent' };
  }

  if (parent.type !== categoryType) {
    return {
      valid: false,
      reason: 'Subcategory must have the same type (income or expense) as its parent',
    };
  }

  if (parent.parentId !== null) {
    return {
      valid: false,
      reason: `Categories support up to ${CATEGORY_LIMITS.MAX_DEPTH} levels only`,
    };
  }

  if (hasExistingChildren) {
    return {
      valid: false,
      reason: 'A category with subcategories cannot be moved under another parent',
    };
  }

  return { valid: true };
}

function sortCategories(a: CategoryDTO, b: CategoryDTO): number {
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }
  return a.name.localeCompare(b.name);
}

/**
 * Builds a deterministic 2-level category tree with rolled-up monthly spending and budget status.
 */
export function buildCategoryTree(
  categories: readonly CategoryDTO[],
  monthlyTotals: ReadonlyMap<string, MonthlyCategoryAggregate>,
  monthKey: string,
): CategoryTreeResponse {
  const sorted = [...categories].sort(sortCategories);
  const childrenByParent = new Map<string, CategoryDTO[]>();
  const roots: CategoryDTO[] = [];
  const rootIds = new Set<string>();

  for (const cat of sorted) {
    if (!cat.parentId) {
      roots.push(cat);
      rootIds.add(cat.id);
    }
  }

  for (const cat of sorted) {
    if (cat.parentId) {
      if (rootIds.has(cat.parentId)) {
        const list = childrenByParent.get(cat.parentId) ?? [];
        list.push(cat);
        childrenByParent.set(cat.parentId, list);
      } else {
        // Guard against orphaned subcategories if parent was filtered out (e.g. archived parent)
        roots.push(cat);
      }
    }
  }

  let totalSpentMinor = 0;
  let totalBudgetMinor = 0;
  let budgetedCategories = 0;
  let warningCount = 0;
  let exceededCount = 0;
  let subcategoriesCount = 0;

  const nodes: CategoryTreeNode[] = roots.map((root) => {
    const childDtos = (childrenByParent.get(root.id) ?? []).sort(sortCategories);
    subcategoriesCount += childDtos.length;

    const childNodes: CategoryTreeNode[] = childDtos.map((child) => {
      const childAgg = monthlyTotals.get(child.id) ?? { spentMinor: 0, transactionCount: 0 };
      const childMetrics = computeBudgetProgress(
        childAgg.spentMinor,
        child.budget,
        childAgg.spentMinor,
        childAgg.transactionCount,
      );

      if (child.budget !== null && child.budget > 0) {
        budgetedCategories += 1;
        if (childMetrics.status === 'warning') warningCount += 1;
        if (childMetrics.status === 'exceeded') exceededCount += 1;
      }

      return {
        ...child,
        depth: 2,
        metrics: childMetrics,
        children: [],
      };
    });

    const directAgg = monthlyTotals.get(root.id) ?? { spentMinor: 0, transactionCount: 0 };
    const childSpentSum = childNodes.reduce(
      (sum, item) => sum + item.metrics.spentThisMonthMinor,
      0,
    );
    const childTxCountSum = childNodes.reduce(
      (sum, item) => sum + item.metrics.transactionCount,
      0,
    );

    const rolledUpSpent = directAgg.spentMinor + childSpentSum;
    const rolledUpCount = directAgg.transactionCount + childTxCountSum;
    const rootMetrics = computeBudgetProgress(
      rolledUpSpent,
      root.budget,
      directAgg.spentMinor,
      rolledUpCount,
    );

    totalSpentMinor += rolledUpSpent;
    if (root.budget !== null && root.budget > 0) {
      totalBudgetMinor += root.budget;
      budgetedCategories += 1;
      if (rootMetrics.status === 'warning') warningCount += 1;
      if (rootMetrics.status === 'exceeded') exceededCount += 1;
    }

    return {
      ...root,
      depth: 1,
      metrics: rootMetrics,
      children: childNodes,
    };
  });

  return {
    monthKey,
    summary: {
      monthKey,
      totalCategories: roots.length + subcategoriesCount,
      rootCategories: roots.length,
      subcategories: subcategoriesCount,
      budgetedCategories,
      totalSpentMinor,
      totalBudgetMinor,
      warningCount,
      exceededCount,
    },
    nodes,
  };
}
