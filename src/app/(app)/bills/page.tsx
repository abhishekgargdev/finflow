import type { Metadata } from 'next';
import { BillsWorkspace } from '@/modules/bills/components/bills-workspace';

export const metadata: Metadata = {
  title: 'Bills & Subscriptions',
  description:
    'Manage recurring bills, subscriptions, EMIs, price-change history, and automated due reminders.',
};

export default function BillsPage() {
  return <BillsWorkspace />;
}
