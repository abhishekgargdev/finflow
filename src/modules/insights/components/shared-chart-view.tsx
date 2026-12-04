'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Download, Lock } from 'lucide-react';
import { useRef } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { ChartCardSkeleton } from '@/components/skeletons';
import { Button } from '@/components/ui/button';
import { CHART_TYPE_REGISTRY, DATA_SOURCE_REGISTRY } from '@/constants/insights';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { ChartRenderer, downloadChartPng } from '@/modules/insights/components/charts';
import type { ChartDefinitionDTO, ChartQueryResultDTO } from '@/modules/insights/schema';

interface SharedChartPayload {
  chart: ChartDefinitionDTO;
  result: ChartQueryResultDTO;
  expiresAt: string;
}

/**
 * Public read-only shared chart viewer backed by an expiring signed share token.
 */
export function SharedChartView({ token }: { token: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const query = useQuery({
    queryKey: ['insights', 'share', token],
    queryFn: async () => {
      const res = await http.get<SharedChartPayload>(`${API_ROUTES.INSIGHTS_SHARE}/${token}`);
      return res.data;
    },
    retry: false,
  });

  return (
    <div className="min-h-screen bg-bg text-fg py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-accent text-bg font-bold inline-flex items-center justify-center text-sm">
              FF
            </span>
            <div>
              <p className="text-sm font-semibold text-fg">FinFlow Insights Studio</p>
              <p className="text-xs text-fg-muted inline-flex items-center gap-1">
                <Lock className="h-3 w-3" />
                Read-only shared snapshot
              </p>
            </div>
          </div>
          <Link href={ROUTES.HOME}>
            <Button variant="secondary" size="sm">
              Explore FinFlow
            </Button>
          </Link>
        </header>

        {query.isPending ? (
          <ChartCardSkeleton className="h-[460px]" />
        ) : query.isError || !query.data ? (
          <ErrorState
            title="This shared chart link is invalid or expired"
            message="Ask the owner to generate a fresh expiring share link from Insights Studio."
          />
        ) : (
          <section className="glass-panel rounded-2xl border border-line p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-xl font-semibold text-fg">{query.data.chart.name}</h1>
                <p className="text-xs text-fg-muted mt-1">
                  {DATA_SOURCE_REGISTRY[query.data.chart.source].label} ·{' '}
                  {CHART_TYPE_REGISTRY[query.data.chart.chartType].label} ·{' '}
                  {query.data.result.period.label}
                </p>
                {query.data.chart.description ? (
                  <p className="text-sm text-fg-secondary mt-2">{query.data.chart.description}</p>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-fg-muted inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Expires {query.data.expiresAt.slice(0, 10)}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void downloadChartPng(containerRef.current, query.data.chart.name)
                  }
                >
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  PNG
                </Button>
              </div>
            </div>

            <div
              ref={containerRef}
              className="rounded-xl border border-line bg-surface-subtle/30 p-4"
            >
              <ChartRenderer
                result={query.data.result}
                options={query.data.chart.options}
                heightClass="h-[400px]"
              />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
