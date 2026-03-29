import type { Metadata } from 'next';
import { IncomeWorkspace } from '@/modules/income/components/income-workspace';

export const metadata: Metadata = {
  title: 'Income | FinFlow',
  description: 'Track salary, freelance inflows, recurring income schedules, and monthly trends.',
};

export default function IncomePage() {
  return <IncomeWorkspace />;
}
