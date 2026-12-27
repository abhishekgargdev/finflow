import { ChartSkeleton, Skeleton, TableSkeleton } from '@/components/ui/skeleton';

export default function HoldingDetailLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-32 rounded-lg" />
        <Skeleton className="h-8 w-64 max-w-full rounded-lg" />
        <Skeleton className="h-6 w-48 rounded-lg" />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>

      <ChartSkeleton />
      <TableSkeleton rows={5} />
    </div>
  );
}
