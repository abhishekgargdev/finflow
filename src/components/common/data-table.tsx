'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import type { IllustrationKey } from '@/components/illustrations';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { TableSkeleton } from '@/components/ui/skeleton';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/lib/utils';

export interface DataTableColumn<T> {
  id: string;
  header: string;
  accessor: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'right';
  defaultVisible?: boolean;
  hideOnMobileCard?: boolean;
  className?: string;
}

export interface DataTableFilterOption {
  value: string;
  label: string;
}

export interface DataTableProps<T> {
  data: readonly T[];
  columns: readonly DataTableColumn<T>[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  searchPlaceholder?: string;
  searchPredicate?: (row: T, query: string) => boolean;
  filterOptions?: readonly DataTableFilterOption[];
  filterPredicate?: (row: T, filterValue: string) => boolean;
  initialPageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIllustration?: IllustrationKey;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  mobileCardTitle?: (row: T) => ReactNode;
  mobileCardSubtitle?: (row: T) => ReactNode;
  mobileCardRight?: (row: T) => ReactNode;
  className?: string;
}

/**
 * Config-driven DataTable with live search, filter chips, sorting, column visibility,
 * pagination, and automatic card transformation on small screens.
 */
export function DataTable<T>({
  data,
  columns,
  rowKey,
  loading = false,
  error = null,
  onRetry,
  searchPlaceholder = 'Search records...',
  searchPredicate,
  filterOptions,
  filterPredicate,
  initialPageSize = 10,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  emptyIllustration,
  emptyActionLabel,
  onEmptyAction,
  mobileCardTitle,
  mobileCardSubtitle,
  mobileCardRight,
  className,
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 200);
  const [activeFilter, setActiveFilter] = useState('all');
  const [sortBy, setSortBy] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleColumnIds, setVisibleColumnIds] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultVisible !== false).map((c) => c.id)),
  );

  const visibleColumns = useMemo(
    () => columns.filter((col) => visibleColumnIds.has(col.id)),
    [columns, visibleColumnIds],
  );

  const processed = useMemo(() => {
    let rows = [...data];

    if (activeFilter !== 'all' && filterPredicate) {
      rows = rows.filter((row) => filterPredicate(row, activeFilter));
    }

    const q = debouncedSearch.trim().toLowerCase();
    if (q && searchPredicate) {
      rows = rows.filter((row) => searchPredicate(row, q));
    }

    if (sortBy) {
      const column = columns.find((c) => c.id === sortBy);
      if (column?.sortValue) {
        const getter = column.sortValue;
        rows.sort((a, b) => {
          const va = getter(a);
          const vb = getter(b);
          if (va === vb) return 0;
          const cmp = va > vb ? 1 : -1;
          return sortDir === 'asc' ? cmp : -cmp;
        });
      }
    }

    return rows;
  }, [
    data,
    activeFilter,
    filterPredicate,
    debouncedSearch,
    searchPredicate,
    sortBy,
    sortDir,
    columns,
  ]);

  const totalPages = Math.max(1, Math.ceil(processed.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => processed.slice((safePage - 1) * pageSize, safePage * pageSize),
    [processed, safePage, pageSize],
  );

  const toggleSort = (colId: string) => {
    if (sortBy === colId) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(colId);
      setSortDir('desc');
    }
    setPage(1);
  };

  const toggleColumn = (colId: string) => {
    setVisibleColumnIds((prev) => {
      const next = new Set(prev);
      if (next.has(colId) && next.size > 1) {
        next.delete(colId);
      } else {
        next.add(colId);
      }
      return next;
    });
  };

  if (loading) {
    return (
      <div aria-busy="true" aria-live="polite">
        <TableSkeleton rows={5} columns={Math.max(3, Math.min(6, visibleColumns.length))} />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  return (
    <Card variant="glass" padding="md" className={cn('space-y-4', className)}>
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          {searchPredicate ? (
            <div className="w-full sm:max-w-xs">
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                leftSlot={<Search className="h-4 w-4" />}
              />
            </div>
          ) : null}

          {filterOptions && filterOptions.length > 0 ? (
            <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-line bg-surface-subtle p-1">
              {filterOptions.map((opt) => {
                const active = activeFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setActiveFilter(opt.value);
                      setPage(1);
                    }}
                    className={cn(
                      'h-8 shrink-0 cursor-pointer rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors',
                      active
                        ? 'border border-line bg-surface text-fg shadow-sm'
                        : 'text-fg-muted hover:text-fg',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="relative hidden shrink-0 md:block">
          <button
            type="button"
            onClick={() => setColumnsOpen((prev) => !prev)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3 text-xs font-medium whitespace-nowrap text-fg-secondary hover:border-line-strong hover:text-fg"
          >
            <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
            Columns
          </button>

          {columnsOpen ? (
            <div className="glass-elevated absolute right-0 z-40 mt-2 w-48 space-y-1 rounded-xl p-2 shadow-float">
              {columns.map((col) => {
                const checked = visibleColumnIds.has(col.id);
                return (
                  <label
                    key={col.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-fg hover:bg-surface-subtle"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColumn(col.id)}
                      className="rounded accent-accent"
                    />
                    <span className="truncate">{col.header}</span>
                  </label>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      {pagedRows.length === 0 ? (
        <EmptyState
          illustration={
            debouncedSearch.trim() ? 'searchNotFound' : (emptyIllustration ?? 'emptyBox')
          }
          title={emptyTitle}
          description={emptyDescription}
          actionLabel={emptyActionLabel}
          onAction={onEmptyAction}
        />
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line">
                  {visibleColumns.map((col) => {
                    const sortable = Boolean(col.sortValue);
                    const isSorted = sortBy === col.id;
                    return (
                      <th
                        key={col.id}
                        className={cn(
                          'px-3 py-3 text-xs font-medium whitespace-nowrap text-fg-muted',
                          col.align === 'right' && 'text-right',
                          col.className,
                        )}
                      >
                        {sortable ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(col.id)}
                            className={cn(
                              'inline-flex cursor-pointer items-center gap-1 transition-colors hover:text-fg',
                              col.align === 'right' && 'flex-row-reverse',
                            )}
                          >
                            <span>{col.header}</span>
                            {isSorted ? (
                              sortDir === 'asc' ? (
                                <ArrowUp className="h-3.5 w-3.5 text-accent" />
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5 text-accent" />
                              )
                            ) : (
                              <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                            )}
                          </button>
                        ) : (
                          col.header
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pagedRows.map((row) => (
                  <tr key={rowKey(row)} className="transition-colors hover:bg-surface-subtle/60">
                    {visibleColumns.map((col) => (
                      <td
                        key={col.id}
                        className={cn(
                          'px-3 py-3.5 align-middle text-sm text-fg',
                          col.align === 'right' && 'text-right tabular-nums',
                          col.className,
                        )}
                      >
                        {col.accessor(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Card View */}
          <div className="divide-y divide-line md:hidden">
            {pagedRows.map((row) => (
              <div key={rowKey(row)} className="space-y-2 py-3.5">
                {mobileCardTitle ? (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-fg">
                        {mobileCardTitle(row)}
                      </div>
                      {mobileCardSubtitle ? (
                        <div className="mt-0.5 text-xs text-fg-muted">
                          {mobileCardSubtitle(row)}
                        </div>
                      ) : null}
                    </div>
                    {mobileCardRight ? (
                      <div className="shrink-0 text-right">{mobileCardRight(row)}</div>
                    ) : null}
                  </div>
                ) : (
                  visibleColumns
                    .filter((col) => !col.hideOnMobileCard)
                    .map((col) => (
                      <div key={col.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-xs text-fg-muted">{col.header}</span>
                        <span className="text-right font-medium text-fg">{col.accessor(row)}</span>
                      </div>
                    ))
                )}
              </div>
            ))}
          </div>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={processed.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </>
      )}
    </Card>
  );
}
