'use client';

import { Activity, Clock, History, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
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
  AUDIT_ACTION_META,
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  AUDIT_ENTITY_LABELS,
  AUDIT_LIMITS,
  type AuditAction,
  type AuditEntityType,
} from '@/constants/activity';
import { cn } from '@/lib/utils';
import { summarizeUserAgent } from '@/modules/activity/calculations';
import { useActivityListQuery } from '@/modules/activity/hooks';
import type { AuditLogDTO } from '@/modules/activity/schema';
import { RecordHistoryDrawer } from './record-history-drawer';

function formatEventTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ActivityWorkspace() {
  const [page, setPage] = useState(1);
  const [entityFilter, setEntityFilter] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('');
  const [searchInput, setSearchInput] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [historyTarget, setHistoryTarget] = useState<{
    entity: AuditEntityType;
    entityId: string;
    title: string;
  } | null>(null);

  const query = useActivityListQuery({
    page,
    limit: AUDIT_LIMITS.DEFAULT_PAGE_SIZE,
    entity: (entityFilter || undefined) as AuditEntityType | undefined,
    action: (actionFilter || undefined) as AuditAction | undefined,
    search: searchInput.trim() || undefined,
    from: fromDate || undefined,
    to: toDate || undefined,
  });

  const entityOptions = useMemo<SelectOption[]>(
    () => [
      { value: '', label: 'All modules' },
      ...AUDIT_ENTITIES.map((ent) => ({ value: ent, label: AUDIT_ENTITY_LABELS[ent] })),
    ],
    [],
  );

  const actionOptions = useMemo<SelectOption[]>(
    () => [
      { value: '', label: 'All actions' },
      ...AUDIT_ACTIONS.map((act) => ({ value: act, label: AUDIT_ACTION_META[act].label })),
    ],
    [],
  );

  const hasActiveFilters = Boolean(
    entityFilter || actionFilter || searchInput || fromDate || toDate,
  );

  const handleResetFilters = () => {
    setEntityFilter('');
    setActionFilter('');
    setSearchInput('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const openHistory = (row: AuditLogDTO) => {
    setHistoryTarget({
      entity: row.entity,
      entityId: row.entityId,
      title: row.entityLabel,
    });
  };

  const summary = query.data?.summary;
  const mutationCount =
    (summary?.byAction.create ?? 0) +
    (summary?.byAction.update ?? 0) +
    (summary?.byAction.delete ?? 0) +
    (summary?.byAction.restore ?? 0);
  const securityAndTransferCount =
    (summary?.byAction.login ?? 0) +
    (summary?.byAction.import ?? 0) +
    (summary?.byAction.export ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity Log"
        description="Tamper-resistant audit trail of every financial change, restore, import, export, and sign-in."
      />

      {/* KPI Overview */}
      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Total Logged Events"
            value={summary?.totalEvents ?? 0}
            format="number"
            subtitle="Scoped strictly to your account"
            icon={<Activity className="h-4 w-4 text-accent" aria-hidden="true" />}
          />
          <StatCard
            label="Record Changes"
            value={mutationCount}
            format="number"
            subtitle="Creates, edits, deletes & restores"
            icon={<History className="h-4 w-4 text-gain" aria-hidden="true" />}
          />
          <StatCard
            label="Sign-Ins & Data Transfers"
            value={securityAndTransferCount}
            format="number"
            subtitle="Logins, imports & exports"
            icon={<ShieldCheck className="h-4 w-4 text-info" aria-hidden="true" />}
          />
        </div>
      )}

      {/* Filter Bar */}
      <Card padding="md" className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <div className="lg:col-span-2">
            <Input
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder="Search record name, ID, or changed field..."
              leftSlot={<Search className="h-4 w-4 text-fg-muted" aria-hidden="true" />}
            />
          </div>
          <Select
            options={entityOptions}
            value={entityFilter}
            onChange={(e) => {
              setEntityFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by module"
          />
          <Select
            options={actionOptions}
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by action"
          />
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              aria-label="From date"
            />
            <Input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              aria-label="To date"
            />
          </div>
        </div>
        {hasActiveFilters ? (
          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Reset filters
            </Button>
          </div>
        ) : null}
      </Card>

      {/* Main List */}
      {query.isLoading ? (
        <TableSkeleton rows={6} />
      ) : query.isError ? (
        <ErrorState
          title="Unable to load activity log"
          message={query.error?.message || 'Please check your connection and try again.'}
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.items.length === 0 ? (
        <EmptyState
          illustration={hasActiveFilters ? 'searchNotFound' : 'activityLog'}
          illustrationTone="info"
          title={hasActiveFilters ? 'No matching activity events' : 'No activity recorded yet'}
          description={
            hasActiveFilters
              ? 'Try widening your date range or clearing the module and action filters.'
              : 'As you add transactions, update assets, sign in, or restore items, a detailed audit trail appears here.'
          }
          actionLabel={hasActiveFilters ? 'Clear filters' : undefined}
          onAction={hasActiveFilters ? handleResetFilters : undefined}
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Record</th>
                  <th className="px-4 py-3">Changes</th>
                  <th className="px-4 py-3">Device & IP Hash</th>
                  <th className="px-4 py-3 text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {query.data.items.map((row) => {
                  const meta = AUDIT_ACTION_META[row.action];
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-surface-subtle/50">
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-fg-muted tabular-nums">
                        {formatEventTime(row.createdAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={cn('text-xs font-semibold', meta.toneClass)}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="max-w-[260px] min-w-0 px-4 py-3">
                        <p className="truncate font-medium text-fg">{row.entityLabel}</p>
                        <p className="truncate text-xs text-fg-muted">
                          {AUDIT_ENTITY_LABELS[row.entity]} · #{row.entityId.slice(-6)}
                        </p>
                      </td>
                      <td className="max-w-[260px] px-4 py-3 text-xs text-fg-secondary">
                        {row.changes.length > 0 ? (
                          <span className="block truncate">
                            {row.changes
                              .slice(0, 3)
                              .map((c) => c.label)
                              .join(', ')}
                            {row.changes.length > 3 ? ` +${row.changes.length - 3} more` : ''}
                          </span>
                        ) : (
                          <span className="text-fg-muted">Metadata event</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-fg-muted">
                        <p>{summarizeUserAgent(row.userAgent)}</p>
                        <p className="font-mono text-[11px]">IP #{row.ipHash.slice(0, 8)}</p>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openHistory(row)}
                          leftIcon={<History className="h-3.5 w-3.5" />}
                        >
                          History
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Rows */}
          <ul className="divide-y divide-line md:hidden">
            {query.data.items.map((row) => {
              const meta = AUDIT_ACTION_META[row.action];
              return (
                <li key={row.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-fg">{row.entityLabel}</p>
                      <p className="text-xs text-fg-muted">
                        <span className={cn('font-semibold', meta.toneClass)}>{meta.label}</span>
                        {' · '}
                        {AUDIT_ENTITY_LABELS[row.entity]}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openHistory(row)}
                      leftIcon={<History className="h-3.5 w-3.5" />}
                    >
                      History
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatEventTime(row.createdAt)}
                    </span>
                    <span className="font-mono">IP #{row.ipHash.slice(0, 8)}</span>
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

      <RecordHistoryDrawer
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        entity={historyTarget?.entity ?? null}
        entityId={historyTarget?.entityId ?? null}
        title={historyTarget?.title}
      />
    </div>
  );
}
