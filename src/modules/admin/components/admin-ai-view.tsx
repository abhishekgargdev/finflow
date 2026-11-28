'use client';

import { AlertTriangle, Cpu, DollarSign, KeyRound, RefreshCw } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useMemo } from 'react';
import { ChartCard } from '@/components/common/chart-card';
import { DataTable, type DataTableColumn } from '@/components/common/data-table';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChartSkeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { useAdminAiUsageQuery } from '@/modules/admin/hooks';
import type { AdminAiUserUsageDTO } from '@/modules/admin/schema';

const ProviderCallsChart = dynamic(
  () => import('./admin-ai-charts').then((m) => m.ProviderCallsChart),
  { ssr: false, loading: () => <ChartSkeleton heightClass="h-64" /> },
);

export function AdminAiView() {
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminAiUsageQuery();

  const userColumns: DataTableColumn<AdminAiUserUsageDTO>[] = useMemo(
    () => [
      {
        id: 'user',
        header: 'User',
        sortValue: (row) => row.userName.toLowerCase(),
        accessor: (row) => (
          <div>
            <p className="font-medium text-fg">{row.userName}</p>
            <p className="text-xs text-fg-muted">{row.userEmail}</p>
          </div>
        ),
      },
      {
        id: 'calls',
        header: 'Calls (Month)',
        align: 'right',
        sortValue: (row) => row.callsThisMonth,
        accessor: (row) => <span className="font-medium tabular-nums">{row.callsThisMonth}</span>,
      },
      {
        id: 'failures',
        header: 'Failures',
        align: 'right',
        sortValue: (row) => row.failuresThisMonth,
        accessor: (row) => (
          <span className={row.failuresThisMonth > 0 ? 'text-loss tabular-nums' : 'text-fg-muted tabular-nums'}>
            {row.failuresThisMonth}
          </span>
        ),
      },
      {
        id: 'cost',
        header: 'Est. Cost (USD)',
        align: 'right',
        sortValue: (row) => row.estimatedCostUsd,
        accessor: (row) => (
          <span className="tabular-nums text-fg-secondary">${row.estimatedCostUsd.toFixed(4)}</span>
        ),
      },
      {
        id: 'lastUsed',
        header: 'Last Used',
        align: 'right',
        sortValue: (row) => (row.lastUsedAt ? new Date(row.lastUsedAt).getTime() : 0),
        accessor: (row) => (
          <span className="text-xs text-fg-muted tabular-nums">
            {row.lastUsedAt ? new Date(row.lastUsedAt).toLocaleString('en-IN') : '—'}
          </span>
        ),
      },
    ],
    [],
  );

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="AI Usage & Key Health" description="Provider call metrics and Gemini key rotation status." />
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load AI usage metrics.'}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Usage & Key Health"
        description={
          data
            ? `Billing window ${data.month} · PII-free call telemetry across Gemini, Grok, and NVIDIA NIM.`
            : 'Provider call metrics, Gemini key cooldowns from Redis, and per-user monthly usage.'
        }
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={isFetching}
            onClick={() => void refetch()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      {isLoading || !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total AI Calls"
              value={data.totals.totalCalls}
              format="number"
              subtitle={`${data.totals.cachedCalls} served from Redis cache`}
              icon={<Cpu className="h-4 w-4" />}
            />
            <StatCard
              label="Healthy Gemini Keys"
              value={data.totals.healthyGeminiKeys}
              format="number"
              subtitle={`of ${data.totals.totalGeminiKeys} configured keys`}
              icon={<KeyRound className="h-4 w-4" />}
            />
            <StatCard
              label="Failure Rate"
              value={data.totals.failureRatePercent}
              format="percent"
              subtitle={`${data.totals.failedCalls} failed calls this month`}
              icon={<AlertTriangle className="h-4 w-4" />}
            />
            <Card variant="glass" padding="md" className="flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-fg-muted">Estimated Monthly Cost</span>
                <span className="h-9 w-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <DollarSign className="h-4 w-4" />
                </span>
              </div>
              <div className="text-2xl sm:text-[26px] font-semibold tracking-tight text-fg tabular-nums">
                ${data.totals.estimatedCostUsd.toFixed(4)}
              </div>
              <p className="text-xs text-fg-muted">Estimated USD across non-cached calls</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard
              title="Calls per Provider"
              description="Live invocations, cache hits, and failures by AI provider"
              heightClass="h-64"
              isEmpty={data.totals.totalCalls === 0}
              emptyMessage="No AI invocations recorded yet this month."
            >
              <ProviderCallsChart data={data.providers} />
            </ChartCard>

            <Card variant="glass" padding="md" className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-fg">Gemini Rotating Key Pool (6 Slots)</h2>
                <p className="text-xs text-fg-muted mt-0.5">
                  Real-time cooldown TTLs queried directly from Upstash Redis
                </p>
              </div>
              <div className="divide-y divide-line rounded-xl border border-line">
                {data.geminiKeys.map((key) => (
                  <div key={key.keyIndex} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div>
                      <p className="font-medium text-fg">{key.label}</p>
                      <p className="text-fg-muted tabular-nums">
                        {key.recentCalls} calls · {key.recentFailures} failures
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <span
                        className={
                          key.status === 'healthy'
                            ? 'font-semibold text-gain'
                            : key.status === 'cooldown'
                              ? 'font-semibold text-amber-400'
                              : 'text-fg-muted'
                        }
                      >
                        {key.status === 'healthy'
                          ? 'Healthy'
                          : key.status === 'cooldown'
                            ? `Cooldown (${key.cooldownTtlSeconds}s)`
                            : 'Unconfigured'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-fg">Per-User Monthly AI Usage</h2>
            <DataTable
              data={data.perUserUsage}
              columns={userColumns}
              rowKey={(row) => row.userId}
              searchPlaceholder="Search by user name or email..."
              searchPredicate={(row, q) =>
                row.userName.toLowerCase().includes(q) || row.userEmail.toLowerCase().includes(q)
              }
              emptyTitle="No AI usage yet"
              emptyDescription="Per-user usage will appear here as soon as members query AI Advisor or smart suggestions."
              mobileCardTitle={(row) => row.userName}
              mobileCardSubtitle={(row) => `${row.userEmail} · ${row.failuresThisMonth} failures`}
              mobileCardRight={(row) => (
                <span className="text-sm font-semibold tabular-nums">{row.callsThisMonth} calls</span>
              )}
            />
          </div>
        </>
      )}
    </div>
  );
}
