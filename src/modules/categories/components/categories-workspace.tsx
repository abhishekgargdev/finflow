'use client';

import {
  AlertTriangle,
  Database,
  FolderTree,
  GitMerge,
  PiggyBank,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import type { CategoryType } from '@/constants/categories';
import { useDebounce } from '@/hooks/use-debounce';
import { stagger } from '@/lib/motion';
import { CategoryCard } from '@/modules/categories/components/category-card';
import { CategoryCardSkeleton } from '@/modules/categories/components/categories-skeleton';
import { CategoryFormModal } from '@/modules/categories/components/category-form-modal';
import { MergeCategoryModal } from '@/modules/categories/components/merge-category-modal';
import { SafeDeleteCategoryDialog } from '@/modules/categories/components/safe-delete-dialog';
import { TagsPanel } from '@/modules/categories/components/tags-panel';
import {
  useCategoryTreeQuery,
  useSeedCategoriesMutation,
  useUpdateCategoryMutation,
} from '@/modules/categories/hooks';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import { useCurrency } from '@/providers/currency-provider';

type ActiveTab = 'expense' | 'income' | 'tags';

export function CategoriesWorkspace() {
  const { currency } = useCurrency();
  const [activeTab, setActiveTab] = useState<ActiveTab>('expense');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 180);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryTreeNode | null>(null);
  const [presetParent, setPresetParent] = useState<CategoryTreeNode | null>(null);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSource, setMergeSource] = useState<CategoryTreeNode | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<CategoryTreeNode | null>(null);

  const activeCategoryType: CategoryType = activeTab === 'income' ? 'income' : 'expense';
  const treeQuery = useCategoryTreeQuery({ includeArchived });
  const updateMutation = useUpdateCategoryMutation();
  const seedMutation = useSeedCategoriesMutation();

  const allNodes = useMemo(() => treeQuery.data?.nodes ?? [], [treeQuery.data?.nodes]);

  const filteredNodes = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return allNodes
      .filter((node) => node.type === activeCategoryType)
      .filter((node) => {
        if (!q) return true;
        if (node.name.toLowerCase().includes(q)) return true;
        return node.children.some((child) => child.name.toLowerCase().includes(q));
      });
  }, [allNodes, activeCategoryType, debouncedSearch]);

  const tabStats = useMemo(() => {
    const matchingRoots = allNodes.filter((node) => node.type === activeCategoryType);
    let totalCount = 0;
    let budgetedCount = 0;
    let totalSpentMinor = 0;
    let alertsCount = 0;

    for (const root of matchingRoots) {
      totalCount += 1 + root.children.length;
      totalSpentMinor += root.metrics.spentThisMonthMinor;
      if (root.budget !== null && root.budget > 0) {
        budgetedCount += 1;
        if (root.metrics.status === 'warning' || root.metrics.status === 'exceeded') {
          alertsCount += 1;
        }
      }
      for (const child of root.children) {
        if (child.budget !== null && child.budget > 0) {
          budgetedCount += 1;
          if (child.metrics.status === 'warning' || child.metrics.status === 'exceeded') {
            alertsCount += 1;
          }
        }
      }
    }

    return { totalCount, budgetedCount, totalSpentMinor, alertsCount };
  }, [allNodes, activeCategoryType]);

  const openCreateCategory = (parent: CategoryTreeNode | null = null) => {
    setEditingCategory(null);
    setPresetParent(parent);
    setFormOpen(true);
  };

  const openEditCategory = (node: CategoryTreeNode) => {
    setPresetParent(null);
    setEditingCategory(node);
    setFormOpen(true);
  };

  const openMergeModal = (source: CategoryTreeNode | null = null) => {
    setMergeSource(source);
    setMergeOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories & Tags"
        description="Organize income and expenses in two levels, monitor monthly budgets, and manage reusable tags."
        actions={
          <>
            {allNodes.length === 0 && !treeQuery.isLoading && !treeQuery.isError ? (
              <Button
                variant="secondary"
                size="sm"
                loading={seedMutation.isPending}
                leftIcon={<Database className="h-4 w-4" />}
                onClick={() => seedMutation.mutate()}
              >
                Seed India Defaults
              </Button>
            ) : null}
            {allNodes.length >= 2 ? (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<GitMerge className="h-4 w-4" />}
                onClick={() => openMergeModal(null)}
              >
                Merge
              </Button>
            ) : null}
            <Button
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => openCreateCategory(null)}
            >
              Add Category
            </Button>
          </>
        }
      />

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label={activeCategoryType === 'income' ? 'Income Categories' : 'Expense Categories'}
          value={tabStats.totalCount}
          format="number"
          subtitle="Root & level-2 subcategories"
          icon={<FolderTree className="h-4 w-4" />}
        />
        <StatCard
          label="Monthly Budgets Set"
          value={tabStats.budgetedCount}
          format="number"
          subtitle="Categories with ring targets"
          icon={<PiggyBank className="h-4 w-4" />}
        />
        <StatCard
          label={activeCategoryType === 'income' ? 'Received This Month' : 'Spent This Month'}
          value={tabStats.totalSpentMinor}
          format="currency"
          currency={currency}
          subtitle={treeQuery.data?.monthKey ? `Month ${treeQuery.data.monthKey}` : 'Current month'}
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label="Budget Alerts"
          value={tabStats.alertsCount}
          format="number"
          subtitle="At or above 75% utilization"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
      </div>

      {/* Controls Toolbar: Tabs + Search + Archived Toggle */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <Tabs
          items={[
            { id: 'expense', label: 'Expenses' },
            { id: 'income', label: 'Income' },
            { id: 'tags', label: 'Tags' },
          ]}
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as ActiveTab)}
        />

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-initial sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-fg-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={activeTab === 'tags' ? 'Search tags...' : 'Search categories...'}
              aria-label="Search categories and tags"
              className="w-full h-10 rounded-xl border border-line bg-surface pl-9 pr-3 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
          </div>

          {activeTab !== 'tags' ? (
            <Switch
              checked={includeArchived}
              onCheckedChange={setIncludeArchived}
              label="Show archived"
            />
          ) : null}
        </div>
      </div>

      {/* Active Tab Content */}
      {activeTab === 'tags' ? (
        <TagsPanel search={debouncedSearch} />
      ) : treeQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <CategoryCardSkeleton key={index} />
          ))}
        </div>
      ) : treeQuery.isError ? (
        <ErrorState
          title="Could not load categories"
          message={treeQuery.error.message}
          onRetry={() => treeQuery.refetch()}
        />
      ) : filteredNodes.length === 0 ? (
        <EmptyState
          illustration={debouncedSearch ? 'searchNotFound' : 'category'}
          illustrationTone="accent"
          title={
            debouncedSearch
              ? 'No matching categories'
              : `No ${activeCategoryType} categories yet`
          }
          description={
            debouncedSearch
              ? `No ${activeCategoryType} categories matched "${debouncedSearch}". Try clearing your search filter.`
              : 'Seed our 28 India-tailored expense and income categories in one click or create your first custom category.'
          }
          actionLabel={debouncedSearch ? 'Clear Search' : 'Seed India Defaults'}
          onAction={
            debouncedSearch ? () => setSearchInput('') : () => seedMutation.mutate()
          }
          secondaryActionLabel={debouncedSearch ? undefined : 'Create Custom'}
          onSecondaryAction={debouncedSearch ? undefined : () => openCreateCategory(null)}
        />
      ) : (
        <motion.div
          key={`${activeCategoryType}-${includeArchived}-${debouncedSearch}`}
          variants={stagger}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {filteredNodes.map((node) => (
            <CategoryCard
              key={node.id}
              node={node}
              onEdit={openEditCategory}
              onAddSubcategory={(parent) => openCreateCategory(parent)}
              onMerge={(source) => openMergeModal(source)}
              onToggleArchive={(target) =>
                updateMutation.mutate({
                  id: target.id,
                  input: { isArchived: !target.isArchived },
                })
              }
              onDelete={(target) => setDeletingCategory(target)}
            />
          ))}
        </motion.div>
      )}

      {/* Modals */}
      <CategoryFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        defaultType={activeCategoryType}
        editingCategory={editingCategory}
        presetParent={presetParent}
        rootCategories={allNodes}
      />

      <MergeCategoryModal
        open={mergeOpen}
        onClose={() => setMergeOpen(false)}
        presetSource={mergeSource}
        categories={allNodes}
      />

      <SafeDeleteCategoryDialog
        category={deletingCategory}
        allNodes={allNodes}
        onClose={() => setDeletingCategory(null)}
      />
    </div>
  );
}
