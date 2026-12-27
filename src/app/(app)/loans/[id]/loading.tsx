import { Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';

export default function LoanDetailLoading() {
  return (
    <div className="space-y-6 pb-8">
      <Skeleton className="h-4 w-44 rounded-lg" />
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56 rounded-xl" />
          <Skeleton className="h-4 w-72 max-w-full rounded-lg" />
        </div>
        <Skeleton className="h-10 w-48 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <StatCardSkeleton key={idx} />
        ))}
      </div>

      <Skeleton className="h-28 rounded-2xl" />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Skeleton className="h-80 rounded-2xl xl:col-span-5" />
        <Skeleton className="h-80 rounded-2xl xl:col-span-7" />
      </div>
    </div>
  );
}
