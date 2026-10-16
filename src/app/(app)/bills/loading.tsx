import { Card } from '@/components/ui/card';
import { ListItemSkeleton, Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';

export default function BillsLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 pb-2">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-36" />
          <Skeleton className="h-10 w-28" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>

      <Card className="p-4 space-y-3">
        <ListItemSkeleton />
        <ListItemSkeleton />
        <ListItemSkeleton />
        <ListItemSkeleton />
      </Card>
    </div>
  );
}
