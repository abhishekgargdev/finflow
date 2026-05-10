import { Skeleton } from '@/components/ui/skeleton';

export default function GroupDetailLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-11 w-96 max-w-full rounded-xl" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Skeleton className="lg:col-span-7 h-80 rounded-2xl" />
        <Skeleton className="lg:col-span-5 h-80 rounded-2xl" />
      </div>
    </div>
  );
}
