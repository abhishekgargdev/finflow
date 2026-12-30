import { describe, expect, it } from 'vitest';
import {
  IMPORT_COLUMN_DEFINITIONS,
  IMPORT_ENTITY_META,
  IMPORT_ENTITY_TYPES,
} from '@/constants/import-export';
import { generateTemplateWorkbookBuffer, parseUploadedSpreadsheet } from '../excel';
import { validateImportRows } from '../mapper';

describe('Excel import templates round-trip parity', () => {
  it('generates an all-modules workbook where every column maps and every example row validates with zero errors', async () => {
    const lookups = {
      accounts: ['HDFC Savings', 'ICICI Amazon Pay Card'],
      incomeCategories: ['Salary', 'Freelance', 'Consulting'],
      expenseCategories: ['Food & Dining', 'Groceries'],
      defaultCurrency: 'INR',
    };

    const buffer = await generateTemplateWorkbookBuffer('all', lookups);

    const knownAccountsByKey = new Map(
      lookups.accounts.map((name, idx) => [
        name.toLowerCase(),
        { id: `acc-${idx}`, name, type: idx === 1 ? 'credit_card' : 'bank', currency: 'INR' },
      ]),
    );
    const knownCategoriesByKey = new Map<string, { id: string; name: string; type: string }>([
      ...lookups.incomeCategories.map(
        (name, idx): [string, { id: string; name: string; type: string }] => [
          `income:${name.toLowerCase()}`,
          { id: `inc-${idx}`, name, type: 'income' },
        ],
      ),
      ...lookups.expenseCategories.map(
        (name, idx): [string, { id: string; name: string; type: string }] => [
          `expense:${name.toLowerCase()}`,
          { id: `exp-${idx}`, name, type: 'expense' },
        ],
      ),
    ]);

    for (const entity of IMPORT_ENTITY_TYPES) {
      const sheetName = IMPORT_ENTITY_META[entity].sheetName;
      const parsed = await parseUploadedSpreadsheet(
        buffer,
        'finflow-template-all.xlsx',
        entity,
        sheetName,
      );

      // Every visible data sheet excludes Instructions and Summary
      expect(parsed.sheets).not.toContain('Instructions');
      expect(parsed.sheets).not.toContain('Summary');

      // Every column in IMPORT_COLUMN_DEFINITIONS is present and auto-mapped
      const defs = IMPORT_COLUMN_DEFINITIONS[entity];
      expect(parsed.headers.length).toBe(defs.length);
      for (const def of defs) {
        expect(parsed.suggestedMapping[def.key], `${entity}.${def.key} must auto-map`).toBeTruthy();
      }

      // Every example row passes Zod validation with 0 errors
      const validation = validateImportRows(entity, parsed.rows, parsed.suggestedMapping, [], {
        defaultCurrency: 'INR',
        knownAccountsByKey,
        knownCategoriesByKey,
        existingDuplicateIds: new Map(),
      });
      expect(
        validation.summary.errorCount,
        `${entity} example rows failed: ${JSON.stringify(validation.rows.flatMap((r) => r.issues))}`,
      ).toBe(0);
    }
  });
});
