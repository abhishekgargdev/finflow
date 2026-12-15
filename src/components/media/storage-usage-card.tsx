'use client';

import { AlertTriangle, HardDrive } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useMediaUsageQuery } from '@/modules/media/hooks';
import type { MediaUsageDTO } from '@/modules/media/schema';

export interface StorageUsageCardProps {
  usage?: MediaUsageDTO | null;
  loading?: boolean;
  title?: string;
  description?: string;
  showBreakdown?: boolean;
  className?: string;
}

function formatStorageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const KIND_LABELS: Record<string, string> = {
  avatar: 'Avatars',
  receipt: 'Receipts',
  document: 'Vault Docs',
  blog_cover: 'Blog Covers',
  og_image: 'OG Images',
  import_file: 'Temp Imports',
};

export function StorageUsageCard(props: StorageUsageCardProps) {
  if (props.usage !== undefined) {
    return <StorageUsageCardView {...props} usage={props.usage} loading={props.loading} />;
  }
  return <ConnectedStorageUsageCard {...props} />;
}

function ConnectedStorageUsageCard(props: StorageUsageCardProps) {
  const query = useMediaUsageQuery(true);
  return (
    <StorageUsageCardView
      {...props}
      usage={query.data ?? null}
      loading={props.loading ?? query.isLoading}
    />
  );
}

function StorageUsageCardView({
  usage,
  loading: isLoading = false,
  title = 'Media Storage Usage',
  description = 'Unified Cloudinary & workspace asset quota across receipts, documents, and avatars.',
  showBreakdown = true,
  className,
}: StorageUsageCardProps) {
  if (isLoading) {
    return (
      <Card className={cn('p-5 space-y-3', className)}>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3 w-64" />
        <Skeleton className="h-2.5 w-full rounded-full" />
      </Card>
    );
  }

  if (!usage) {
    return null;
  }

  const clampedPct = Math.min(100, Math.max(0, usage.usagePct));

  return (
    <Card className={cn('p-5 space-y-4', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-fg">{title}</h3>
          </div>
          <p className="text-xs text-fg-muted">{description}</p>
        </div>

        <div className="text-right shrink-0">
          <p className="text-sm font-semibold text-fg tabular-nums">
            {formatStorageBytes(usage.planUsedBytes)}
          </p>
          <p className="text-[11px] text-fg-muted tabular-nums">
            of {formatStorageBytes(usage.planLimitBytes)} ({usage.usagePct.toFixed(1)}%)
          </p>
        </div>
      </div>

      <div
        role="progressbar"
        aria-valuenow={Math.round(clampedPct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Storage quota usage percentage"
        className="h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle"
      >
        <div
          className={cn(
            'h-full rounded-full transition-all duration-300',
            usage.isNearLimit ? 'bg-amber-500' : 'bg-accent',
          )}
          style={{ width: `${clampedPct}%` }}
        />
      </div>

      {usage.isNearLimit ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-300"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" aria-hidden="true" />
          <span>
            Storage usage has reached {usage.usagePct.toFixed(1)}% (warning threshold{' '}
            {usage.warningThresholdPct}%). Remove unneeded receipts or vault files to free quota.
          </span>
        </div>
      ) : null}

      {showBreakdown && usage.breakdown.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
          {usage.breakdown.map((item) => (
            <div
              key={item.kind}
              className="rounded-xl border border-line bg-surface-subtle/40 px-3 py-2"
            >
              <p className="text-[11px] text-fg-muted">
                {KIND_LABELS[item.kind] ?? item.kind}
              </p>
              <p className="text-xs font-medium text-fg tabular-nums mt-0.5">
                {item.count} files • {formatStorageBytes(item.bytes)}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
