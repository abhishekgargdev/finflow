import type { Metadata } from 'next';
import { BudgetsWorkspace } from '@/modules/expenses/components/budgets-workspace';

export const metadata: Metadata = {
  title: 'Budgets | FinFlow',
  description:
    'Define overall and category-level monthly spending caps with automatic 80% and 100% alerts.',
};

export default function BudgetsPage() {
  return <BudgetsWorkspace />;
}
