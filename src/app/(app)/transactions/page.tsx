import { ModuleWorkspaceView } from '@/components/foundation/module-workspace-view';

export const metadata = { title: 'Transactions' };

export default function TransactionsPage() {
  return (
    <ModuleWorkspaceView
      title="Transactions"
      description="Track expenses, income, and transfers with atomic MongoDB balance updates."
      emptyTitle="Transactions module scaffolded"
      emptyDescription="Connect your MongoDB database and enable the Transactions module to view, search, and reconcile ledger records."
      iconKey="transactions"
    />
  );
}
