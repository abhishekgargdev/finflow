'use client';

import {
  FolderInput,
  Paperclip,
  Pencil,
  Repeat,
  Split,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { ImageGallery } from '@/components/media';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Tooltip } from '@/components/ui/tooltip';
import { PAYMENT_METHOD_META } from '@/constants/expenses';
import { formatDate } from '@/lib/date';
import { stagger, staggerItem } from '@/lib/motion';
import type { AccountDTO } from '@/modules/accounts/schema';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import { SwipeableExpenseCard } from '@/modules/expenses/components/swipeable-expense-card';
import type { ExpenseAttachmentDTO, ExpenseDTO } from '@/modules/expenses/schema';
import type { PaginationMeta } from '@/types/api';

export interface ExpenseTableProps {
  items: readonly ExpenseDTO[];
  pagination: PaginationMeta | undefined;
  accounts: readonly AccountDTO[];
  categories: readonly CategoryTreeNode[];
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  selectedIds: readonly string[];
  bulkBusy: boolean;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onClearSelection: () => void;
  onEdit: (item: ExpenseDTO) => void;
  onDelete: (item: ExpenseDTO) => void;
  onBulkDelete: () => void;
  onBulkChangeCategory: (categoryId: string) => void;
  onOpenCreate: () => void;
}

