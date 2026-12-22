'use client';

import {
  AlertTriangle,
  Clock,
  History,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select, type SelectOption } from '@/components/ui/select';
import { StatCardSkeleton, TableSkeleton } from '@/components/ui/skeleton';
import {
  TRASH_ENTITIES,
  TRASH_ENTITY_META,
  TRASH_LIMITS,
  TRASH_RETENTION_DAYS,
  type TrashEntityType,
} from '@/constants/trash';
import { cn } from '@/lib/utils';
import { RecordHistoryDrawer } from '@/modules/activity/components';
import {
  useDeleteTrashForeverMutation,
  useRestoreTrashItemMutation,
  useTrashListQuery,
} from '@/modules/trash/hooks';
import type { TrashItemDTO } from '@/modules/trash/schema';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function TrashWorkspace() {
  const [page, setPage] = useState(1);
  const [entityFilter, setEntityFilter] = useState<string>('');
  const [searchInput, setSearchInput] = useState('');
  const [pendingDelete, setPendingDelete] = useState<TrashItemDTO | null>(null);
  const [restoringKey, setRestoringKey] = useState<string | null>(null);
  const [historyItem, setHistoryItem] = useState<TrashItemDTO | null>(null);

  const query = useTrashListQuery({
    page,
    limit: TRASH_LIMITS.DEFAULT_PAGE_SIZE,
    entity: (entityFilter || undefined) as TrashEntityType | undefined,
    search: searchInput.trim() || undefined,
  });

  const restoreMutation = useRestoreTrashItemMutation();
  const deleteForeverMutation = useDeleteTrashForeverMutation();

  const entityOptions = useMemo<SelectOption[]>(() => {
    const counts = query.data?.countsByEntity ?? {};
    return [
      { value: '', label: `All modules (${query.data?.totalDeleted ?? 0})` },
      ...TRASH_ENTITIES.map((ent) => {
        const count = counts[ent] ?? 0;
        return {
          value: ent,
          label: `${TRASH_ENTITY_META[ent].pluralLabel}${count > 0 ? ` (${count})` : ''}`,
        };
      }),
    ];
  }, [query.data?.countsByEntity, query.data?.totalDeleted]);

  const handleRestore = async (item: TrashItemDTO) => {
    const key = `${item.entity}:${item.id}`;
    setRestoringKey(key);
    try {
      await restoreMutation.mutateAsync({ entity: item.entity, id: item.id });
    } finally {
      setRestoringKey(null);
    }
  };

  const handleConfirmDeleteForever = async () => {
    if (!pendingDelete) return;
    await deleteForeverMutation.mutateAsync({
      entity: pendingDelete.entity,
      id: pendingDelete.id,
    });
    setPendingDelete(null);
  };

  const hasFilters = Boolean(entityFilter || searchInput);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trash & Recycle Bin"
        description={`Soft-deleted records across every FinFlow module are retained for ${TRASH_RETENTION_DAYS} days before automatic permanent purge. Restoring expenses, incomes, or transfers re-applies balances atomically.`}
      />

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Items in Trash"
            value={query.data?.totalDeleted ?? 0}
            format="number"
            subtitle="Recoverable across all modules"
            icon={<Trash2 className="h-4 w-4 text-fg-secondary" aria-hidden="true" />}
          />
          <StatCard
            label="Expiring Within 5 Days"
            value={query.data?.expiringSoonCount ?? 0}
            format="number"
            subtitle="Restore before auto-purge"
            icon={<AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />}
          />
          <StatCard
            label="Retention Window"
            value={query.data?.retentionDays ?? TRASH_RETENTION_DAYS}
            format="number"
            subtitle="Days before permanent cleanup"
            icon={<ShieldCheck className="h-4 w-4 text-gain" aria-hidden="true" />}
          />
        </div>
      )}

      {/* Filter Bar */}
      <Card padding="md">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_240px]">
          <Input
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search deleted expenses, accounts, loans, documents..."
            leftSlot={<Search className="h-4 w-4 text-fg-muted" aria-hidden="true" />}
          />
          <Select
            options={entityOptions}
            value={entityFilter}
            onChange={(e) => {
              setEntityFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter deleted items by module"
          />
        </div>
      </Card>

      {/* Trash List */}
      {query.isLoading ? (
        <TableSkeleton rows={6} />
      ) : query.isError ? (
        <ErrorState
          title="Could not load Trash"
          message={query.error?.message || 'Unable to fetch soft-deleted records.'}
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.items.length === 0 ? (
        <EmptyState
          illustration={hasFilters ? 'searchNotFound' : 'trashBin'}
          illustrationTone={hasFilters ? 'info' : 'loss'}
          title={hasFilters ? 'No matching items in Trash' : 'Trash is empty'}
          description={
            hasFilters
              ? 'Clear your search or module filter to inspect all deleted records.'
              : 'Deleted financial records stay safely recoverable here for 30 days.'
          }
          actionLabel={hasFilters ? 'Clear filters' : undefined}
          onAction={
            hasFilters
              ? () => {
                  setEntityFilter('');
                  setSearchInput('');
                  setPage(1);
                }
              : undefined
          }
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                  <th className="px-4 py-3">Record</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Deleted</th>
                  <th className="px-4 py-3">Auto-Purge</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {query.data.items.map((item) => {
                  const key = `${item.entity}:${item.id}`;
                  const isRestoring = restoringKey === key;
                  return (
                    <tr key={key} className="transition-colors hover:bg-surface-subtle/50">
                      <td className="max-w-[280px] px-4 py-3">
                        <p className="truncate font-medium text-fg">{item.title}</p>
                        <p className="truncate text-xs text-fg-muted">
                          {item.subtitle}
                          {item.affectsBalance ? ' · Re-applies balance on restore' : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium whitespace-nowrap text-fg-secondary">
                        {item.entityLabel}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {item.amountMinor !== null && item.currency ? (
                          <AmountText
                            minorUnits={item.amountMinor}
                            currency={item.currency}
                            kind={
                              item.entity === 'income'
                                ? 'income'
                                : item.entity === 'expense'
                                  ? 'expense'
                                  : 'neutral'
                            }
                            className="text-xs font-semibold tabular-nums"
                          />
                        ) : (
                          <span className="text-xs text-fg-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-fg-muted tabular-nums">
                        {formatShortDate(item.deletedAt)}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap tabular-nums">
                        <span
                          className={cn(
                            'font-medium',
                            item.isExpiringSoon ? 'text-warning' : 'text-fg-muted',
                          )}
                        >
                          {item.daysRemaining === 0
                            ? 'Purging soon'
                            : `${item.daysRemaining}d left`}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setHistoryItem(item)}
                            aria-label={`View history for ${item.title}`}
                          >
                            <History className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={isRestoring}
                            disabled={restoreMutation.isPending || deleteForeverMutation.isPending}
                            onClick={() => void handleRestore(item)}
                            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                          >
                            Restore
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={restoreMutation.isPending || deleteForeverMutation.isPending}
                            onClick={() => setPendingDelete(item)}
                            className="text-loss hover:bg-loss-soft"
                            aria-label={`Delete ${item.title} forever`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Rows */}
          <ul className="divide-y divide-line md:hidden">
            {query.data.items.map((item) => {
              const key = `${item.entity}:${item.id}`;
              const isRestoring = restoringKey === key;
              return (
                <li key={key} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-fg">{item.title}</p>
                      <p className="truncate text-xs text-fg-muted">
                        {item.entityLabel} · {item.subtitle}
                      </p>
                    </div>
                    {item.amountMinor !== null && item.currency ? (
                      <AmountText
                        minorUnits={item.amountMinor}
                        currency={item.currency}
                        kind={
                          item.entity === 'income'
                            ? 'income'
                            : item.entity === 'expense'
                              ? 'expense'
                              : 'neutral'
                        }
                        className="shrink-0 text-xs font-semibold tabular-nums"
                      />
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-fg-muted">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Deleted {formatShortDate(item.deletedAt)}
                    </span>
                    <span className={cn(item.isExpiringSoon ? 'font-medium text-warning' : '')}>
                      {item.daysRemaining === 0 ? 'Purging soon' : `${item.daysRemaining}d left`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={isRestoring}
                      disabled={restoreMutation.isPending || deleteForeverMutation.isPending}
                      onClick={() => void handleRestore(item)}
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                      className="flex-1"
                    >
                      Restore
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setHistoryItem(item)}
                      aria-label={`View history for ${item.title}`}
                    >
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPendingDelete(item)}
                      className="text-loss hover:bg-loss-soft"
                      aria-label={`Delete ${item.title} forever`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="border-t border-line px-4 py-3">
            <Pagination
              page={query.data.pagination.page}
              totalPages={query.data.pagination.totalPages}
              totalItems={query.data.pagination.total}
              pageSize={query.data.pagination.limit}
              onPageChange={setPage}
            />
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleConfirmDeleteForever}
        loading={deleteForeverMutation.isPending}
        variant="danger"
        title="Delete record permanently?"
        description={
          pendingDelete
            ? `"${pendingDelete.title}" (${pendingDelete.entityLabel}) will be permanently removed and can never be restored.`
            : ''
        }
        confirmLabel="Delete Forever"
      />

      <RecordHistoryDrawer
        open={Boolean(historyItem)}
        onClose={() => setHistoryItem(null)}
        entity={historyItem?.entity ?? null}
        entityId={historyItem?.id ?? null}
        title={historyItem?.title}
      />
    </div>
  );
}
