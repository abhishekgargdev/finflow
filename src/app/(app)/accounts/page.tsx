import type { Metadata } from 'next';
import { AccountsWorkspace } from '@/modules/accounts/components/accounts-workspace';

export const metadata: Metadata = {
  title: 'Accounts | FinFlow',
  description: 'Manage bank accounts, savings, wallets, cash, credit cards, and transfers.',
};

export default function AccountsPage() {
  return <AccountsWorkspace />;
}
