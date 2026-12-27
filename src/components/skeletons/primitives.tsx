import { cn } from '@/lib/utils';
import { Skeleton } from './skeleton';

export function StatCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('glass-panel space-y-3 rounded-2xl p-5 sm:p-6', className)}>
      <div className="flex items-center justify-between gap-3">
        <Skeleton variant="text" className="h-3.5 w-24" />
        <Skeleton variant="rect" className="h-9 w-9 rounded-xl" />
      </div>
      <Skeleton variant="title" className="h-8 w-36" />
      <Skeleton variant="text" className="h-3.5 w-28" />
    </div>
  );
}

export interface ChartCardSkeletonProps {
  variant?: 'bar' | 'line' | 'donut';
  heightClass?: string;
  className?: string;
}

export function ChartCardSkeleton({
  variant = 'line',
  heightClass = 'h-64',
  className,
}: ChartCardSkeletonProps) {
  return (
    <div className={cn('glass-panel space-y-4 rounded-2xl p-5 sm:p-6', className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton variant="title" className="h-5 w-36" />
          <Skeleton variant="text" className="h-3.5 w-48" />
        </div>
        <Skeleton variant="button" className="h-9 w-28" />
      </div>

      {variant === 'bar' ? (
        <div className={cn('flex w-full items-end justify-between gap-2.5 px-2 pt-6', heightClass)}>
          {[42, 68, 54, 86, 62, 92, 74, 58].map((pct, idx) => (
            <Skeleton
              key={idx}
              variant="rect"
              className="flex-1 rounded-t-lg rounded-b-sm"
              style={{ height: `${pct}%` }}
            />
          ))}
        </div>
      ) : variant === 'donut' ? (
        <div
          className={cn(
            'flex w-full flex-col items-center justify-center gap-8 sm:flex-row',
            heightClass,
          )}
        >
          <div className="relative flex h-44 w-44 items-center justify-center">
            <Skeleton variant="circle" className="h-44 w-44" />
            <div className="absolute h-24 w-24 rounded-full bg-surface" />
          </div>
          <div className="w-full max-w-[180px] space-y-2.5">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Skeleton variant="circle" className="h-3 w-3" />
                  <Skeleton variant="text" className="h-3.5 w-20" />
                </div>
                <Skeleton variant="text" className="h-3.5 w-10" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <Skeleton variant="chart" className={cn('w-full', heightClass)} />
      )}
    </div>
  );
}

/** Backward-compatible alias for ChartCardSkeleton. */
export function ChartSkeleton({
  heightClass = 'h-64',
  variant = 'line',
}: {
  heightClass?: string;
  variant?: 'bar' | 'line' | 'donut';
}) {
  return <ChartCardSkeleton heightClass={heightClass} variant={variant} />;
}

export function TableSkeleton({
  rows = 5,
  columns = 5,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div className={cn('glass-panel space-y-3 rounded-2xl p-4 sm:p-5', className)}>
      <div
        className="hidden gap-3 border-b border-line pb-2 md:grid"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: columns }).map((_, idx) => (
          <Skeleton key={idx} variant="text" className="h-3.5 w-20" />
        ))}
      </div>

      {/* Desktop rows */}
      <div className="hidden space-y-2.5 md:block">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="grid items-center gap-3 border-b border-line/50 py-2.5 last:border-b-0"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((__, colIdx) => (
              <Skeleton
                key={colIdx}
                variant="text"
                className={cn('h-4', colIdx === 0 ? 'w-4/5' : 'w-2/3')}
              />
            ))}
          </div>
        ))}
      </div>

      {/* Mobile card skeletons (matches mobile card layout to prevent CLS) */}
      <div className="space-y-3 md:hidden">
        {Array.from({ length: Math.min(rows, 5) }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-xl border border-line bg-surface-subtle/40 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <Skeleton variant="text" className="h-4 w-32" />
              <Skeleton variant="badge" className="h-5 w-16" />
            </div>
            <Skeleton variant="text" className="h-3.5 w-44" />
            <div className="flex items-center justify-between pt-1">
              <Skeleton variant="text" className="h-3 w-20" />
              <Skeleton variant="text" className="h-4 w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DataTableSkeleton({
  rows = 6,
  columns = 5,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <Skeleton variant="button" className="h-11 w-full sm:w-64" />
          <Skeleton variant="button" className="h-11 w-32" />
          <Skeleton variant="button" className="hidden h-11 w-32 sm:block" />
        </div>
        <Skeleton variant="button" className="h-11 w-28" />
      </div>
      <TableSkeleton rows={rows} columns={columns} />
      <div className="flex items-center justify-between gap-3 pt-1">
        <Skeleton variant="text" className="h-4 w-36" />
        <div className="flex items-center gap-2">
          <Skeleton variant="button" className="h-9 w-9" />
          <Skeleton variant="button" className="h-9 w-9" />
          <Skeleton variant="button" className="h-9 w-9" />
        </div>
      </div>
    </div>
  );
}

