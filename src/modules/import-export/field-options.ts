import { ACCOUNT_TYPE_MAP, type AccountType } from '@/constants/accounts';
import { CATEGORY_COLOR_OPTIONS, CATEGORY_ICON_OPTIONS } from '@/constants/categories';
import { CURRENCIES, type CurrencyCode } from '@/constants/currencies';
import { PAYMENT_METHOD_META, type PaymentMethod } from '@/constants/expenses';
import type { ImportColumnDefinition, ImportEntityType } from '@/constants/import-export';
import {
  INCOME_STATUS_META,
  RECURRENCE_FREQUENCY_LABELS,
  type IncomeStatus,
  type RecurrenceFrequency,
} from '@/constants/income';
import { ASSET_TYPE_LABELS, INVESTMENT_EXCHANGES, type AssetType } from '@/constants/investments';
import {
  LOAN_DIRECTION_LABELS,
  LOAN_EMI_FREQUENCY_LABELS,
  LOAN_INTEREST_TYPE_LABELS,
  LOAN_STATUS_LABELS,
  type LoanDirection,
  type LoanEmiFrequency,
  type LoanInterestType,
  type LoanStatus,
} from '@/constants/loans';

export interface ImportFieldOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ImportFieldLookupContext {
  existingAccounts: ReadonlyArray<{ id: string; name: string; type: string; currency: string }>;
  existingCategories: ReadonlyArray<{ id: string; name: string; type: string }>;
  rowValues?: Record<string, string>;
}

export interface ResolvedImportFieldOptions {
  options: ImportFieldOption[];
  placeholder?: string;
  allowEmpty: boolean;
}