export function ExpenseTable({
  items,
  pagination,
  accounts,
  categories,
  isLoading,
  isError,
  errorMessage,
  selectedIds,
  bulkBusy,
  onRetry,
  onPageChange,
  onToggleSelect,
  onToggleSelectAll,
  onClearSelection,
  onEdit,
  onDelete,
  onBulkDelete,
  onBulkChangeCategory,
  onOpenCreate,
}: ExpenseTableProps) {
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [previewAttachments, setPreviewAttachments] = useState<ExpenseAttachmentDTO[] | null>(null);

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const parent of categories) {
      map.set(parent.id, parent.name);
      for (const child of parent.children) {
        map.set(child.id, `${parent.name} / ${child.name}`);
      }
    }
    return map;
  }, [categories]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allSelected = items.length > 0 && items.every((item) => selectedSet.has(item.id));

  if (isLoading) {
    return <TableSkeleton rows={6} />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Could not load expenses"
        message={errorMessage ?? 'Please check your connection and try again.'}
        onRetry={onRetry}
      />
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        illustration="expense"
        illustrationTone="loss"
        title="No expenses found"
        description="Log your first expense manually or use Smart Add above to parse a sentence like 'Swiggy 450 yesterday'."
        actionLabel="Add Expense"
        onAction={onOpenCreate}
      />
    );
  }

  const topLevelOptions = categories.map((c) => ({ value: c.id, label: c.name }));

  return (
    <div className="space-y-4">
      {selectedIds.length > 0 ? (
        <div className="glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-accent/40">
          <p className="text-sm font-medium text-fg tabular-nums">
            {selectedIds.length} selected
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <Select
                value={bulkCategoryId}
                onChange={(event) => setBulkCategoryId(event.target.value)}
                options={topLevelOptions}
                placeholder="Move to category..."
                disabled={bulkBusy}
                aria-label="Bulk target category"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!bulkCategoryId || bulkBusy}
              onClick={() => {
                if (!bulkCategoryId) return;
                onBulkChangeCategory(bulkCategoryId);
                setBulkCategoryId('');
              }}
              leftIcon={<FolderInput className="h-3.5 w-3.5" />}
            >
              Apply Category
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={bulkBusy}
              onClick={onBulkDelete}
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            >
              Delete Selected
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onClearSelection}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}

      {/* Desktop Data Table */}
      <div className="hidden md:block glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-xs font-medium text-fg-muted">
                <th className="py-3 pl-4 pr-2 w-10">
                  <Checkbox
                    checked={allSelected}
                    onChange={onToggleSelectAll}
                    aria-label="Select all expenses on this page"
                  />
                </th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Merchant & Notes</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">Account & Method</th>
                <th className="py-3 px-3 text-right">Amount</th>
                <th className="py-3 pl-2 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <motion.tbody
              variants={stagger}
              initial="hidden"
              animate="visible"
              className="divide-y divide-line/60 text-sm"
            >
              {items.map((item) => {
                const accountName = accountMap.get(item.accountId) ?? 'Account';
                const catLabel =
                  (item.subCategoryId ? categoryNameMap.get(item.subCategoryId) : null) ??
                  categoryNameMap.get(item.categoryId) ??
                  'Uncategorized';
                const firstReceipt = item.attachments[0] ?? null;

                return (
                  <motion.tr
                    key={item.id}
                    variants={staggerItem}
                    className="hover:bg-surface-subtle/50 transition-colors"
                  >
                    <td className="py-3 pl-4 pr-2">
                      <Checkbox
                        checked={selectedSet.has(item.id)}
                        onChange={() => onToggleSelect(item.id)}
                        aria-label={`Select ${item.merchant}`}
                      />
                    </td>
                    <td className="py-3 px-3 text-xs text-fg-secondary tabular-nums whitespace-nowrap">
                      {formatDate(item.date, { style: 'medium' })}
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-fg truncate">{item.merchant}</span>
                        {item.isRecurring ? (
                          <Tooltip content="Recurring expense">
                            <Repeat className="h-3.5 w-3.5 text-accent shrink-0" />
                          </Tooltip>
                        ) : null}
                        {item.isSplit ? (
                          <Tooltip content="Split expense">
                            <Split className="h-3.5 w-3.5 text-fg-muted shrink-0" />
                          </Tooltip>
                        ) : null}
                        {firstReceipt ? (
                          <Tooltip content="View receipt(s)">
                            <button
                              type="button"
                              onClick={() => setPreviewAttachments(item.attachments)}
                              aria-label={`View receipt for ${item.merchant}`}
                              className="text-accent hover:text-fg transition-colors cursor-pointer shrink-0"
                            >
                              <Paperclip className="h-3.5 w-3.5" />
                            </button>
                          </Tooltip>
                        ) : null}
                      </div>
                      {item.notes || item.tags.length > 0 ? (
                        <p className="text-xs text-fg-muted truncate mt-0.5">
                          {item.notes}
                          {item.notes && item.tags.length > 0 ? ' · ' : ''}
                          {item.tags.map((t) => `#${t}`).join(' ')}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 text-xs text-fg-secondary whitespace-nowrap">
                      {catLabel}
                    </td>
                    <td className="py-3 px-3 text-xs text-fg-secondary whitespace-nowrap">
                      <span>{accountName}</span>
                      <span className="text-fg-muted">
                        {' '}
                        · {PAYMENT_METHOD_META[item.paymentMethod].shortLabel}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <AmountText
                        amountMinor={item.amount}
                        currency={item.currency}
                        kind="expense"
                        showSign
                      />
                    </td>
                    <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Tooltip content="Edit expense">
                          <button
                            type="button"
                            onClick={() => onEdit(item)}
                            aria-label={`Edit ${item.merchant}`}
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                        <Tooltip content="Delete expense">
                          <button
                            type="button"
                            onClick={() => onDelete(item)}
                            aria-label={`Delete ${item.merchant}`}
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </Tooltip>
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </motion.tbody>
          </table>
        </div>
      </div>

      {/* Mobile Swipeable Cards */}
      <div className="md:hidden space-y-3">
        {items.map((item) => (
          <SwipeableExpenseCard
            key={item.id}
            item={item}
            accountName={accountMap.get(item.accountId) ?? 'Account'}
            categoryLabel={
              (item.subCategoryId ? categoryNameMap.get(item.subCategoryId) : null) ??
              categoryNameMap.get(item.categoryId) ??
              'Uncategorized'
            }
            selected={selectedSet.has(item.id)}
            onToggleSelect={() => onToggleSelect(item.id)}
            onEdit={() => onEdit(item)}
            onDelete={() => onDelete(item)}
          />
        ))}
      </div>

      {pagination && pagination.totalPages > 1 ? (
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          pageSize={pagination.limit}
          onPageChange={onPageChange}
        />
      ) : null}

      <Modal
        open={Boolean(previewAttachments?.length)}
        onClose={() => setPreviewAttachments(null)}
        title="Receipt Attachments"
        size="lg"
      >
        {previewAttachments ? (
          <ImageGallery
            items={previewAttachments.map((att, idx) => ({
              id: `${att.mediaId ?? att.name}-${idx}`,
              title: att.name,
              url: att.url,
              thumbnailUrl: att.thumbnailUrl,
              mediaId: att.mediaId,
              mimeType: att.mimeType,
              bytes: att.sizeBytes,
            }))}
          />
        ) : null}
      </Modal>
    </div>
  );
}
