import { describe, expect, it } from 'bun:test';
import ExcelJS from 'exceljs';
import {
  createCsvReadableStream,
  formatCsvCell,
  parseCsvText,
  sanitizeSpreadsheetCell,
} from '../csv';
import {
  generateErrorReportBuffer,
  generateExportWorkbookBuffer,
  generateTemplateWorkbookBuffer,
  parseUploadedSpreadsheet,
  validateUploadedSpreadsheetFile,
} from '../excel';
import {
  autoMapColumns,
  buildDuplicateKey,
  parseFlexibleDate,
  parseMoneyToMinor,
  validateImportRows,
} from '../mapper';
import { jsonBackupEnvelopeSchema } from '../schema';

async function readStreamToString(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
  let output = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    output += decoder.decode(value, { stream: true });
  }
  return output + decoder.decode();
}

describe('Import/Export CSV engine & formula injection protection', () => {
  it('neutralizes formula-injection prefixes on text cells', () => {
    expect(sanitizeSpreadsheetCell('=CMD|"/C calc"!A0')).toBe('\'=CMD|"/C calc"!A0');
    expect(sanitizeSpreadsheetCell('+SUM(A1:A5)')).toBe("'+SUM(A1:A5)");
    expect(sanitizeSpreadsheetCell('-10+20')).toBe("'-10+20");
    expect(sanitizeSpreadsheetCell('@HYPERLINK("http://evil")')).toBe('\'@HYPERLINK("http://evil")');
    expect(sanitizeSpreadsheetCell('Swiggy Order')).toBe('Swiggy Order');
    expect(formatCsvCell('=1+1', false)).toBe("'=1+1");
    expect(formatCsvCell(-250.5, true)).toBe('-250.5');
  });

  it('parses RFC-4180 CSV with BOM, quoted commas, escaped quotes, and CRLF', () => {
    const csv = '\uFEFFDate,Merchant,Amount,Notes\r\n2026-04-01,"Cafe, ""Blue"" Tokai",450.50,"Coffee, pastry"\r\n2026-04-02,Uber,210,Airport\n';
    const rows = parseCsvText(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual(['Date', 'Merchant', 'Amount', 'Notes']);
    expect(rows[1]).toEqual(['2026-04-01', 'Cafe, "Blue" Tokai', '450.50', 'Coffee, pastry']);
    expect(rows[2]).toEqual(['2026-04-02', 'Uber', '210', 'Airport']);
  });

  it('streams large CSV exports with UTF-8 BOM and formula sanitization', async () => {
    const stream = createCsvReadableStream(
      ['Date', 'Merchant', 'Amount'],
      [
        ['2026-04-01', '=EVIL()', 450.25],
        ['2026-04-02', 'Blinkit, Groceries', 1200],
      ],
      new Set([2]),
    );
    const text = await readStreamToString(stream);
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).toContain("'=EVIL(),450.25");
    expect(text).toContain('"Blinkit, Groceries",1200');
  });
});

