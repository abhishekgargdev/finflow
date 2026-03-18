import {
  AccountCardSkeleton,
  ChartSkeleton,
  Skeleton,
  StatCardSkeleton,
  TableSkeleton,
} from '@/components/ui/skeleton';

/**
 * Shimmer skeleton matching AccountsWorkspace layout to eliminate layout shift.
 */
export function AccountsPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-10 w-36 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Skeleton className="h-11 w-full lg:w-[460px] rounded-xl" />
        <div className="flex items-center gap-3">
          <Skeleton className="h-11 w-64 rounded-xl" />
          <Skeleton className="h-8 w-32 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, index) => (
          <AccountCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}

/**
 * Shimmer skeleton matching AccountDetailView layout to eliminate layout shift.
 */
export function AccountDetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-5 w-32" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
          <Skeleton className="h-9 w-20 rounded-xl" />
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Skeleton className="h-12 w-12 rounded-2xl" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3.5 w-36" />
          </div>
        </div>
        <div className="space-y-2 text-right">
          <Skeleton className="h-3.5 w-24 ml-auto" />
          <Skeleton className="h-8 w-36 ml-auto" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2">
          <ChartSkeleton heightClass="h-72" />
        </div>
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-full" />
          <div className="space-y-2.5 pt-2">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
          </div>
          <Skeleton className="h-9 w-full rounded-xl mt-4" />
        </div>
      </div>

      <TableSkeleton rows={6} />
    </div>
  );
}
