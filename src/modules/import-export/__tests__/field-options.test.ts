import { describe, expect, it } from 'vitest';
import { IMPORT_COLUMN_DEFINITIONS, type ImportEntityType } from '@/constants/import-export';
import { getImportFieldOptions, hasImportFieldDropdown } from '../field-options';

function getCol(targetType: ImportEntityType, key: string) {
  const def = IMPORT_COLUMN_DEFINITIONS[targetType].find((d) => d.key === key);
  if (!def) {
    throw new Error(`Missing column definition: ${targetType}.${key}`);
  }
  return def;
}

const SAMPLE_CONTEXT = {
  existingAccounts: [
    { id: 'acc-1', name: 'HDFC Savings', type: 'savings', currency: 'INR' },
    { id: 'acc-2', name: 'Axis Credit Card', type: 'credit_card', currency: 'INR' },
  ],
  existingCategories: [
    { id: 'cat-1', name: 'Salary', type: 'income' },
    { id: 'cat-2', name: 'Freelance', type: 'income' },
    { id: 'cat-3', name: 'Food & Dining', type: 'expense' },
    { id: 'cat-4', name: 'Transport', type: 'expense' },
  ],
};

describe('getImportFieldOptions', () => {
  it('returns dropdown options with human-readable labels for enum fields', () => {
    const resolved = getImportFieldOptions(
      'expenses',
      getCol('expenses', 'paymentMethod'),
      SAMPLE_CONTEXT,
      'upi',
    );
    expect(resolved).not.toBeNull();
    expect(resolved?.allowEmpty).toBe(true);
    expect(resolved?.options.some((o) => o.value === 'upi' && o.label === 'UPI')).toBe(true);
    expect(
      resolved?.options.some((o) => o.value === 'card' && o.label === 'Debit / Credit Card'),
    ).toBe(true);
    expect(resolved?.options.some((o) => o.value === '')).toBe(true);
  });

  it('returns Yes/No dropdown options for boolean fields', () => {
    const resolved = getImportFieldOptions(
      'income',
      getCol('income', 'isRecurring'),
      SAMPLE_CONTEXT,
      'false',
    );
    expect(resolved?.options).toEqual([
      { value: '', label: '— None —' },
      { value: 'true', label: 'Yes (true)' },
      { value: 'false', label: 'No (false)' },
    ]);
  });

  it('populates account and type-filtered category lookups from workspace context', () => {
    const acc = getImportFieldOptions(
      'expenses',
      getCol('expenses', 'account'),
      SAMPLE_CONTEXT,
      'HDFC Savings',
    );
    expect(acc?.options.map((o) => o.value)).toEqual(['HDFC Savings', 'Axis Credit Card']);
    expect(acc?.options[0]?.label).toBe('HDFC Savings (Savings Account)');

    const incCat = getImportFieldOptions(
      'income',
      getCol('income', 'category'),
      SAMPLE_CONTEXT,
      '',
    );
    expect(incCat?.options.map((o) => o.value)).toEqual(['Salary', 'Freelance']);
    expect(incCat?.placeholder).toBe('Select category');

    const expCat = getImportFieldOptions(
      'expenses',
      getCol('expenses', 'category'),
      SAMPLE_CONTEXT,
      'Food & Dining',
    );
    expect(expCat?.options.map((o) => o.value)).toEqual(['Food & Dining', 'Transport']);
  });

  it('includes Overall option for budgets.category and allows empty default', () => {
    const resolved = getImportFieldOptions(
      'budgets',
      getCol('budgets', 'category'),
      SAMPLE_CONTEXT,
      'Overall',
    );
    expect(resolved?.allowEmpty).toBe(true);
    expect(resolved?.options.map((o) => o.value)).toEqual([
      '',
      'Overall',
      'Food & Dining',
      'Transport',
    ]);
  });

  it('preserves unrecognized current values so dropdowns never silently overwrite typos', () => {
    const resolved = getImportFieldOptions(
      'loans',
      getCol('loans', 'direction'),
      SAMPLE_CONTEXT,
      'given-invalid',
    );
    expect(resolved?.options[0]).toEqual({
      value: 'given-invalid',
      label: 'given-invalid (current)',
    });
    expect(resolved?.options.some((o) => o.value === 'lent' && o.label === 'I Lent')).toBe(true);
  });

  it('provides dropdowns for category icon, color, and type-filtered parentCategory', () => {
    const icon = getImportFieldOptions(
      'categories',
      getCol('categories', 'icon'),
      SAMPLE_CONTEXT,
      'folder',
    );
    expect(icon?.options.some((o) => o.value === 'utensils')).toBe(true);

    const color = getImportFieldOptions(
      'categories',
      getCol('categories', 'color'),
      SAMPLE_CONTEXT,
      'sky',
    );
    expect(color?.options.some((o) => o.value === 'emerald' && o.label === 'Emerald')).toBe(true);

    const parent = getImportFieldOptions(
      'categories',
      getCol('categories', 'parentCategory'),
      { ...SAMPLE_CONTEXT, rowValues: { type: 'expense', name: 'Transport' } },
      '',
    );
    expect(parent?.options.map((o) => o.value)).toEqual(['', 'Food & Dining']);
  });

  it('returns null for free-text/money/date fields and empty lookup sources with no value', () => {
    expect(
      getImportFieldOptions('expenses', getCol('expenses', 'merchant'), SAMPLE_CONTEXT, 'Swiggy'),
    ).toBeNull();
    expect(
      getImportFieldOptions('expenses', getCol('expenses', 'amount'), SAMPLE_CONTEXT, '450'),
    ).toBeNull();
    expect(hasImportFieldDropdown('expenses', getCol('expenses', 'date'))).toBe(false);
    expect(hasImportFieldDropdown('expenses', getCol('expenses', 'paymentMethod'))).toBe(true);
    expect(
      getImportFieldOptions(
        'expenses',
        getCol('expenses', 'account'),
        { existingAccounts: [], existingCategories: [] },
        '',
      ),
    ).toBeNull();
  });
});
