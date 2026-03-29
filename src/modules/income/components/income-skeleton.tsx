import { Skeleton, StatCardSkeleton, TableSkeleton } from '@/components/ui/skeleton';

/**
 * Route-level shimmer skeleton matching IncomeWorkspace geometry.
 */
export function IncomePageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-10 w-32 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>

      <div className="glass-panel rounded-2xl p-4 flex flex-col lg:flex-row gap-3">
        <Skeleton className="h-11 flex-1 rounded-xl" />
        <Skeleton className="h-11 w-56 rounded-xl" />
        <Skeleton className="h-11 w-40 rounded-xl" />
      </div>

      <TableSkeleton rows={6} />
    </div>
  );
}
