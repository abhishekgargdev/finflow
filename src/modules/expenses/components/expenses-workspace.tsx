'use client';

import { PiggyBank, Plus, Receipt, Repeat } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import { useDebounce } from '@/hooks/use-debounce';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import { useCategoryTreeQuery, useTagsQuery } from '@/modules/categories/hooks';
import { BudgetsSection } from '@/modules/expenses/components/budgets-section';
import {
  ExpenseFilterBar,
  type ExpenseFilterState,
} from '@/modules/expenses/components/expense-filter-bar';
import { ExpenseFormModal } from '@/modules/expenses/components/expense-form-modal';
import { ExpenseSummaryHeader } from '@/modules/expenses/components/expense-summary-header';
import { ExpenseTable } from '@/modules/expenses/components/expense-table';
import { SmartAddBar } from '@/modules/expenses/components/smart-add-bar';
import { SubscriptionsPanel } from '@/modules/expenses/components/subscriptions-panel';
import {
  useBulkExpensesMutation,
  useDeleteExpenseMutation,
  useExpensesListQuery,
  useExpenseSummaryQuery,
} from '@/modules/expenses/hooks';
import type { ExpenseDTO, SmartParsedExpenseDTO } from '@/modules/expenses/schema';
import { useCurrency } from '@/providers/currency-provider';

type ExpensesTab = 'expenses' | 'budgets' | 'subscriptions';

const INITIAL_FILTERS: ExpenseFilterState = {
  search: '',
  dateRange: null,
  accountId: '',
  categoryId: '',
  paymentMethod: '',
  tag: '',
  minAmount: null,
  maxAmount: null,
  sortBy: 'date',
  sortOrder: 'desc',
};

const WORKSPACE_TABS: readonly TabItem[] = [
  { id: 'expenses', label: 'Expenses', icon: <Receipt className="h-3.5 w-3.5" /> },
  { id: 'budgets', label: 'Budgets', icon: <PiggyBank className="h-3.5 w-3.5" /> },
  { id: 'subscriptions', label: 'Subscriptions', icon: <Repeat className="h-3.5 w-3.5" /> },
];

