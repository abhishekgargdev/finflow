import type { Metadata } from 'next';
import { ExpensesWorkspace } from '@/modules/expenses/components/expenses-workspace';

export const metadata: Metadata = {
  title: 'Expenses | FinFlow',
  description:
    'Log expenses with AI Smart Add, monitor monthly budgets, upload receipts, and track recurring subscriptions.',
};

export default function ExpensesPage() {
  return <ExpensesWorkspace />;
}
