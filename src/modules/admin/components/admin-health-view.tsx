'use client';

import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Mail,
  RefreshCw,
  Server,
  XCircle,
  Zap,
} from 'lucide-react';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { useAdminSystemHealthQuery } from '@/modules/admin/hooks';
import type { ServiceHealthCheckDTO } from '@/modules/admin/schema';

function serviceIcon(service: ServiceHealthCheckDTO['service']) {
  switch (service) {
    case 'mongodb':
      return <Database className="h-4 w-4" />;
    case 'redis':
      return <Zap className="h-4 w-4" />;
    case 'smtp':
      return <Mail className="h-4 w-4" />;
    default:
      return <Cpu className="h-4 w-4" />;
  }
}

function statusClass(status: ServiceHealthCheckDTO['status']): string {
  if (status === 'healthy') return 'text-gain';
  if (status === 'degraded') return 'text-amber-400';
  if (status === 'down') return 'text-loss';
  return 'text-fg-muted';
}

export function AdminHealthView() {
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminSystemHealthQuery();

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="System Health" description="Live infrastructure dependency pings." />
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to run health checks.'}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const healthyCount = data?.checks.filter((c) => c.status === 'healthy').length ?? 0;
  const downCount = data?.checks.filter((c) => c.status === 'down').length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health"
        description="On-demand connectivity and latency pings for MongoDB, Upstash Redis, SMTP, and AI providers."
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={isFetching}
            onClick={() => void refetch()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Re-run Pings
          </Button>
        }
      />

      {isLoading || !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card variant="glass" padding="md" className="flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-fg-muted">Overall Status</span>
                <span className="h-9 w-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center">
                  <Activity className="h-4 w-4" />
                </span>
              </div>
              <p className={`text-2xl font-semibold capitalize ${statusClass(data.overall)}`}>
                {data.overall}
              </p>
              <p className="text-xs text-fg-muted tabular-nums">
                Node {data.nodeVersion} · Uptime {Math.floor(data.uptimeSeconds / 60)}m
              </p>
            </Card>
            <StatCard
              label="Healthy Services"
              value={healthyCount}
              format="number"
              subtitle={`out of ${data.checks.length} dependencies`}
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
            <StatCard
              label="Services Down"
              value={downCount}
              format="number"
              subtitle={`Checked ${new Date(data.checkedAt).toLocaleTimeString('en-IN')}`}
              icon={downCount > 0 ? <XCircle className="h-4 w-4" /> : <Server className="h-4 w-4" />}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.checks.map((check) => (
              <Card key={check.service} variant="glass" padding="md" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-9 w-9 rounded-xl bg-surface-subtle text-fg-secondary flex items-center justify-center shrink-0">
                      {serviceIcon(check.service)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-fg truncate">{check.label}</p>
                      <p className={`text-xs font-medium capitalize ${statusClass(check.status)}`}>
                        {check.status}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-fg-muted tabular-nums shrink-0">
                    {check.latencyMs !== null ? `${check.latencyMs} ms` : '—'}
                  </span>
                </div>
                <p className="text-xs text-fg-secondary leading-relaxed">{check.detail}</p>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