export function ExpensesWorkspace() {
  const { currency } = useCurrency();
  const [activeTab, setActiveTab] = useState<ExpensesTab>('expenses');
  const [filters, setFilters] = useState<ExpenseFilterState>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseDTO | null>(null);
  const [smartDraft, setSmartDraft] = useState<SmartParsedExpenseDTO | null>(null);
  const [defaultRecurring, setDefaultRecurring] = useState(false);
  const [deletingExpense, setDeletingExpense] = useState<ExpenseDTO | null>(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);

  const debouncedSearch = useDebounce(filters.search, 250);

  const listQueryParams = useMemo(
    () => ({
      from: filters.dateRange?.from.toISOString(),
      to: filters.dateRange?.to.toISOString(),
      accountId: filters.accountId || undefined,
      categoryId: filters.categoryId || undefined,
      paymentMethod: filters.paymentMethod || undefined,
      tag: filters.tag || undefined,
      minAmount: filters.minAmount ?? undefined,
      maxAmount: filters.maxAmount ?? undefined,
      search: debouncedSearch.trim() || undefined,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
      page,
      limit: 20,
    }),
    [filters, debouncedSearch, page],
  );

  const expensesQuery = useExpensesListQuery(listQueryParams);
  const summaryQuery = useExpenseSummaryQuery();
  const accountsQuery = useAccountsQuery({ includeArchived: false });
  const categoriesQuery = useCategoryTreeQuery({ type: 'expense', includeArchived: false });
  const tagsQuery = useTagsQuery();

  const deleteMutation = useDeleteExpenseMutation();
  const bulkMutation = useBulkExpensesMutation();

  const accounts = accountsQuery.data?.accounts ?? [];
  const expenseCategories = categoriesQuery.data?.nodes ?? [];
  const tags = tagsQuery.data ?? [];
  const items = expensesQuery.data?.items ?? [];

  const handleFiltersChange = (next: ExpenseFilterState) => {
    setFilters(next);
    setPage(1);
    setSelectedIds([]);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setPage(1);
    setSelectedIds([]);
  };

  const openCreateModal = (options?: {
    draft?: SmartParsedExpenseDTO | null;
    recurring?: boolean;
  }) => {
    setEditingExpense(null);
    setSmartDraft(options?.draft ?? null);
    setDefaultRecurring(Boolean(options?.recurring));
    setFormModalOpen(true);
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleToggleSelectAll = () => {
    const pageIds = items.map((item) => item.id);
    const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allOnPageSelected ? [] : pageIds);
  };

  const handleConfirmSingleDelete = async () => {
    if (!deletingExpense) return;
    await deleteMutation.mutateAsync({
      id: deletingExpense.id,
      merchant: deletingExpense.merchant,
    });
    setSelectedIds((prev) => prev.filter((id) => id !== deletingExpense.id));
    setDeletingExpense(null);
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
      action: 'changeCategory',
      ids: selectedIds,
      categoryId,
    });
    setSelectedIds([]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses"
        description="Log expenses with Smart Add, monitor monthly budgets, and track recurring subscriptions."
        actions={
          <Button
            onClick={() => openCreateModal()}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Expense
          </Button>
        }
      />

      {/* AI Smart Add Bar */}
      <SmartAddBar
        accounts={accounts}
        expenseCategories={expenseCategories}
        onEditDraft={(draft) => openCreateModal({ draft })}
      />

      {/* Expense Summary Metrics + Top Categories */}
      <ExpenseSummaryHeader
        summary={summaryQuery.data}
        isLoading={summaryQuery.isLoading}
        isError={summaryQuery.isError}
        errorMessage={summaryQuery.error?.message}
        onRetry={() => summaryQuery.refetch()}
        onSelectCategory={(categoryId) => {
          setActiveTab('expenses');
          handleFiltersChange({
            ...filters,
            categoryId: filters.categoryId === categoryId ? '' : categoryId,
          });
        }}
      />

      {/* Section Tabs */}
      <Tabs
        items={WORKSPACE_TABS}
        activeId={activeTab}
        onChange={(nextId) => setActiveTab(nextId as ExpensesTab)}
        variant="underline"
      />

      {activeTab === 'expenses' ? (
        <div className="space-y-4">
          <ExpenseFilterBar
            filters={filters}
            currency={currency}
            accounts={accounts}
            categories={expenseCategories}
            tags={tags}
            onChange={handleFiltersChange}
            onReset={handleResetFilters}
          />

          <ExpenseTable
            items={items}
            pagination={expensesQuery.data?.pagination}
            accounts={accounts}
            categories={expenseCategories}
            isLoading={expensesQuery.isLoading}
            isError={expensesQuery.isError}
            errorMessage={expensesQuery.error?.message}
            selectedIds={selectedIds}
            bulkBusy={bulkMutation.isPending}
            onRetry={() => expensesQuery.refetch()}
            onPageChange={(nextPage) => {
              setPage(nextPage);
              setSelectedIds([]);
            }}
            onToggleSelect={handleToggleSelect}
            onToggleSelectAll={handleToggleSelectAll}
            onClearSelection={() => setSelectedIds([])}
            onEdit={(expense) => {
              setSmartDraft(null);
              setDefaultRecurring(false);
              setEditingExpense(expense);
              setFormModalOpen(true);
            }}
            onDelete={(expense) => setDeletingExpense(expense)}
            onBulkDelete={() => setBulkDeleteConfirmOpen(true)}
            onBulkChangeCategory={handleBulkCategoryChange}
            onOpenCreate={() => openCreateModal()}
          />
        </div>
      ) : null}

      {activeTab === 'budgets' ? <BudgetsSection expenseCategories={expenseCategories} /> : null}

      {activeTab === 'subscriptions' ? (
        <SubscriptionsPanel
          accounts={accounts}
          categories={expenseCategories}
          onAddRecurring={() => openCreateModal({ recurring: true })}
        />
      ) : null}

      {/* Add / Edit Expense Modal */}
      <ExpenseFormModal
        open={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingExpense(null);
          setSmartDraft(null);
          setDefaultRecurring(false);
        }}
        editingExpense={editingExpense}
        smartDraft={smartDraft}
        defaultRecurring={defaultRecurring}
        accounts={accounts}
        expenseCategories={expenseCategories}
        availableTags={tags}
      />

      {/* Single Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingExpense)}
        onClose={() => setDeletingExpense(null)}
        onConfirm={handleConfirmSingleDelete}
        title={deletingExpense ? `Delete "${deletingExpense.merchant}"?` : 'Delete expense?'}
        description="Deleting this expense restores its amount to the linked account (or lowers credit card utilization) atomically. You can immediately restore it via the Undo toast."
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
      />

      {/* Bulk Delete Confirmation */}
      <ConfirmDialog
        open={bulkDeleteConfirmOpen}
        onClose={() => setBulkDeleteConfirmOpen(false)}
        onConfirm={handleConfirmBulkDelete}
        title={`Delete ${selectedIds.length} expense entries?`}
        description="All selected expenses will be soft-deleted and their linked account balances will be restored atomically."
        confirmLabel={`Delete ${selectedIds.length}`}
        variant="danger"
        loading={bulkMutation.isPending}
      />
    </div>
  );
}
