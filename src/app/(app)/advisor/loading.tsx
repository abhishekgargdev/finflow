import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdvisorLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-11 w-80 max-w-full rounded-xl" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card variant="glass" padding="lg" className="lg:col-span-4 space-y-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </Card>
        <Card variant="glass" padding="lg" className="lg:col-span-8 space-y-4">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-11 w-full" />
        </Card>
      </div>
    </div>
  );
}
