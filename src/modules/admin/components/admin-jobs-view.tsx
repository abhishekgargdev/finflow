'use client';

import { CheckCircle2, Clock, Play, RefreshCw, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable, type DataTableColumn } from '@/components/common/data-table';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { StatCardSkeleton } from '@/components/ui/skeleton';
import { useAdminJobsQuery, useTriggerCronJobMutation } from '@/modules/admin/hooks';
import type { AdminCronJobStatusDTO, AdminCronRunDTO } from '@/modules/admin/schema';

function formatTime(iso: string | null): string {
  if (!iso) return 'Never run';
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminJobsView() {
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminJobsQuery();
  const triggerMutation = useTriggerCronJobMutation();
  const [runningKey, setRunningKey] = useState<string | null>(null);

  const jobColumns: DataTableColumn<AdminCronJobStatusDTO>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Job',
        sortValue: (row) => row.name,
        accessor: (row) => (
          <div>
            <p className="font-medium text-fg">{row.name}</p>
            <p className="text-xs text-fg-muted">{row.description}</p>
          </div>
        ),
      },
      {
        id: 'schedule',
        header: 'Cron Schedule',
        accessor: (row) => (
          <code className="text-xs font-mono text-fg-secondary">{row.schedule}</code>
        ),
      },
      {
        id: 'status',
        header: 'Last Status',
        sortValue: (row) => row.lastStatus,
        accessor: (row) => (
          <span
            className={
              row.lastStatus === 'success'
                ? 'text-xs font-semibold text-gain'
                : row.lastStatus === 'failed'
                  ? 'text-xs font-semibold text-loss'
                  : 'text-xs text-fg-muted'
            }
          >
            {row.lastStatus === 'never' ? 'Never run' : row.lastStatus}
          </span>
        ),
      },
      {
        id: 'lastRun',
        header: 'Last Run',
        sortValue: (row) => (row.lastRunAt ? new Date(row.lastRunAt).getTime() : 0),
        accessor: (row) => (
          <div className="text-xs tabular-nums">
            <p className="text-fg-secondary">{formatTime(row.lastRunAt)}</p>
            {row.lastDurationMs !== null ? (
              <p className="text-fg-muted">{row.lastDurationMs} ms · {row.lastTrigger}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'action',
        header: 'Trigger',
        align: 'right',
        hideOnMobileCard: true,
        accessor: (row) => (
          <Button
            size="sm"
            variant="secondary"
            loading={triggerMutation.isPending && runningKey === row.key}
            disabled={triggerMutation.isPending}
            onClick={async () => {
              setRunningKey(row.key);
              try {
                await triggerMutation.mutateAsync(row.key);
              } finally {
                setRunningKey(null);
              }
            }}
            leftIcon={<Play className="h-3.5 w-3.5" />}
          >
            Run Now
          </Button>
        ),
      },
    ],
    [runningKey, triggerMutation],
  );

  const runColumns: DataTableColumn<AdminCronRunDTO>[] = useMemo(
    () => [
      {
        id: 'jobName',
        header: 'Job',
        sortValue: (row) => row.jobName,
        accessor: (row) => (
          <div>
            <p className="font-medium text-fg">{row.jobName}</p>
            <p className="text-xs text-fg-muted">{row.trigger} trigger</p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Outcome',
        accessor: (row) => (
          <span
            className={
              row.status === 'success'
                ? 'text-xs font-semibold text-gain'
                : row.status === 'failed'
                  ? 'text-xs font-semibold text-loss'
                  : 'text-xs text-fg-muted'
            }
          >
            {row.status}
          </span>
        ),
      },
      {
        id: 'duration',
        header: 'Duration',
        align: 'right',
        sortValue: (row) => row.durationMs,
        accessor: (row) => <span className="text-xs tabular-nums">{row.durationMs} ms</span>,
      },
      {
        id: 'summary',
        header: 'Summary / Error',
        accessor: (row) => (
          <p className="text-xs text-fg-secondary max-w-md truncate" title={row.errorMessage ?? row.summary ?? ''}>
            {row.errorMessage ?? row.summary ?? '—'}
          </p>
        ),
      },
      {
        id: 'startedAt',
        header: 'Started',
        align: 'right',
        sortValue: (row) => new Date(row.startedAt).getTime(),
        accessor: (row) => (
          <span className="text-xs text-fg-muted tabular-nums">{formatTime(row.startedAt)}</span>
        ),
      },
    ],
    [],
  );

  const jobs = data?.jobs ?? [];
  const succeededCount = jobs.filter((j) => j.lastStatus === 'success').length;
  const failedCount = jobs.filter((j) => j.lastStatus === 'failed').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jobs & Crons"
        description="Inspect scheduled Vercel cron jobs, view run durations and summaries, or trigger an allowlisted job manually."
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
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label="Registered Crons"
            value={jobs.length}
            format="number"
            subtitle="Allowlisted services from vercel.json"
            icon={<Clock className="h-4 w-4" />}
          />
          <StatCard
            label="Last Run Succeeded"
            value={succeededCount}
            format="number"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
          <StatCard
            label="Last Run Failed"
            value={failedCount}
            format="number"
            icon={<XCircle className="h-4 w-4" />}
          />
        </div>
      )}

      <DataTable
        data={jobs}
        columns={jobColumns}
        rowKey={(row) => row.key}
        loading={isLoading}
        error={isError ? (error instanceof Error ? error.message : 'Unable to load cron jobs') : null}
        onRetry={() => void refetch()}
        initialPageSize={15}
        searchPlaceholder="Search jobs by name or path..."
        searchPredicate={(row, q) =>
          row.name.toLowerCase().includes(q) ||
          row.path.toLowerCase().includes(q) ||
          row.description.toLowerCase().includes(q)
        }
        mobileCardTitle={(row) => row.name}
        mobileCardSubtitle={(row) => `${row.schedule} · ${row.lastStatus}`}
        mobileCardRight={(row) => (
          <Button
            size="sm"
            variant="secondary"
            loading={triggerMutation.isPending && runningKey === row.key}
            disabled={triggerMutation.isPending}
            onClick={async () => {
              setRunningKey(row.key);
              try {
                await triggerMutation.mutateAsync(row.key);
              } finally {
                setRunningKey(null);
              }
            }}
          >
            Run
          </Button>
        )}
      />

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-fg">Recent Execution History</h2>
        <DataTable
          data={data?.recentRuns ?? []}
          columns={runColumns}
          rowKey={(row) => row.id}
          loading={isLoading}
          initialPageSize={10}
          emptyTitle="No cron runs recorded yet"
          emptyDescription="Trigger any job above or wait for the next scheduled Vercel cron invocation."
          mobileCardTitle={(row) => row.jobName}
          mobileCardSubtitle={(row) => `${row.status} · ${row.durationMs} ms · ${row.trigger}`}
        />
      </div>
    </div>
  );
}
