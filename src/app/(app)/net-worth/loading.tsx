import { Card } from '@/components/ui/card';
import { ChartSkeleton, Skeleton } from '@/components/ui/skeleton';

export default function NetWorthLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 pb-2 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-10 w-32 rounded-xl" />
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
      </div>

      <Card variant="glass" padding="lg" className="space-y-6">
        <div className="space-y-2.5">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-11 w-64 max-w-full" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="grid grid-cols-1 gap-4 border-t border-line pt-5 min-[380px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-28" />
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartSkeleton heightClass="h-72" />
        </div>
        <div className="lg:col-span-5">
          <ChartSkeleton heightClass="h-72" />
        </div>
      </div>

      <Card variant="glass" padding="md" className="space-y-3">
        <Skeleton className="h-10 w-64 max-w-full rounded-xl" />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </Card>
    </div>
  );
}