export function CardGridSkeleton({
  count = 6,
  columns = 3,
  className,
}: {
  count?: number;
  columns?: 2 | 3 | 4;
  className?: string;
}) {
  const gridCols =
    columns === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : columns === 4
        ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
        : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3';

  return (
    <div className={cn('grid gap-4', gridCols, className)}>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="glass-panel space-y-3.5 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-3">
            <Skeleton variant="rect" className="h-10 w-10 rounded-xl" />
            <Skeleton variant="badge" className="h-6 w-16" />
          </div>
          <Skeleton variant="title" className="h-5 w-40" />
          <Skeleton variant="text" lines={2} />
          <div className="flex items-center justify-between border-t border-line pt-2">
            <Skeleton variant="text" className="h-3.5 w-20" />
            <Skeleton variant="text" className="h-4 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListItemSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-3 py-3', className)}>
      <div className="flex min-w-0 items-center gap-3">
        <Skeleton variant="rect" className="h-10 w-10 shrink-0 rounded-xl" />
        <div className="min-w-0 space-y-1.5">
          <Skeleton variant="text" className="h-4 w-36" />
          <Skeleton variant="text" className="h-3 w-24" />
        </div>
      </div>
      <Skeleton variant="text" className="h-4 w-20 shrink-0" />
    </div>
  );
}

export function AccountCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('glass-panel space-y-4 rounded-2xl p-5', className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton variant="rect" className="h-10 w-10 rounded-xl" />
          <div className="space-y-1.5">
            <Skeleton variant="text" className="h-4 w-28" />
            <Skeleton variant="text" className="h-3 w-20" />
          </div>
        </div>
        <Skeleton variant="badge" className="h-6 w-16" />
      </div>
      <Skeleton variant="title" className="h-7 w-32" />
    </div>
  );
}

export function FormSkeleton({ fields = 4, className }: { fields?: number; className?: string }) {
  return (
    <div className={cn('glass-panel space-y-4 rounded-2xl p-5 sm:p-6', className)}>
      {Array.from({ length: fields }).map((_, index) => (
        <div key={index} className="space-y-1.5">
          <Skeleton variant="text" className="h-3.5 w-28" />
          <Skeleton variant="rect" className="h-11 w-full rounded-xl" />
        </div>
      ))}
      <div className="flex items-center justify-end gap-3 pt-2">
        <Skeleton variant="button" className="h-11 w-24" />
        <Skeleton variant="button" className="h-11 w-32" />
      </div>
    </div>
  );
}

export function DetailPageSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('space-y-6', className)}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton variant="text" className="h-3.5 w-28" />
          <Skeleton variant="title" className="h-8 w-56" />
          <Skeleton variant="text" className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton variant="button" className="h-11 w-28" />
          <Skeleton variant="button" className="h-11 w-32" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ChartCardSkeleton variant="line" />
        </div>
        <div className="glass-panel space-y-2 rounded-2xl p-5">
          <Skeleton variant="title" className="mb-3 h-5 w-32" />
          <ListItemSkeleton />
          <ListItemSkeleton />
          <ListItemSkeleton />
          <ListItemSkeleton />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('space-y-6', className)}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton variant="title" className="h-8 w-56" />
          <Skeleton variant="text" className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton variant="button" className="h-11 w-32" />
          <Skeleton variant="button" className="h-11 w-36" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ChartCardSkeleton variant="bar" heightClass="h-72" />
        </div>
        <ChartCardSkeleton variant="donut" heightClass="h-72" />
      </div>

      <TableSkeleton rows={5} columns={5} />
    </div>
  );
}

