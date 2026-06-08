'use client';

import { ExternalLink } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useInvestmentNewsQuery } from '@/modules/investments/hooks';
import { NEWS_SENTIMENT_META } from '@/modules/investments/schema';

interface MarketNewsPanelProps {
  symbol?: string;
  limit?: number;
}

export function MarketNewsPanel({ symbol, limit = 12 }: MarketNewsPanelProps) {
  const { data: items, isLoading, isError, error, refetch } = useInvestmentNewsQuery(symbol, limit);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }

  if (isError) {
    return <ErrorState message={error.message} onRetry={() => void refetch()} />;
  }

  if (!items || items.length === 0) {
    return (
      <EmptyState
        illustration="reports"
        illustrationTone="info"
        title="No recent headlines available"
        description="Market headlines for your held symbols will appear here once market feeds respond."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {items.map((item) => {
        const meta = NEWS_SENTIMENT_META[item.sentiment];
        const dateLabel = new Date(item.publishedAt).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
        });

        return (
          <Card key={item.id} className="p-4 flex flex-col justify-between gap-2.5">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-start justify-between gap-2 text-sm font-medium text-fg hover:text-accent transition-colors leading-snug"
            >
              <span>{item.title}</span>
              <ExternalLink
                className="h-3.5 w-3.5 shrink-0 mt-0.5 text-fg-muted group-hover:text-accent"
                aria-hidden="true"
              />
            </a>
            <div className="flex items-center gap-2 text-xs text-fg-muted">
              <span className="font-mono font-medium text-fg">{item.symbol}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{item.source}</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">{dateLabel}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium whitespace-nowrap ${meta.textClass}`}>
                {meta.label}
              </span>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
