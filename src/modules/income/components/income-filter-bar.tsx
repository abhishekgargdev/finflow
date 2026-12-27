'use client';

import { Filter, RotateCcw, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import type { CurrencyCode } from '@/constants/currencies';
import {
  INCOME_STATUS_META,
  INCOME_STATUSES,
  type IncomeSortField,
  type IncomeStatus,
} from '@/constants/income';
import type { DateRangeValue } from '@/lib/date';
import type { AccountDTO } from '@/modules/accounts/schema';
import type { CategoryTreeNode, TagDTO } from '@/modules/categories/schema';

export interface IncomeFilterState {
  search: string;
  dateRange: DateRangeValue | null;
  accountId: string;
  categoryId: string;
  tag: string;
  status: '' | IncomeStatus;
  minAmount: number | null;
  maxAmount: number | null;
  sortBy: IncomeSortField;
  sortOrder: 'asc' | 'desc';
}

export interface IncomeFilterBarProps {
  filters: IncomeFilterState;
  onChange: (next: IncomeFilterState) => void;
  onReset: () => void;
  accounts: readonly AccountDTO[];
  incomeCategories: readonly CategoryTreeNode[];
  tags: readonly TagDTO[];
  currency: CurrencyCode;
}

const DEFAULT_RANGE: DateRangeValue = {
  from: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  to: new Date(),
};

export function IncomeFilterBar({
  filters,
  onChange,
  onReset,
  accounts,
  incomeCategories,
  tags,
  currency,
}: IncomeFilterBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const flatCategories = incomeCategories.flatMap((parent) => [
    { id: parent.id, label: parent.name },
    ...parent.children.map((child) => ({
      id: child.id,
      label: `${parent.name} / ${child.name}`,
    })),
  ]);

  const hasActiveFilters = Boolean(
    filters.search ||
    filters.dateRange ||
    filters.accountId ||
    filters.categoryId ||
    filters.tag ||
    filters.status ||
    filters.minAmount !== null ||
    filters.maxAmount !== null,
  );

  return (
    <div className="glass-panel space-y-3 rounded-2xl p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <Input
            value={filters.search}
            onChange={(event) => onChange({ ...filters, search: event.target.value })}
            placeholder="Search source, notes, or tags..."
            leftSlot={<Search className="h-4 w-4" />}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <DateRangePicker
            value={filters.dateRange ?? DEFAULT_RANGE}
            onChange={(nextRange) => onChange({ ...filters, dateRange: nextRange })}
          />

          <div className="min-w-[140px] flex-1 sm:w-40 sm:flex-none">
            <Select
              aria-label="Sort income"
              value={`${filters.sortBy}:${filters.sortOrder}`}
              onChange={(event) => {
                const [sortBy, sortOrder] = event.target.value.split(':') as [
                  IncomeSortField,
                  'asc' | 'desc',
                ];
                onChange({ ...filters, sortBy, sortOrder });
              }}
              options={[
                { value: 'date:desc', label: 'Newest first' },
                { value: 'date:asc', label: 'Oldest first' },
                { value: 'amount:desc', label: 'Highest amount' },
                { value: 'amount:asc', label: 'Lowest amount' },
                { value: 'title:asc', label: 'Source A–Z' },
              ]}
              className="w-full"
            />
          </div>

          <Button
            variant={showAdvanced ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setShowAdvanced((prev) => !prev)}
            leftIcon={<Filter className="h-3.5 w-3.5" />}
          >
            Filters
          </Button>

          {hasActiveFilters ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onReset}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Reset
            </Button>
          ) : null}
        </div>
      </div>

      {showAdvanced ? (
        <div className="grid grid-cols-1 gap-3 border-t border-line pt-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Select
            aria-label="Filter by account"
            value={filters.accountId}
            onChange={(event) => onChange({ ...filters, accountId: event.target.value })}
            options={[
              { value: '', label: 'All accounts' },
              ...accounts.map((acc) => ({ value: acc.id, label: acc.name })),
            ]}
          />

          <Select
            aria-label="Filter by category"
            value={filters.categoryId}
            onChange={(event) => onChange({ ...filters, categoryId: event.target.value })}
            options={[
              { value: '', label: 'All categories' },
              ...flatCategories.map((cat) => ({ value: cat.id, label: cat.label })),
            ]}
          />

          <Select
            aria-label="Filter by tag"
            value={filters.tag}
            onChange={(event) => onChange({ ...filters, tag: event.target.value })}
            options={[
              { value: '', label: 'All tags' },
              ...tags.map((tag) => ({ value: tag.name, label: `#${tag.name}` })),
            ]}
          />

          <Select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(event) =>
              onChange({ ...filters, status: event.target.value as '' | IncomeStatus })
            }
            options={[
              { value: '', label: 'All statuses' },
              ...INCOME_STATUSES.map((status) => ({
                value: status,
                label: INCOME_STATUS_META[status].label,
              })),
            ]}
          />

          <MoneyInput
            aria-label="Minimum amount"
            value={filters.minAmount}
            onChange={(minor) => onChange({ ...filters, minAmount: minor })}
            currency={currency}
            placeholder="Min amount"
          />

          <MoneyInput
            aria-label="Maximum amount"
            value={filters.maxAmount}
            onChange={(minor) => onChange({ ...filters, maxAmount: minor })}
            currency={currency}
            placeholder="Max amount"
          />
        </div>
      ) : null}
    </div>
  );
}