export function CalendarSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('space-y-5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Skeleton variant="button" className="h-10 w-10" />
          <Skeleton variant="title" className="h-6 w-40" />
          <Skeleton variant="button" className="h-10 w-10" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton variant="button" className="h-10 w-24" />
          <Skeleton variant="button" className="h-10 w-24" />
          <Skeleton variant="button" className="h-10 w-24" />
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="mb-3 grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} variant="text" className="mx-auto h-4 w-10" />
          ))}
        </div>
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 35 }).map((_, idx) => (
            <div
              key={idx}
              className="min-h-[76px] space-y-1.5 rounded-xl border border-line/60 p-2"
            >
              <Skeleton variant="text" className="h-3.5 w-6" />
              {idx % 5 === 0 ? <Skeleton variant="badge" className="h-4 w-full" /> : null}
              {idx % 9 === 0 ? <Skeleton variant="badge" className="h-4 w-3/4" /> : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TimelineSkeleton({ items = 5, className }: { items?: number; className?: string }) {
  return (
    <div className={cn('glass-panel space-y-5 rounded-2xl p-5 sm:p-6', className)}>
      {Array.from({ length: items }).map((_, idx) => (
        <div key={idx} className="flex items-start gap-4">
          <div className="flex flex-col items-center">
            <Skeleton variant="circle" className="h-8 w-8" />
            {idx < items - 1 ? <div className="mt-2 h-10 w-px bg-line" /> : null}
          </div>
          <div className="flex-1 space-y-2 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <Skeleton variant="text" className="h-4 w-48" />
              <Skeleton variant="text" className="h-3.5 w-20" />
            </div>
            <Skeleton variant="text" className="h-3.5 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChatSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'glass-panel flex min-h-[460px] flex-col justify-between gap-6 rounded-2xl p-5 sm:p-6',
        className,
      )}
    >
      <div className="space-y-4">
        <div className="flex max-w-lg items-start gap-3">
          <Skeleton variant="avatar" className="h-9 w-9" />
          <div className="flex-1 space-y-2 rounded-2xl bg-surface-subtle/60 p-4">
            <Skeleton variant="text" lines={3} />
          </div>
        </div>
        <div className="ml-auto flex max-w-md items-start justify-end gap-3">
          <div className="flex-1 space-y-2 rounded-2xl bg-accent-soft/40 p-4">
            <Skeleton variant="text" lines={2} />
          </div>
          <Skeleton variant="avatar" className="h-9 w-9" />
        </div>
        <div className="flex max-w-xl items-start gap-3">
          <Skeleton variant="avatar" className="h-9 w-9" />
          <div className="flex-1 space-y-2 rounded-2xl bg-surface-subtle/60 p-4">
            <Skeleton variant="text" lines={4} />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 border-t border-line pt-4">
        <Skeleton variant="rect" className="h-12 flex-1 rounded-xl" />
        <Skeleton variant="button" className="h-12 w-24" />
      </div>
    </div>
  );
}

export function SettingsSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('space-y-6', className)}>
      <div className="space-y-2">
        <Skeleton variant="title" className="h-8 w-40" />
        <Skeleton variant="text" className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex flex-wrap gap-2">
        {[1, 2, 3, 4, 5, 6].map((tab) => (
          <Skeleton key={tab} variant="button" className="h-10 w-24" />
        ))}
      </div>
      <FormSkeleton fields={5} />
    </div>
  );
}

export function HeroSkeleton({ className }: { className?: string }) {
  return (
    <section className={cn('mx-auto max-w-6xl space-y-8 px-4 py-16 sm:px-6 sm:py-24', className)}>
      <div className="mx-auto max-w-3xl space-y-4 text-center">
        <Skeleton variant="badge" className="mx-auto h-6 w-36" />
        <Skeleton variant="title" className="mx-auto h-12 w-full max-w-2xl" />
        <Skeleton variant="text" className="mx-auto h-5 w-4/5" />
        <Skeleton variant="text" className="mx-auto h-5 w-2/3" />
        <div className="flex items-center justify-center gap-3 pt-3">
          <Skeleton variant="button" className="h-12 w-36" />
          <Skeleton variant="button" className="h-12 w-36" />
        </div>
      </div>
      <Skeleton variant="chart" className="h-80 w-full rounded-3xl" />
    </section>
  );
}

export function ArticleSkeleton({ className }: { className?: string }) {
  return (
    <article className={cn('mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6', className)}>
      <Skeleton variant="text" className="h-4 w-32" />
      <Skeleton variant="title" className="h-10 w-5/6" />
      <div className="flex items-center gap-3">
        <Skeleton variant="avatar" className="h-9 w-9" />
        <div className="space-y-1.5">
          <Skeleton variant="text" className="h-3.5 w-28" />
          <Skeleton variant="text" className="h-3 w-36" />
        </div>
      </div>
      <Skeleton variant="rect" className="h-64 w-full rounded-2xl" />
      <Skeleton variant="text" lines={5} />
      <Skeleton variant="title" className="h-6 w-1/2" />
      <Skeleton variant="text" lines={4} />
    </article>
  );
}

export function ProfileSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('glass-panel space-y-6 rounded-2xl p-6', className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Skeleton variant="avatar" className="h-16 w-16" />
        <div className="space-y-2">
          <Skeleton variant="title" className="h-6 w-44" />
          <Skeleton variant="text" className="h-4 w-56" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Skeleton variant="text" className="h-3.5 w-24" />
          <Skeleton variant="rect" className="h-11 w-full rounded-xl" />
        </div>
        <div className="space-y-1.5">
          <Skeleton variant="text" className="h-3.5 w-24" />
          <Skeleton variant="rect" className="h-11 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
