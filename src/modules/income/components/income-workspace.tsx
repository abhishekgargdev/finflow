'use client';

import { Plus, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { useDebounce } from '@/hooks/use-debounce';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import { useCategoryTreeQuery, useTagsQuery } from '@/modules/categories/hooks';
import {
  IncomeFilterBar,
  type IncomeFilterState,
} from '@/modules/income/components/income-filter-bar';
import { IncomeFormModal } from '@/modules/income/components/income-form-modal';
import { IncomeSummaryHeader } from '@/modules/income/components/income-summary-header';
import { IncomeTable } from '@/modules/income/components/income-table';
import { QuickAddIncomeSheet } from '@/modules/income/components/quick-add-income-sheet';
import {
  useBulkIncomeMutation,
  useDeleteIncomeMutation,
  useIncomeListQuery,
  useIncomeSummaryQuery,
} from '@/modules/income/hooks';
import type { IncomeDTO } from '@/modules/income/schema';
import { useCurrency } from '@/providers/currency-provider';

const INITIAL_FILTERS: IncomeFilterState = {
  search: '',
  dateRange: null,
  accountId: '',
  categoryId: '',
  tag: '',
  status: '',
  minAmount: null,
  maxAmount: null,
  sortBy: 'date',
  sortOrder: 'desc',
};

export function IncomeWorkspace() {
  const { currency } = useCurrency();
  const [filters, setFilters] = useState<IncomeFilterState>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<IncomeDTO | null>(null);
  const [deletingIncome, setDeletingIncome] = useState<IncomeDTO | null>(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);

  const debouncedSearch = useDebounce(filters.search, 250);

  const listQueryParams = useMemo(
    () => ({
      from: filters.dateRange?.from.toISOString(),
      to: filters.dateRange?.to.toISOString(),
      accountId: filters.accountId || undefined,
      categoryId: filters.categoryId || undefined,
      tag: filters.tag || undefined,
      status: filters.status || undefined,
      minAmount: filters.minAmount ?? undefined,
      maxAmount: filters.maxAmount ?? undefined,
      search: debouncedSearch.trim() || undefined,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
      page,
      limit,
    }),
    [filters, debouncedSearch, page, limit],
  );

  const incomeQuery = useIncomeListQuery(listQueryParams);
  const summaryQuery = useIncomeSummaryQuery();
  const accountsQuery = useAccountsQuery({ includeArchived: false });
  const categoriesQuery = useCategoryTreeQuery({ type: 'income', includeArchived: false });
  const tagsQuery = useTagsQuery();

  const deleteMutation = useDeleteIncomeMutation();
  const bulkMutation = useBulkIncomeMutation();

  const accounts = accountsQuery.data?.accounts ?? [];
  const incomeCategories = categoriesQuery.data?.nodes ?? [];
  const tags = tagsQuery.data ?? [];

  const handleFiltersChange = (next: IncomeFilterState) => {
    setFilters(next);
    setPage(1);
    setSelectedIds([]);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setPage(1);
    setSelectedIds([]);
  };

  const handleConfirmSingleDelete = async () => {
    if (!deletingIncome) return;
    await deleteMutation.mutateAsync({ id: deletingIncome.id, title: deletingIncome.title });
    setSelectedIds((prev) => prev.filter((id) => id !== deletingIncome.id));
    setDeletingIncome(null);
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    await bulkMutation.mutateAsync({ action: 'delete', ids: selectedIds });
    setSelectedIds([]);
    setBulkDeleteConfirmOpen(false);
  };

  const handleBulkCategoryChange = async (categoryId: string) => {
    if (selectedIds.length === 0) return;
    await bulkMutation.mutateAsync({
      action: 'change_category',
      ids: selectedIds,
      categoryId,
    });
    setSelectedIds([]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Income"
        description="Track salary, freelance inflows, dividends, and recurring income schedules."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={() => setQuickAddOpen(true)}
              leftIcon={<Zap className="h-4 w-4" />}
            >
              Quick Add
            </Button>
            <Button
              onClick={() => {
                setEditingIncome(null);
                setFormModalOpen(true);
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add Income
            </Button>
          </div>
        }
      />

      {/* Summary Header + 6-Month Sparkline */}
      <IncomeSummaryHeader
        summary={summaryQuery.data}
        currency={currency}
        loading={summaryQuery.isLoading}
      />

      {/* Filter Bar */}
      <IncomeFilterBar
        filters={filters}
        onChange={handleFiltersChange}
        onReset={handleResetFilters}
        accounts={accounts}
        incomeCategories={incomeCategories}
        tags={tags}
        currency={currency}
      />

      {/* Income DataTable / Swipeable Mobile Cards */}
      <IncomeTable
        items={incomeQuery.data?.items ?? []}
        pagination={incomeQuery.data?.pagination}
        loading={incomeQuery.isLoading}
        error={incomeQuery.isError ? incomeQuery.error.message : null}
        onRetry={() => incomeQuery.refetch()}
        accounts={accounts}
        incomeCategories={incomeCategories}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        onPageChange={(nextPage) => {
          setPage(nextPage);
          setSelectedIds([]);
        }}
        onPageSizeChange={(nextLimit) => {
          setLimit(nextLimit);
          setPage(1);
          setSelectedIds([]);
        }}
        onEdit={(income) => {
          setEditingIncome(income);
          setFormModalOpen(true);
        }}
        onDelete={(income) => setDeletingIncome(income)}
        onBulkDeleteRequest={() => setBulkDeleteConfirmOpen(true)}
        onBulkCategoryChange={handleBulkCategoryChange}
        bulkBusy={bulkMutation.isPending}
        onEmptyAdd={() => setQuickAddOpen(true)}
      />

      {/* Mobile-First Quick-Add Sheet */}
      <QuickAddIncomeSheet
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        accounts={accounts}
        incomeCategories={incomeCategories}
        onSwitchToFullForm={() => {
          setEditingIncome(null);
          setFormModalOpen(true);
        }}
      />

      {/* Full Add / Edit Modal */}
      <IncomeFormModal
        open={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingIncome(null);
        }}
        editingIncome={editingIncome}
        accounts={accounts}
        incomeCategories={incomeCategories}
        availableTags={tags}
      />

      {/* Single Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingIncome)}
        onClose={() => setDeletingIncome(null)}
        onConfirm={handleConfirmSingleDelete}
        title={deletingIncome ? `Delete "${deletingIncome.title}"?` : 'Delete income?'}
        description="Deleting this entry reverses its credit from the linked account balance atomically. You can immediately restore it using the Undo toast."
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
      />

      {/* Bulk Delete Confirmation */}
      <ConfirmDialog
        open={bulkDeleteConfirmOpen}
        onClose={() => setBulkDeleteConfirmOpen(false)}
        onConfirm={handleConfirmBulkDelete}
        title={`Delete ${selectedIds.length} income entries?`}
        description="All selected received income entries will be soft-deleted and their linked account balances will be adjusted atomically."
        confirmLabel={`Delete ${selectedIds.length}`}
        variant="danger"
        loading={bulkMutation.isPending}
      />
    </div>
  );
}
