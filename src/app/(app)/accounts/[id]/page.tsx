import type { Metadata } from 'next';
import { AccountDetailView } from '@/modules/accounts/components/account-detail-view';

export const metadata: Metadata = {
  title: 'Account Details | FinFlow',
  description: 'Inspect balance trends, credit card utilization, reconciliation, and recent activity.',
};

interface AccountDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AccountDetailPage({ params }: AccountDetailPageProps) {
  const { id } = await params;
  return <AccountDetailView accountId={id} />;
}
