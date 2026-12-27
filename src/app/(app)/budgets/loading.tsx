import { Skeleton } from '@/components/ui/skeleton';
import { BudgetsGridSkeleton } from '@/modules/expenses/components/expenses-skeleton';

export default function BudgetsLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <BudgetsGridSkeleton />
    </div>
  );
}