function titleCaseToken(value: string): string {
  return value
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function formatEnumOptionLabel(
  targetType: ImportEntityType,
  fieldKey: string,
  value: string,
): string {
  if (fieldKey === 'currency') {
    const config = CURRENCIES[value as CurrencyCode];
    return config ? `${value} — ${config.name}` : value;
  }

  if (fieldKey === 'paymentMethod') {
    return PAYMENT_METHOD_META[value as PaymentMethod]?.label ?? titleCaseToken(value);
  }

  if (fieldKey === 'recurrenceFrequency') {
    return RECURRENCE_FREQUENCY_LABELS[value as RecurrenceFrequency] ?? titleCaseToken(value);
  }

  if (targetType === 'income' && fieldKey === 'status') {
    return INCOME_STATUS_META[value as IncomeStatus]?.label ?? titleCaseToken(value);
  }

  if (targetType === 'accounts' && fieldKey === 'type') {
    return ACCOUNT_TYPE_MAP[value as AccountType]?.label ?? titleCaseToken(value);
  }

  if (targetType === 'categories' && fieldKey === 'type') {
    return value === 'income' ? 'Income' : value === 'expense' ? 'Expense' : titleCaseToken(value);
  }

  if (targetType === 'loans') {
    if (fieldKey === 'direction') {
      return LOAN_DIRECTION_LABELS[value as LoanDirection] ?? titleCaseToken(value);
    }
    if (fieldKey === 'interestType') {
      return LOAN_INTEREST_TYPE_LABELS[value as LoanInterestType] ?? titleCaseToken(value);
    }
    if (fieldKey === 'status') {
      return LOAN_STATUS_LABELS[value as LoanStatus] ?? titleCaseToken(value);
    }
    if (fieldKey === 'emiFrequency') {
      return LOAN_EMI_FREQUENCY_LABELS[value as LoanEmiFrequency] ?? titleCaseToken(value);
    }
  }

  if (targetType === 'investments' && fieldKey === 'assetType') {
    return ASSET_TYPE_LABELS[value as AssetType] ?? titleCaseToken(value);
  }

  return titleCaseToken(value);
}

function dedupeOptionsByValue(options: ImportFieldOption[]): ImportFieldOption[] {
  const seen = new Set<string>();
  const result: ImportFieldOption[] = [];
  for (const opt of options) {
    if (seen.has(opt.value)) continue;
    seen.add(opt.value);
    result.push(opt);
  }
  return result;
}

/**
 * Cheap check used by non-editing preview cells to show a dropdown affordance icon.
 */
export function hasImportFieldDropdown(
  targetType: ImportEntityType,
  col: ImportColumnDefinition,
): boolean {
  if (col.dataType === 'enum' && (col.allowedValues?.length ?? 0) > 0) return true;
  if (col.dataType === 'boolean') return true;
  if (col.lookupSource) return true;
  if (
    targetType === 'categories' &&
    (col.key === 'icon' || col.key === 'color' || col.key === 'parentCategory')
  ) {
    return true;
  }
  if (targetType === 'investments' && col.key === 'exchange') return true;
  return false;
}

/**
 * Resolves dropdown options for constrained import fields (enums, booleans,
 * workspace account/category lookups, category icon/color/parent, and exchanges).
 *
 * Returns `null` when the column should use a free-text input (including when a
 * lookup source currently has zero workspace records to choose from).
 */
export function getImportFieldOptions(
  targetType: ImportEntityType,
  col: ImportColumnDefinition,
  context: ImportFieldLookupContext,
  currentValue: string,
): ResolvedImportFieldOptions | null {
  let baseOptions: ImportFieldOption[] | null = null;
  let allowEmpty = !col.required;

  if (col.lookupSource === 'accounts') {
    baseOptions = context.existingAccounts.map((acc) => {
      const typeLabel = ACCOUNT_TYPE_MAP[acc.type as AccountType]?.label ?? acc.type;
      return {
        value: acc.name,
        label: `${acc.name} (${typeLabel})`,
      };
    });
    if (baseOptions.length === 0 && !currentValue) return null;
  } else if (col.lookupSource === 'income_categories') {
    baseOptions = context.existingCategories
      .filter((cat) => cat.type === 'income')
      .map((cat) => ({ value: cat.name, label: cat.name }));
    if (baseOptions.length === 0 && !currentValue) return null;
  } else if (col.lookupSource === 'expense_categories') {
    const expenseCats = context.existingCategories
      .filter((cat) => cat.type === 'expense')
      .map((cat) => ({ value: cat.name, label: cat.name }));
    if (targetType === 'budgets' && col.key === 'category') {
      baseOptions = [{ value: 'Overall', label: 'Overall (All Categories)' }, ...expenseCats];
      allowEmpty = true;
    } else {
      baseOptions = expenseCats;
      if (baseOptions.length === 0 && !currentValue) return null;
    }
  } else if (targetType === 'categories' && col.key === 'parentCategory') {
    const rawType = (context.rowValues?.type ?? '').trim().toLowerCase();
    const rowName = (context.rowValues?.name ?? '').trim().toLowerCase();
    const typeFilter = rawType === 'income' || rawType === 'expense' ? rawType : null;
    baseOptions = context.existingCategories
      .filter((cat) => {
        if (typeFilter && cat.type !== typeFilter) return false;
        if (rowName && cat.name.trim().toLowerCase() === rowName) return false;
        return true;
      })
      .map((cat) => ({
        value: cat.name,
        label: typeFilter ? cat.name : `${cat.name} (${cat.type})`,
      }));
    if (baseOptions.length === 0 && !currentValue) return null;
  } else if (targetType === 'categories' && col.key === 'icon') {
    baseOptions = CATEGORY_ICON_OPTIONS.map((opt) => ({
      value: opt.key,
      label: `${opt.label} (${opt.key})`,
    }));
  } else if (targetType === 'categories' && col.key === 'color') {
    baseOptions = CATEGORY_COLOR_OPTIONS.map((opt) => ({
      value: opt.key,
      label: opt.label,
    }));
  } else if (targetType === 'investments' && col.key === 'exchange') {
    baseOptions = INVESTMENT_EXCHANGES.map((exchange) => ({
      value: exchange,
      label: exchange,
    }));
  } else if (col.dataType === 'boolean') {
    baseOptions = [
      { value: 'true', label: 'Yes (true)' },
      { value: 'false', label: 'No (false)' },
    ];
  } else if (col.dataType === 'enum' && col.allowedValues && col.allowedValues.length > 0) {
    baseOptions = col.allowedValues.map((val) => ({
      value: val,
      label: formatEnumOptionLabel(targetType, col.key, val),
    }));
  }

  if (!baseOptions) return null;

  const deduped = dedupeOptionsByValue(baseOptions);

  // Preserve an existing raw value (e.g. typo, alias, or new account/category to create in Step 5)
  // so opening the dropdown never silently misrepresents or overwrites the cell.
  if (currentValue && !deduped.some((opt) => opt.value === currentValue)) {
    deduped.unshift({
      value: currentValue,
      label: `${currentValue} (current)`,
    });
  }

  if (allowEmpty) {
    if (!deduped.some((opt) => opt.value === '')) {
      const emptyLabel =
        targetType === 'budgets' && col.key === 'category' ? 'Overall (default)' : '— None —';
      deduped.unshift({ value: '', label: emptyLabel });
    }
    return { options: deduped, allowEmpty: true };
  }

  return {
    options: deduped,
    placeholder: currentValue ? undefined : `Select ${col.label.toLowerCase()}`,
    allowEmpty: false,
  };
}
