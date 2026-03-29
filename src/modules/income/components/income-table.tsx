'use client';

import {
  Paperclip,
  Pencil,
  Repeat,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { CategoryIcon } from '@/components/common/category-icon';
import { DataTable, type DataTableColumn } from '@/components/common/data-table';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  getCategoryColorOption,
  type CategoryIconKey,
  type CategoryTone,
} from '@/constants/categories';
import { INCOME_STATUS_META, RECURRENCE_FREQUENCY_LABELS } from '@/constants/income';
import { formatDate } from '@/lib/date';
import { fadeUp } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { AccountDTO } from '@/modules/accounts/schema';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import { SwipeableIncomeCard } from '@/modules/income/components/swipeable-income-card';
import type { IncomeDTO } from '@/modules/income/schema';
import type { PaginationMeta } from '@/types/api';

export interface IncomeTableProps {
  items: readonly IncomeDTO[];
  pagination: PaginationMeta | undefined;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  accounts: readonly AccountDTO[];
  incomeCategories: readonly CategoryTreeNode[];
  selectedIds: readonly string[];
  onSelectionChange: (ids: string[]) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (limit: number) => void;
  onEdit: (income: IncomeDTO) => void;
  onDelete: (income: IncomeDTO) => void;
  onBulkDeleteRequest: () => void;
  onBulkCategoryChange: (categoryId: string) => Promise<void>;
  bulkBusy?: boolean;
  onEmptyAdd: () => void;
}

interface CategoryLookupEntry {
  name: string;
  icon: CategoryIconKey;
  color: CategoryTone;
}