describe('Import/Export mapper, parsers, and Zod validation engine', () => {
  it('auto-maps spreadsheet headers via exact and synonym matching', () => {
    const mapping = autoMapColumns('expenses', [
      'Txn Date',
      'Vendor',
      'Debit',
      'Paid From',
      'Expense Category',
      'Mode',
      'Memo',
    ]);
    expect(mapping.date).toBe('Txn Date');
    expect(mapping.merchant).toBe('Vendor');
    expect(mapping.amount).toBe('Debit');
    expect(mapping.account).toBe('Paid From');
    expect(mapping.category).toBe('Expense Category');
    expect(mapping.paymentMethod).toBe('Mode');
    expect(mapping.notes).toBe('Memo');
  });

  it('parses flexible dates and integer minor-unit currency values accurately', () => {
    expect(parseFlexibleDate('2026-04-15')).toBe('2026-04-15');
    expect(parseFlexibleDate('15/04/2026')).toBe('2026-04-15');
    expect(parseFlexibleDate('2026-04-15T10:30:00.000Z')).toBe('2026-04-15');
    expect(parseFlexibleDate('not-a-date')).toBeNull();

    expect(parseMoneyToMinor('₹1,250.50', 'INR')).toBe(125050);
    expect(parseMoneyToMinor('19.99', 'USD')).toBe(1999);
    expect(parseMoneyToMinor('abc', 'INR')).toBeNull();
  });

  it('validates rows with Zod, flags duplicates, and surfaces unknown accounts/categories', () => {
    const existingDupKey = buildDuplicateKey('expenses', {
      date: '2026-04-01',
      amountMinor: 45000,
      merchant: 'Swiggy',
      accountName: 'HDFC Savings',
    })!;

    const result = validateImportRows(
      'expenses',
      [
        {
          rowNumber: 2,
          cells: {
            Date: '2026-04-01',
            Merchant: 'Swiggy',
            Amount: '450.00',
            Account: 'HDFC Savings',
            Category: 'Food & Dining',
            Method: 'upi',
          },
        },
        {
          rowNumber: 3,
          cells: {
            Date: '2026-04-02',
            Merchant: 'Apple Store',
            Amount: '2500.00',
            Account: 'New Amex Card',
            Category: 'Gadgets',
            Method: 'card',
          },
        },
        {
          rowNumber: 4,
          cells: {
            Date: 'invalid',
            Merchant: '',
            Amount: '-50',
            Account: 'HDFC Savings',
            Category: 'Food & Dining',
            Method: 'upi',
          },
        },
      ],
      {
        date: 'Date',
        merchant: 'Merchant',
        amount: 'Amount',
        account: 'Account',
        category: 'Category',
        paymentMethod: 'Method',
      },
      [],
      {
        defaultCurrency: 'INR',
        knownAccountsByKey: new Map([
          ['hdfc savings', { id: 'acc1', name: 'HDFC Savings', type: 'bank', currency: 'INR' }],
        ]),
        knownCategoriesByKey: new Map([
          ['expense:food & dining', { id: 'cat1', name: 'Food & Dining', type: 'expense' }],
        ]),
        existingDuplicateIds: new Map([[existingDupKey, 'exp_existing_1']]),
      },
    );

    expect(result.summary.totalRows).toBe(3);
    expect(result.summary.duplicateCount).toBe(1);
    expect(result.summary.errorCount).toBe(1);
    expect(result.rows[0].isDuplicate).toBe(true);
    expect(result.rows[0].duplicateMatchId).toBe('exp_existing_1');
    expect(result.unknownAccounts).toHaveLength(1);
    expect(result.unknownAccounts[0].name).toBe('New Amex Card');
    expect(result.unknownCategories).toHaveLength(1);
    expect(result.unknownCategories[0].name).toBe('Gadgets');
    expect(result.rows[2].status).toBe('error');
    expect(result.rows[2].issues.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Import/Export ExcelJS workbook engine', () => {
  it('generates a styled template workbook with user dropdowns and Instructions sheet and round-trips via parser', async () => {
    const buffer = await generateTemplateWorkbookBuffer('expenses', {
      accounts: ['HDFC Savings', 'ICICI Coral Card'],
      incomeCategories: ['Salary'],
      expenseCategories: ['Food & Dining', 'Groceries'],
      defaultCurrency: 'INR',
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(
      buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer,
    );

    expect(wb.getWorksheet('Expenses')).toBeDefined();
    expect(wb.getWorksheet('Instructions')).toBeDefined();
    expect(wb.getWorksheet('_Lookups')).toBeDefined();

    const parsed = await parseUploadedSpreadsheet(buffer, 'expenses-template.xlsx', 'expenses');
    expect(parsed.fileType).toBe('xlsx');
    expect(parsed.selectedSheet).toBe('Expenses');
    expect(parsed.rows.length).toBe(2);
    expect(parsed.suggestedMapping.merchant).toContain('Merchant');
  });

  it('rejects disguised non-ZIP files claiming to be .xlsx', () => {
    const fakeXlsx = Buffer.from('NOT_A_REAL_ZIP_ARCHIVE', 'utf-8');
    expect(() => validateUploadedSpreadsheetFile(fakeXlsx, 'fake.xlsx')).toThrow(
      'Invalid .xlsx file signature',
    );
  });

  it('generates multi-sheet styled export workbook with Summary sheet and SUM totals row', async () => {
    const buffer = await generateExportWorkbookBuffer(
      [
        {
          name: 'Expenses',
          summaryTotalMajor: 1450.5,
          columns: [
            { key: 'date', header: 'Date', type: 'date' },
            { key: 'merchant', header: 'Merchant', type: 'text' },
            { key: 'amount', header: 'Amount', type: 'money', sumInTotals: true },
          ],
          rows: [
            { date: '2026-04-01', merchant: 'Swiggy', amount: 450.5 },
            { date: '2026-04-02', merchant: '=FormulaMerchant', amount: 1000 },
          ],
        },
      ],
      { exportedBy: 'user@finflow.app', currency: 'INR', filtersLabel: 'April 2026' },
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(
      buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer,
    );

    expect(wb.getWorksheet('Summary')).toBeDefined();
    const expSheet = wb.getWorksheet('Expenses')!;
    expect(expSheet.getCell('B3').value).toBe("'=FormulaMerchant");
    expect(expSheet.getCell('A4').value).toBe('TOTAL');
    const sumCell = expSheet.getCell('C4').value as { formula?: string };
    expect(sumCell.formula).toBe('SUM(C2:C3)');
  });

  it('generates an .xlsx error report for failed rows', async () => {
    const buffer = await generateErrorReportBuffer('expenses', ['Date', 'Merchant', 'Amount'], [
      {
        rowNumber: 5,
        cells: { Date: 'bad-date', Merchant: 'Cafe', Amount: '-10' },
        errors: [
          { column: 'Date', message: 'Invalid date' },
          { column: 'Amount', message: 'Must be positive' },
        ],
      },
    ]);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(
      buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer,
    );
    const sheet = wb.getWorksheet('Import Errors')!;
    expect(sheet.rowCount).toBe(2);
    expect(String(sheet.getCell('E2').value)).toContain('Invalid date');
  });

  it('validates versioned JSON backup envelope schema', () => {
    const parsed = jsonBackupEnvelopeSchema.safeParse({
      schemaVersion: '1.0.0',
      app: 'FinFlow',
      exportedAt: '2026-04-06T00:00:00.000Z',
      currency: 'INR',
      data: { accounts: [], categories: [], income: [], expenses: [] },
    });
    expect(parsed.success).toBe(true);
  });
});
