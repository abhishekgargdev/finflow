'use client';

import { FileSpreadsheet, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Pagination } from '@/components/ui/pagination';
import { TableSkeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useImportJobsQuery, useUndoImportJobMutation } from '../hooks';
import type { ImportJobDTO } from '../schema';

export function ImportHistoryPanel({ onStartImport }: { onStartImport?: () => void }) {
  const [page, setPage] = useState(1);
  const [undoTarget, setUndoTarget] = useState<ImportJobDTO | null>(null);

  const jobsQuery = useImportJobsQuery({ page, limit: 12 });
  const undoMutation = useUndoImportJobMutation();

  const handleConfirmUndo = async () => {
    if (!undoTarget) return;
    await undoMutation.mutateAsync(undoTarget.id);
    setUndoTarget(null);
  };

  if (jobsQuery.isLoading) {
    return <TableSkeleton rows={5} />;
  }

  if (jobsQuery.isError) {
    return (
      <ErrorState
        title="Could not load import history"
        message={jobsQuery.error instanceof Error ? jobsQuery.error.message : 'Please try again.'}
        onRetry={() => void jobsQuery.refetch()}
      />
    );
  }

  const jobs = jobsQuery.data?.items ?? [];
  const pagination = jobsQuery.data?.pagination;

  if (jobs.length === 0) {
    return (
      <Card>
        <CardContent className="py-12">
          <EmptyState
            illustration="documents"
            illustrationTone="accent"
            title="No imports recorded yet"
            description="Completed Excel, CSV, and JSON restore jobs will appear here with record counts and one-click atomic undo."
            actionLabel={onStartImport ? 'Start your first import' : undefined}
            onAction={onStartImport}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex-col items-stretch gap-1">
        <CardTitle>Import History</CardTitle>
        <CardDescription>
          Every spreadsheet import and JSON restore is audited. Undoing a job soft-deletes all
          records created by that job and reverses its account balance updates atomically.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {jobs.map((job) => {
            const statusTone =
              job.status === 'completed'
                ? 'text-gain'
                : job.status === 'partial'
                  ? 'text-warning'
                  : job.status === 'undone'
                    ? 'text-fg-muted'
                    : 'text-loss';

            return (
              <div
                key={job.id}
                className="flex flex-col justify-between gap-3 bg-surface p-4 transition-colors hover:bg-surface-subtle/50 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-subtle text-accent">
                    <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-fg">{job.fileName}</p>
                    <p className="mt-0.5 text-xs text-fg-muted tabular-nums">
                      <span className="capitalize">{job.targetType}</span>
                      {' · '}
                      <span className="uppercase">{job.fileType}</span>
                      {' · '}
                      <span className={cn('font-medium capitalize', statusTone)}>{job.status}</span>
                      {' · '}
                      <span>{new Date(job.createdAt).toLocaleString()}</span>
                    </p>
                    <p className="mt-1 text-xs text-fg-secondary tabular-nums">
                      {job.counts.imported} imported · {job.counts.overwritten} overwritten ·{' '}
                      {job.counts.skipped} skipped · {job.counts.failed} failed
                      {job.undoneAt
                        ? ` · Undone ${new Date(job.undoneAt).toLocaleDateString()}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!job.canUndo || undoMutation.isPending}
                    onClick={() => setUndoTarget(job)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    {job.status === 'undone' ? 'Undone' : 'Undo import'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        {pagination && pagination.totalPages > 1 ? (
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            pageSize={pagination.limit}
            onPageChange={setPage}
          />
        ) : null}
      </CardContent>

      <ConfirmDialog
        open={Boolean(undoTarget)}
        onClose={() => setUndoTarget(null)}
        onConfirm={handleConfirmUndo}
        loading={undoMutation.isPending}
        variant="danger"
        title="Undo this import job?"
        description={
          undoTarget
            ? `This will soft-delete ${undoTarget.recordCount} record(s) imported from "${undoTarget.fileName}" and reverse all account balance changes applied during that job.`
            : ''
        }
        confirmLabel="Undo Import"
      />
    </Card>
  );
}