export function IncomeTable({
  items,
  pagination,
  loading = false,
  error = null,
  onRetry,
  accounts,
  incomeCategories,
  selectedIds,
  onSelectionChange,
  onPageChange,
  onPageSizeChange,
  onEdit,
  onDelete,
  onBulkDeleteRequest,
  onBulkCategoryChange,
  bulkBusy = false,
  onEmptyAdd,
}: IncomeTableProps) {
  const [bulkCategoryId, setBulkCategoryId] = useState('');

  const accountMap = useMemo(
    () => new Map(accounts.map((acc) => [acc.id, acc.name])),
    [accounts],
  );

  const flatCategories = useMemo(
    () =>
      incomeCategories.flatMap((parent) => [
        { id: parent.id, label: parent.name, icon: parent.icon, color: parent.color },
        ...parent.children.map((child) => ({
          id: child.id,
          label: `${parent.name} / ${child.name}`,
          icon: child.icon,
          color: child.color,
        })),
      ]),
    [incomeCategories],
  );

  const categoryMap = useMemo(() => {
    const map = new Map<string, CategoryLookupEntry>();
    for (const cat of flatCategories) {
      map.set(cat.id, { name: cat.label, icon: cat.icon, color: cat.color });
    }
    return map;
  }, [flatCategories]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected = items.length > 0 && items.every((item) => selectedSet.has(item.id));

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      onSelectionChange([]);
    } else {
      onSelectionChange(items.map((item) => item.id));
    }
  };

  const toggleSingle = (id: string) => {
    if (selectedSet.has(id)) {
      onSelectionChange(selectedIds.filter((existing) => existing !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  const columns = useMemo<readonly DataTableColumn<IncomeDTO>[]>(
    () => [
      {
        id: 'select',
        header: allVisibleSelected ? '✓' : 'Sel',
        className: 'w-10',
        accessor: (row) => (
          <Checkbox
            checked={selectedSet.has(row.id)}
            onChange={() => toggleSingle(row.id)}
            aria-label={`Select ${row.title}`}
            className="min-h-0 py-0"
          />
        ),
      },
      {
        id: 'date',
        header: 'Date',
        sortValue: (row) => new Date(row.date).getTime(),
        accessor: (row) => (
          <span className="text-xs text-fg-secondary tabular-nums whitespace-nowrap">
            {formatDate(row.date, { style: 'medium' })}
          </span>
        ),
      },
      {
        id: 'title',
        header: 'Source',
        sortValue: (row) => row.title.toLowerCase(),
        accessor: (row) => (
          <div className="min-w-0 max-w-xs space-y-0.5">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium text-fg truncate">{row.title}</span>
              {row.isRecurring && row.recurrenceRule ? (
                <span
                  title={`Recurring ${RECURRENCE_FREQUENCY_LABELS[row.recurrenceRule.frequency]}`}
                  className="text-accent shrink-0"
                >
                  <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              ) : null}
              {row.attachments.length > 0 ? (
                <span
                  title={`${row.attachments.length} attachment(s)`}
                  className="text-fg-muted shrink-0"
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              ) : null}
            </div>
            {(row.tags.length > 0 || row.notes) ? (
              <p className="text-xs text-fg-muted truncate">
                {[
                  row.tags.map((t) => `#${t}`).join(' '),
                  row.notes,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'category',
        header: 'Category',
        accessor: (row) => {
          const cat = categoryMap.get(row.categoryId);
          const colorOption = getCategoryColorOption(cat?.color ?? 'emerald');
          return (
            <div className="inline-flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  'h-7 w-7 rounded-lg flex items-center justify-center shrink-0',
                  colorOption.softBgClass,
                  colorOption.textClass,
                )}
              >
                <CategoryIcon icon={cat?.icon ?? 'wallet'} className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-medium text-fg-secondary truncate">
                {cat?.name ?? 'Income'}
              </span>
            </div>
          );
        },
      },
      {
        id: 'account',
        header: 'Account',
        accessor: (row) => (
          <span className="text-xs text-fg-secondary whitespace-nowrap">
            {accountMap.get(row.accountId) ?? 'Account'}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        accessor: (row) => (
          <span
            className={cn(
              'text-xs font-medium',
              row.status === 'received'
                ? 'text-gain'
                : row.status === 'scheduled'
                  ? 'text-info'
                  : 'text-fg-muted',
            )}
          >
            {INCOME_STATUS_META[row.status].label}
          </span>
        ),
      },
      {
        id: 'amount',
        header: 'Amount',
        align: 'right',
        sortValue: (row) => row.amount,
        accessor: (row) => (
          <AmountText amountMinor={row.amount} currency={row.currency} showSign />
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        accessor: (row) => (
          <div className="inline-flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => onEdit(row)}
              aria-label={`Edit ${row.title}`}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(row)}
              aria-label={`Delete ${row.title}`}
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedSet, allVisibleSelected, categoryMap, accountMap, onEdit, onDelete],
  );

  if (loading) {
    return <TableSkeleton rows={6} />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  if (items.length === 0) {
    return (
      <EmptyState
        illustration="income"
        illustrationTone="gain"
        title="No income records found"
        description="Log salary, freelance payments, dividends, or interest inflows to update your accounts automatically."
        actionLabel="Quick Add Income"
        onAction={onEmptyAdd}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Bulk Action Toolbar */}
      <AnimatePresence>
        {selectedIds.length > 0 ? (
          <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="glass-elevated rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-accent/30"
          >
            <div className="flex items-center gap-3">
              <Checkbox
                checked={allVisibleSelected}
                onChange={toggleAllVisible}
                label={`${selectedIds.length} selected`}
                className="min-h-0 py-0"
              />
              <button
                type="button"
                onClick={() => onSelectionChange([])}
                className="text-xs text-fg-muted hover:text-fg inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <Select
                  aria-label="Bulk target category"
                  value={bulkCategoryId}
                  onChange={(event) => setBulkCategoryId(event.target.value)}
                  options={[
                    { value: '', label: 'Change category to...' },
                    ...flatCategories.map((c) => ({ value: c.id, label: c.label })),
                  ]}
                  className="w-48"
                  disabled={bulkBusy}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!bulkCategoryId || bulkBusy}
                  loading={bulkBusy}
                  leftIcon={<Tags className="h-3.5 w-3.5" />}
                  onClick={async () => {
                    if (!bulkCategoryId) return;
                    await onBulkCategoryChange(bulkCategoryId);
                    setBulkCategoryId('');
                  }}
                >
                  Apply
                </Button>
              </div>

              <Button
                size="sm"
                variant="danger"
                disabled={bulkBusy}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={onBulkDeleteRequest}
              >
                Delete ({selectedIds.length})
              </Button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Desktop View: Shared DataTable */}
      <div className="hidden md:block">
        <DataTable<IncomeDTO>
          data={items}
          columns={columns}
          rowKey={(row) => row.id}
          initialPageSize={items.length || 20}
        />
      </div>

      {/* Mobile View: Swipeable Cards (swipe right to edit, swipe left to delete) */}
      <div className="md:hidden space-y-2.5">
        <div className="flex items-center justify-between px-1 text-xs text-fg-muted">
          <span>Swipe right to edit · Swipe left to delete</span>
          <button
            type="button"
            onClick={toggleAllVisible}
            className="text-accent font-medium cursor-pointer"
          >
            {allVisibleSelected ? 'Deselect all' : 'Select all'}
          </button>
        </div>

        {items.map((income) => {
          const cat = categoryMap.get(income.categoryId);
          return (
            <SwipeableIncomeCard
              key={income.id}
              income={income}
              accountName={accountMap.get(income.accountId) ?? 'Account'}
              categoryName={cat?.name ?? 'Income'}
              categoryIcon={cat?.icon ?? 'wallet'}
              categoryColor={cat?.color ?? 'emerald'}
              selected={selectedSet.has(income.id)}
              onToggleSelect={toggleSingle}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          );
        })}
      </div>

      {/* Server-Backed Pagination */}
      {pagination ? (
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          pageSize={pagination.limit}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      ) : null}
    </div>
  );
}
