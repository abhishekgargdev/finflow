import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  IMPORT_COLUMN_DEFINITIONS,
  IMPORT_ENTITY_META,
  IMPORT_ENTITY_TYPES,
} from '@/constants/import-export';
import {
  generateExportWorkbookBuffer,
  generateTemplateWorkbookBuffer,
  parseUploadedSpreadsheet,
} from '../excel';
import {
  buildDuplicateKey,
  normalizeCategoryColor,
  normalizeCategoryIcon,
  validateImportRows,
} from '../mapper';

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

  it('handles sparse blank header columns, duplicate headers, banner rows, and formula errors', async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Expenses');

    // Merged banner row + blank row before real headers
    sheet.mergeCells('A1:G1');
    sheet.getCell('A1').value = 'Monthly Expense Export';
    // Row 2 intentionally blank
    // Row 3 has blank Col A, blank Col D, duplicate "Notes" columns
    const headerRow = sheet.getRow(3);
    headerRow.getCell(2).value = 'Date';
    headerRow.getCell(3).value = 'Merchant';
    // Col 4 intentionally blank
    headerRow.getCell(5).value = 'Amount';
    headerRow.getCell(6).value = 'Notes';
    headerRow.getCell(7).value = 'Notes';

    const dataRow = sheet.getRow(4);
    dataRow.getCell(2).value = new Date('2026-04-10T00:00:00.000Z');
    dataRow.getCell(3).value = {
      text: { richText: [{ text: 'Swiggy' }] },
      hyperlink: 'https://swiggy.com',
    } as unknown as ExcelJS.CellValue;
    dataRow.getCell(4).value = { formula: '1/0', result: { error: '#DIV/0!' } };
    dataRow.getCell(5).value = 450.25;
    dataRow.getCell(6).value = 'Lunch';
    dataRow.getCell(7).value = 'Team';

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const parsed = await parseUploadedSpreadsheet(buf, 'banner.xlsx', 'expenses');

    // Dense headers with no undefined entries and deduplicated names
    expect(parsed.headers).toEqual([
      'Column 1',
      'Date',
      'Merchant',
      'Column 4',
      'Amount',
      'Notes',
      'Notes (2)',
    ]);
    expect(parsed.headers.every((h) => typeof h === 'string' && h.length > 0)).toBe(true);
    expect(parsed.suggestedMapping.date).toBe('Date');
    expect(parsed.suggestedMapping.merchant).toBe('Merchant');
    expect(parsed.suggestedMapping.amount).toBe('Amount');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].cells.Date).toBe('2026-04-10');
    expect(parsed.rows[0].cells.Merchant).toBe('Swiggy');
    expect(parsed.rows[0].cells['Column 4']).toBe('');
    expect(parsed.rows[0].cells.Amount).toBe('450.25');
    expect(parsed.rows[0].cells.Notes).toBe('Lunch');
    expect(parsed.rows[0].cells['Notes (2)']).toBe('Team');
  });

  it('round-trips generateExportWorkbookBuffer without importing Summary or TOTAL rows', async () => {
    const buf = await generateExportWorkbookBuffer(
      [
        {
          name: 'Expenses',
          summaryTotalMajor: 500,
          columns: [
            { key: 'date', header: 'Date', type: 'date' },
            { key: 'merchant', header: 'Merchant', type: 'text' },
            { key: 'amount', header: 'Amount', type: 'money', sumInTotals: true },
            { key: 'account', header: 'Account', type: 'text' },
            { key: 'category', header: 'Category', type: 'text' },
          ],
          rows: [
            {
              date: '2026-04-02',
              merchant: 'BigBasket',
              amount: 500,
              account: 'HDFC Savings',
              category: 'Groceries',
            },
          ],
        },
      ],
      { exportedBy: 'test@example.com', currency: 'INR', filtersLabel: 'None' },
    );

    const parsed = await parseUploadedSpreadsheet(buf, 'export.xlsx', 'expenses');
    expect(parsed.sheets).toEqual(['Expenses']);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].cells.Merchant).toBe('BigBasket');
    expect(parsed.rows[0].cells.Amount).toBe('500');
  });

  it('normalizes common category icon/color aliases and falls back with warnings instead of failing rows', () => {
    expect(normalizeCategoryColor('yellow')).toEqual({ color: 'amber', usedFallback: false });
    expect(normalizeCategoryColor('purple')).toEqual({ color: 'violet', usedFallback: false });
    expect(normalizeCategoryColor('blue')).toEqual({ color: 'sky', usedFallback: false });
    expect(normalizeCategoryIcon('sparkles')).toEqual({ icon: 'heart', usedFallback: false });
    expect(normalizeCategoryIcon('users')).toEqual({ icon: 'heart', usedFallback: false });
    expect(normalizeCategoryIcon('book-open')).toEqual({
      icon: 'graduation-cap',
      usedFallback: false,
    });
    expect(normalizeCategoryIcon('banknote')).toEqual({ icon: 'wallet', usedFallback: false });

    const validation = validateImportRows(
      'categories',
      [
        {
          rowNumber: 2,
          cells: {
            Name: 'Bills & Utilities',
            Type: 'expense',
            Budget: '5000',
            Icon: 'zap',
            Color: 'yellow',
          },
        },
        {
          rowNumber: 3,
          cells: {
            Name: 'Custom Bucket',
            Type: 'expense',
            Budget: '',
            Icon: 'unknown-icon-xyz',
            Color: 'chartreuse-xyz',
          },
        },
      ],
      { name: 'Name', type: 'Type', budget: 'Budget', icon: 'Icon', color: 'Color' },
      [],
      {
        defaultCurrency: 'INR',
        knownAccountsByKey: new Map(),
        knownCategoriesByKey: new Map(),
        existingDuplicateIds: new Map(),
      },
    );

    expect(validation.summary.errorCount).toBe(0);
    expect(validation.rows[0].normalized?.color).toBe('amber');
    expect(validation.rows[1].normalized?.icon).toBe('folder');
    expect(validation.rows[1].normalized?.color).toBe('sky');
    expect(validation.rows[1].status).toBe('warning');
  });

  it('distinguishes investment holdings with the same truncated symbol prefix but different names', () => {
    const key1 = buildDuplicateKey('investments', {
      assetType: 'mutual_fund',
      symbol: 'ICICIPRUDENTIA',
      exchange: 'AMFI',
      name: 'Icici Prudential Money Market Direct Growth',
    });
    const key2 = buildDuplicateKey('investments', {
      assetType: 'mutual_fund',
      symbol: 'ICICIPRUDENTIA',
      exchange: 'AMFI',
      name: 'Icici Prudential Liquid Fund Direct Plan Growth',
    });
    expect(key1).not.toBe(key2);
  });
});
