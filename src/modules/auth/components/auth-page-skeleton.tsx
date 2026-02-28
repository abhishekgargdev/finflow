import { FormSkeleton, Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export function AuthPageSkeleton({
  fields = 2,
  maxWidth = 'md',
}: {
  fields?: number;
  maxWidth?: 'md' | 'lg';
}) {
  return (
    <div className="min-h-dvh w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] bg-canvas">
      <div className="hidden lg:flex min-w-0 flex-col justify-between p-10 xl:p-14 bg-[#060b18] border-r border-slate-800/80">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <Skeleton className="h-6 w-28" />
          </div>
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="space-y-6 max-w-xl mx-auto w-full my-auto">
          <div className="space-y-3">
            <Skeleton className="h-10 w-5/6" />
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-4 w-4/5" />
          </div>
          <Skeleton className="h-36 w-full rounded-2xl" />
          <div className="grid grid-cols-12 gap-3">
            <Skeleton className="col-span-7 h-24 rounded-2xl" />
            <Skeleton className="col-span-5 h-24 rounded-2xl" />
          </div>
          <div className="space-y-3">
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        </div>
        <Skeleton className="h-4 w-72" />
      </div>

      <div className="flex flex-col min-h-dvh min-w-0 w-full">
        <div className="lg:hidden flex items-center justify-between px-4 sm:px-6 pt-4 pb-2 border-b border-line/60">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-9 w-9 rounded-xl" />
            <Skeleton className="h-5 w-28" />
          </div>
          <Skeleton className="h-11 w-11 rounded-xl" />
        </div>

        <div className="hidden lg:flex items-center justify-between px-8 xl:px-12 pt-6">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-11 w-11 rounded-xl" />
        </div>

        <div className="flex-1 flex items-center justify-center px-4 py-6 sm:px-8 lg:px-10">
          <div
            className={cn(
              'w-full min-w-0 mx-auto space-y-5',
              maxWidth === 'lg' ? 'max-w-lg' : 'max-w-md',
            )}
          >
            <Skeleton className="h-11 w-11 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-8 w-52" />
              <Skeleton className="h-4 w-72" />
            </div>
            <div className="glass-elevated rounded-2xl p-5 sm:p-7">
              <FormSkeleton fields={fields} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
