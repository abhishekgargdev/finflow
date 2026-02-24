'use client';

import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Columns3,
  Search,
} from 'lucide-react';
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
  }, [data, activeFilter, filterPredicate, debouncedSearch, searchPredicate, sortBy, sortDir, columns]);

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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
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
            <div className="inline-flex items-center gap-1 rounded-xl bg-surface-subtle p-1 border border-line overflow-x-auto max-w-full">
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
                      'h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                      active
                        ? 'bg-surface text-fg shadow-sm border border-line'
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

        <div className="relative hidden md:block shrink-0">
          <button
            type="button"
            onClick={() => setColumnsOpen((prev) => !prev)}
            className="h-10 px-3 rounded-xl border border-line bg-surface text-xs font-medium text-fg-secondary hover:text-fg hover:border-line-strong inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
            Columns
          </button>

          {columnsOpen ? (
            <div className="absolute right-0 z-40 mt-2 w-48 rounded-xl glass-elevated p-2 shadow-float space-y-1">
              {columns.map((col) => {
                const checked = visibleColumnIds.has(col.id);
                return (
                  <label
                    key={col.id}
                    className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-surface-subtle text-xs text-fg cursor-pointer"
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
          <div className="hidden md:block overflow-x-auto">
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
                          'py-3 px-3 text-xs font-medium text-fg-muted whitespace-nowrap',
                          col.align === 'right' && 'text-right',
                          col.className,
                        )}
                      >
                        {sortable ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(col.id)}
                            className={cn(
                              'inline-flex items-center gap-1 hover:text-fg transition-colors cursor-pointer',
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
                  <tr
                    key={rowKey(row)}
                    className="hover:bg-surface-subtle/60 transition-colors"
                  >
                    {visibleColumns.map((col) => (
                      <td
                        key={col.id}
                        className={cn(
                          'py-3.5 px-3 text-sm text-fg align-middle',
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
          <div className="md:hidden divide-y divide-line">
            {pagedRows.map((row) => (
              <div key={rowKey(row)} className="py-3.5 space-y-2">
                {mobileCardTitle ? (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-fg truncate">
                        {mobileCardTitle(row)}
                      </div>
                      {mobileCardSubtitle ? (
                        <div className="text-xs text-fg-muted mt-0.5">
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
                      <div
                        key={col.id}
                        className="flex items-center justify-between gap-3 text-sm"
                      >
                        <span className="text-xs text-fg-muted">{col.header}</span>
                        <span className="text-fg font-medium text-right">{col.accessor(row)}</span>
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
