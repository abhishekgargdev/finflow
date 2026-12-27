'use client';

import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import type { CurrencyCode } from '@/constants/currencies';
import {
  PAYMENT_METHOD_META,
  PAYMENT_METHODS,
  type ExpenseSortField,
  type PaymentMethod,
} from '@/constants/expenses';
import type { DateRangeValue } from '@/lib/date';
import type { AccountDTO } from '@/modules/accounts/schema';
import type { CategoryTreeNode, TagDTO } from '@/modules/categories/schema';

export interface ExpenseFilterState {
  search: string;
  dateRange: DateRangeValue | null;
  accountId: string;
  categoryId: string;
  paymentMethod: '' | PaymentMethod;
  tag: string;
  minAmount: number | null;
  maxAmount: number | null;
  sortBy: ExpenseSortField;
  sortOrder: 'asc' | 'desc';
}

export interface ExpenseFilterBarProps {
  filters: ExpenseFilterState;
  currency: CurrencyCode;
  accounts: readonly AccountDTO[];
  categories: readonly CategoryTreeNode[];
  tags: readonly TagDTO[];
  onChange: (next: ExpenseFilterState) => void;
  onReset: () => void;
}

const DEFAULT_RANGE: DateRangeValue = {
  from: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  to: new Date(),
};

const SORT_OPTIONS = [
  { value: 'date:desc', label: 'Newest first' },
  { value: 'date:asc', label: 'Oldest first' },
  { value: 'amount:desc', label: 'Highest amount' },
  { value: 'amount:asc', label: 'Lowest amount' },
  { value: 'merchant:asc', label: 'Merchant (A–Z)' },
];

export function ExpenseFilterBar({
  filters,
  currency,
  accounts,
  categories,
  tags,
  onChange,
  onReset,
}: ExpenseFilterBarProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
    filters.dateRange ||
    filters.accountId ||
    filters.categoryId ||
    filters.paymentMethod ||
    filters.tag ||
    filters.minAmount !== null ||
    filters.maxAmount !== null,
  );

  const accountOptions = [
    { value: '', label: 'All accounts' },
    ...accounts.map((acc) => ({ value: acc.id, label: acc.name })),
  ];

  const categoryOptions = [
    { value: '', label: 'All categories' },
    ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
  ];

  const paymentOptions = [
    { value: '', label: 'All methods' },
    ...PAYMENT_METHODS.map((method) => ({
      value: method,
      label: PAYMENT_METHOD_META[method].label,
    })),
  ];

  const tagOptions = [
    { value: '', label: 'All tags' },
    ...tags.map((t) => ({ value: t.name, label: `#${t.name}` })),
  ];

  return (
    <div className="glass-panel space-y-3 rounded-2xl p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <Input
            value={filters.search}
            onChange={(event) => onChange({ ...filters, search: event.target.value })}
            placeholder="Search merchant, notes, or #tag..."
            leftSlot={<Search className="h-4 w-4" />}
            aria-label="Search expenses"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DateRangePicker
            value={filters.dateRange ?? DEFAULT_RANGE}
            onChange={(range) => onChange({ ...filters, dateRange: range })}
          />

          <div className="min-w-[140px] flex-1 sm:w-40 sm:flex-none">
            <Select
              value={`${filters.sortBy}:${filters.sortOrder}`}
              onChange={(event) => {
                const [sortBy, sortOrder] = event.target.value.split(':') as [
                  ExpenseSortField,
                  'asc' | 'desc',
                ];
                onChange({ ...filters, sortBy, sortOrder });
              }}
              options={SORT_OPTIONS}
              aria-label="Sort expenses"
            />
          </div>

          <Button
            type="button"
            variant={advancedOpen ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setAdvancedOpen((prev) => !prev)}
            leftIcon={<SlidersHorizontal className="h-4 w-4" />}
          >
            Filters
          </Button>

          {hasActiveFilters ? (
            <Button
              type="button"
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

      {advancedOpen ? (
        <div className="grid grid-cols-1 gap-3 border-t border-line pt-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Select
            value={filters.accountId}
            onChange={(event) => onChange({ ...filters, accountId: event.target.value })}
            options={accountOptions}
            aria-label="Filter by account"
          />
          <Select
            value={filters.categoryId}
            onChange={(event) => onChange({ ...filters, categoryId: event.target.value })}
            options={categoryOptions}
            aria-label="Filter by category"
          />
          <Select
            value={filters.paymentMethod}
            onChange={(event) =>
              onChange({
                ...filters,
                paymentMethod: event.target.value as '' | PaymentMethod,
              })
            }
            options={paymentOptions}
            aria-label="Filter by payment method"
          />
          <Select
            value={filters.tag}
            onChange={(event) => onChange({ ...filters, tag: event.target.value })}
            options={tagOptions}
            aria-label="Filter by tag"
          />
          <MoneyInput
            value={filters.minAmount}
            onChange={(minor) => onChange({ ...filters, minAmount: minor })}
            currency={currency}
            placeholder="Min amount"
          />
          <MoneyInput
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
