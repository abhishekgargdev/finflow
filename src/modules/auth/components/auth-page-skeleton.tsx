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
    <div className="grid min-h-dvh w-full grid-cols-1 bg-canvas lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="hidden min-w-0 flex-col justify-between border-r border-slate-800/80 bg-[#060b18] p-10 lg:flex xl:p-14">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <Skeleton className="h-6 w-28" />
          </div>
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="mx-auto my-auto w-full max-w-xl space-y-6">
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
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>

      <div className="flex min-h-dvh w-full min-w-0 flex-col">
        <div className="flex items-center justify-between border-b border-line/60 px-4 pt-4 pb-2 sm:px-6 lg:hidden">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-9 w-9 rounded-xl" />
            <Skeleton className="h-5 w-28" />
          </div>
          <Skeleton className="h-11 w-11 rounded-xl" />
        </div>

        <div className="hidden items-center justify-between px-8 pt-6 lg:flex xl:px-12">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-11 w-11 rounded-xl" />
        </div>

        <div className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8 lg:px-10">
          <div
            className={cn(
              'mx-auto w-full min-w-0 space-y-5',
              maxWidth === 'lg' ? 'max-w-lg' : 'max-w-md',
            )}
          >
            <Skeleton className="h-11 w-11 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-8 w-52" />
              <Skeleton className="h-4 w-72 max-w-full" />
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
