import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';

export default function ImportExportLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-11 w-96 max-w-full rounded-xl" />
      <TableSkeleton rows={6} />
    </div>
  );
}
