'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { useCategoryTreeQuery } from '@/modules/categories/hooks';
import { BudgetsSection } from '@/modules/expenses/components/budgets-section';

export function BudgetsWorkspace() {
  const categoriesQuery = useCategoryTreeQuery({ type: 'expense', includeArchived: false });
  const expenseCategories = categoriesQuery.data?.nodes ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budgets"
        description="Set overall and category-level monthly spending limits with automatic 80% warning and 100% exceeded alerts."
        actions={
          <Link href={ROUTES.EXPENSES}>
            <Button variant="secondary" rightIcon={<ArrowRight className="h-4 w-4" />}>
              View Expenses
            </Button>
          </Link>
        }
      />

      <BudgetsSection expenseCategories={expenseCategories} />
    </div>
  );
}
