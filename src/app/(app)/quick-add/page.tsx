import { PageHeader } from '@/components/common/page-header';
import { QuickAddForm } from '@/components/common/quick-add-form';
import { Card } from '@/components/ui/card';

export const metadata = {
  title: 'Quick Add',
};

export default function QuickAddPage() {
  return (
    <div className="max-w-xl mx-auto space-y-6">
      <PageHeader
        title="Quick Add Transaction"
        description="Log an expense or income entry directly to your FinFlow ledger."
      />
      <Card padding="lg">
        <QuickAddForm />
      </Card>
    </div>
  );
}
