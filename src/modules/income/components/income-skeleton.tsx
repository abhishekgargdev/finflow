import { Skeleton, StatCardSkeleton, TableSkeleton } from '@/components/ui/skeleton';

/**
 * Route-level shimmer skeleton matching IncomeWorkspace geometry.
 */
export function IncomePageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-10 w-32 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>

      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-4 lg:flex-row">
        <Skeleton className="h-11 flex-1 rounded-xl" />
        <Skeleton className="h-11 w-56 rounded-xl" />
        <Skeleton className="h-11 w-40 rounded-xl" />
      </div>

      <TableSkeleton rows={6} />
    </div>
  );
}
