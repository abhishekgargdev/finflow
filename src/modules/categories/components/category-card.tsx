'use client';

import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronUp,
  GitMerge,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { CategoryIcon } from '@/components/common/category-icon';
import { Tooltip } from '@/components/ui/tooltip';
import { getCategoryColorOption } from '@/constants/categories';
import { formatMoney } from '@/lib/money';
import { staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { BudgetProgressRing } from '@/modules/categories/components/budget-progress-ring';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import { useCurrency } from '@/providers/currency-provider';

export interface CategoryCardProps {
  node: CategoryTreeNode;
  onEdit: (category: CategoryTreeNode) => void;
  onAddSubcategory: (parent: CategoryTreeNode) => void;
  onMerge: (source: CategoryTreeNode) => void;
  onToggleArchive: (category: CategoryTreeNode) => void;
  onDelete: (category: CategoryTreeNode) => void;
}

export function CategoryCard({
  node,
  onEdit,
  onAddSubcategory,
  onMerge,
  onToggleArchive,
  onDelete,
}: CategoryCardProps) {
  const { currency } = useCurrency();
  const [expanded, setExpanded] = useState(node.children.length > 0 && node.children.length <= 3);
  const colorOption = getCategoryColorOption(node.color);
  const { metrics } = node;

  const statusText =
    metrics.status === 'exceeded'
      ? `Over by ${formatMoney(metrics.overBudgetMinor, { currency })}`
      : metrics.status === 'warning'
        ? `${formatMoney(metrics.remainingMinor ?? 0, { currency })} left`
        : metrics.status === 'normal'
          ? `of ${formatMoney(metrics.budgetMinor ?? 0, { currency })} budget`
          : 'No monthly budget';

  return (
    <motion.article
      variants={staggerItem}
      layout="position"
      className={cn(
        'glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors',
        node.isArchived && 'opacity-70',
      )}
    >
      {/* Top Row: Icon + Identity + Budget Progress Ring */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className={cn(
              'h-11 w-11 rounded-xl flex items-center justify-center shrink-0',
              colorOption.softBgClass,
              colorOption.textClass,
            )}
          >
            <CategoryIcon icon={node.icon} className="h-5 w-5" />
          </span>

          <div className="min-w-0">
            <h3 className="text-base font-semibold text-fg leading-snug truncate">{node.name}</h3>
            <p className="text-xs text-fg-muted mt-0.5 truncate">
              {node.children.length > 0
                ? `${node.children.length} ${node.children.length === 1 ? 'subcategory' : 'subcategories'}`
                : 'Top-level'}
              {node.isDefault ? ' · Default' : ''}
              {node.isArchived ? ' · Archived' : ''}
            </p>
          </div>
        </div>

        <BudgetProgressRing
          percent={metrics.utilizationPercent}
          status={metrics.status}
          tone={node.color}
        />
      </div>

      {/* Middle Row: Monthly Activity */}
      <div className="flex items-baseline justify-between gap-2 pt-1">
        <div>
          <p className="text-xs text-fg-muted">
            {node.type === 'income' ? 'Received this month' : 'Spent this month'}
          </p>
          <AmountText
            amountMinor={metrics.spentThisMonthMinor}
            type={
              metrics.spentThisMonthMinor === 0
                ? 'neutral'
                : node.type === 'income'
                  ? 'income'
                  : 'expense'
            }
            showSign={false}
            className="text-xl font-semibold mt-0.5 block"
          />
        </div>

        <div className="text-right min-w-0">
          <p
            className={cn(
              'text-xs font-medium tabular-nums truncate',
              metrics.status === 'exceeded'
                ? 'text-loss'
                : metrics.status === 'warning'
                  ? 'text-warning'
                  : 'text-fg-secondary',
            )}
          >
            {statusText}
          </p>
          <p className="text-[11px] text-fg-muted tabular-nums mt-0.5">
            {metrics.transactionCount}{' '}
            {metrics.transactionCount === 1 ? 'transaction' : 'transactions'}
          </p>
        </div>
      </div>

      {/* Subcategories List (Hairline-Separated, No Nested Cards) */}
      {node.children.length > 0 ? (
        <div className="border-t border-line pt-3 space-y-2">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="w-full flex items-center justify-between text-xs font-medium text-fg-secondary hover:text-fg transition-colors cursor-pointer"
          >
            <span>Subcategories ({node.children.length})</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {expanded ? (
            <ul className="divide-y divide-line">
              {node.children.map((child) => {
                const childColor = getCategoryColorOption(child.color);
                return (
                  <li
                    key={child.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          'h-6 w-6 rounded-md flex items-center justify-center shrink-0',
                          childColor.softBgClass,
                          childColor.textClass,
                        )}
                      >
                        <CategoryIcon icon={child.icon} className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-fg font-medium truncate">
                        {child.name}
                        {child.isArchived ? (
                          <span className="text-fg-muted font-normal"> · Archived</span>
                        ) : null}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-fg-secondary tabular-nums mr-1">
                        {formatMoney(child.metrics.spentThisMonthMinor, { currency })}
                      </span>
                      <button
                        type="button"
                        onClick={() => onEdit(child)}
                        aria-label={`Edit ${child.name}`}
                        className="h-7 w-7 rounded-md flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(child)}
                        aria-label={`Delete ${child.name}`}
                        className="h-7 w-7 rounded-md flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Card Footer Actions */}
      <div className="border-t border-line pt-3 flex items-center justify-between gap-1">
        {node.depth === 1 && !node.isArchived ? (
          <button
            type="button"
            onClick={() => onAddSubcategory(node)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add sub
          </button>
        ) : (
          <span className="text-xs text-fg-muted">
            {node.isArchived ? 'Archived' : 'Level 2'}
          </span>
        )}

        <div className="flex items-center gap-1">
          <Tooltip content="Edit category">
            <button
              type="button"
              onClick={() => onEdit(node)}
              aria-label={`Edit ${node.name}`}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Tooltip content="Merge into another category">
            <button
              type="button"
              onClick={() => onMerge(node)}
              aria-label={`Merge ${node.name}`}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <GitMerge className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Tooltip content={node.isArchived ? 'Unarchive category' : 'Archive category'}>
            <button
              type="button"
              onClick={() => onToggleArchive(node)}
              aria-label={node.isArchived ? `Unarchive ${node.name}` : `Archive ${node.name}`}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              {node.isArchived ? (
                <ArchiveRestore className="h-3.5 w-3.5" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )}
            </button>
          </Tooltip>

          <Tooltip content="Delete category">
            <button
              type="button"
              onClick={() => onDelete(node)}
              aria-label={`Delete ${node.name}`}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>
      </div>
    </motion.article>
  );
}
