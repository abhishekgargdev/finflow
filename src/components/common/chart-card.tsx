'use client';

import type { ReactNode } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartSkeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export interface ChartCardProps {
  title: string;
  description?: string;
  action?: ReactNode;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyMessage?: string;
  children: ReactNode;
  className?: string;
  heightClass?: string;
}

export function ChartCard({
  title,
  description,
  action,
  loading = false,
  error = null,
  onRetry,
  isEmpty = false,
  emptyMessage = 'No data available for the selected period.',
  children,
  className,
  heightClass = 'h-64',
}: ChartCardProps) {
  if (loading) {
    return <ChartSkeleton heightClass={heightClass} />;
  }

  return (
    <Card variant="glass" padding="md" className={cn('flex flex-col', className)}>
      <CardHeader className="mb-4">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </CardHeader>

      <CardContent className="flex-1">
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : isEmpty ? (
          <EmptyState
            illustration="insightsChart"
            illustrationTone="info"
            title="No chart data yet"
            description={emptyMessage}
            className="py-10"
          />
        ) : (
          <div className={cn('w-full', heightClass)}>{children}</div>
        )}
      </CardContent>
    </Card>
  );
}
