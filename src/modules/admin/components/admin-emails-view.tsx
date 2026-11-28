'use client';

import { CheckCircle2, Mail, RefreshCw, RotateCcw, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable, type DataTableColumn } from '@/components/common/data-table';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { StatCardSkeleton } from '@/components/ui/skeleton';
import { useAdminEmailLogsQuery, useRetryEmailMutation } from '@/modules/admin/hooks';
import type { AdminEmailLogDTO } from '@/modules/admin/schema';

export function AdminEmailsView() {
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminEmailLogsQuery();
  const retryMutation = useRetryEmailMutation();
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const columns: DataTableColumn<AdminEmailLogDTO>[] = useMemo(
    () => [
      {
        id: 'recipient',
        header: 'Recipient & Subject',
        sortValue: (row) => row.to.toLowerCase(),
        accessor: (row) => (
          <div className="min-w-0">
            <p className="font-medium text-fg truncate max-w-xs">{row.subject}</p>
            <p className="text-xs text-fg-muted truncate">
              {row.to} · {row.template}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        sortValue: (row) => row.status,
        accessor: (row) => (
          <div>
            <span
              className={
                row.status === 'sent'
                  ? 'text-xs font-semibold text-gain'
                  : row.status === 'failed'
                    ? 'text-xs font-semibold text-loss'
                    : 'text-xs font-semibold text-amber-400'
              }
            >
              {row.status}
            </span>
            {row.errorMessage ? (
              <p className="text-[11px] text-loss/90 truncate max-w-[220px]" title={row.errorMessage}>
                {row.errorMessage}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'retries',
        header: 'Retries',
        align: 'right',
        sortValue: (row) => row.retryCount,
        accessor: (row) => <span className="text-xs tabular-nums">{row.retryCount}</span>,
      },
      {
        id: 'lastAttempt',
        header: 'Last Attempt',
        align: 'right',
        sortValue: (row) => new Date(row.lastAttemptAt).getTime(),
        accessor: (row) => (
          <span className="text-xs text-fg-muted tabular-nums">
            {new Date(row.lastAttemptAt).toLocaleString('en-IN')}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        hideOnMobileCard: true,
        accessor: (row) =>
          row.status === 'failed' ? (
            <Button
              size="sm"
              variant="secondary"
              loading={retryMutation.isPending && retryingId === row.id}
              disabled={retryMutation.isPending}
              onClick={async () => {
                setRetryingId(row.id);
                try {
                  await retryMutation.mutateAsync(row.id);
                } finally {
                  setRetryingId(null);
                }
              }}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Retry
            </Button>
          ) : (
            <span className="text-xs text-fg-muted">—</span>
          ),
      },
    ],
    [retryMutation, retryingId],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Email Logs"
        description="Audit outbound Nodemailer SMTP deliveries, diagnose failures, and trigger safe retries."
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Logged" value={data.stats.total} format="number" icon={<Mail className="h-4 w-4" />} />
          <StatCard label="Delivered" value={data.stats.sent} format="number" icon={<CheckCircle2 className="h-4 w-4" />} />
          <StatCard label="Failed" value={data.stats.failed} format="number" icon={<XCircle className="h-4 w-4" />} />
          <StatCard label="Retried" value={data.stats.retried} format="number" icon={<RotateCcw className="h-4 w-4" />} />
        </div>
      )}

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        rowKey={(row) => row.id}
        loading={isLoading}
        error={isError ? (error instanceof Error ? error.message : 'Unable to load email logs') : null}
        onRetry={() => void refetch()}
        searchPlaceholder="Search recipient, subject, or template..."
        searchPredicate={(row, q) =>
          row.to.toLowerCase().includes(q) ||
          row.subject.toLowerCase().includes(q) ||
          row.template.toLowerCase().includes(q)
        }
        filterOptions={[
          { value: 'all', label: 'All' },
          { value: 'sent', label: 'Sent' },
          { value: 'failed', label: 'Failed' },
          { value: 'retrying', label: 'Retrying' },
        ]}
        filterPredicate={(row, filter) => row.status === filter}
        emptyTitle="No email logs yet"
        emptyDescription="Transactional emails sent via Nodemailer will automatically appear here."
        mobileCardTitle={(row) => row.subject}
        mobileCardSubtitle={(row) => `${row.to} · ${row.status} · ${row.retryCount} retries`}
        mobileCardRight={(row) =>
          row.status === 'failed' ? (
            <Button
              size="sm"
              variant="secondary"
              loading={retryMutation.isPending && retryingId === row.id}
              onClick={async () => {
                setRetryingId(row.id);
                try {
                  await retryMutation.mutateAsync(row.id);
                } finally {
                  setRetryingId(null);
                }
              }}
            >
              Retry
            </Button>
          ) : null
        }
      />
    </div>
  );
}
