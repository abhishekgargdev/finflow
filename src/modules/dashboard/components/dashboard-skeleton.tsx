'use client';

import { ChartSkeleton, Skeleton, StatCardSkeleton, TableSkeleton } from '@/components/ui/skeleton';

export function KpiStripSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
      {Array.from({ length: 6 }).map((_, idx) => (
        <StatCardSkeleton key={idx} />
      ))}
    </div>
  );
}

export function WidgetPanelSkeleton({ heightClass = 'h-60' }: { heightClass?: string }) {
  return (
    <div className="space-y-3">
      <Skeleton className={`w-full rounded-xl ${heightClass}`} />
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-3.5 w-20" />
      </div>
    </div>
  );
}

export function DashboardCommandCenterSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-10 w-80 max-w-full rounded-xl" />
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
      </div>

      <KpiStripSkeleton />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-12">
        <div className="md:col-span-2 xl:col-span-8">
          <ChartSkeleton heightClass="h-72" />
        </div>
        <div className="md:col-span-1 xl:col-span-4">
          <ChartSkeleton heightClass="h-72" />
        </div>
        <div className="md:col-span-2 xl:col-span-7">
          <ChartSkeleton heightClass="h-64" />
        </div>
        <div className="md:col-span-1 xl:col-span-5">
          <ChartSkeleton heightClass="h-64" />
        </div>
        <div className="md:col-span-2 xl:col-span-12">
          <TableSkeleton rows={5} />
        </div>
      </div>
    </div>
  );
}
