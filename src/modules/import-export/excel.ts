import ExcelJS from 'exceljs';
import { CATEGORY_COLOR_KEYS, CATEGORY_ICON_KEYS } from '@/constants/categories';
import {
  IMPORT_COLUMN_DEFINITIONS,
  IMPORT_ENTITY_META,
  IMPORT_ENTITY_TYPES,
  IMPORT_LIMITS,
  type ImportEntityType,
  type TemplateType,
} from '@/constants/import-export';
import { INVESTMENT_EXCHANGES } from '@/constants/investments';
import { ValidationError } from '@/lib/errors';
import { parseCsvText, sanitizeSpreadsheetCell } from './csv';
import { autoMapColumns } from './mapper';
import type { ParseImportResponseDTO, RawImportRow } from './schema';

const ZIP_MAGIC_BYTES = [0x50, 0x4b, 0x03, 0x04] as const;

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F172A' },
};

const SUBHEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF1E293B' },
};

const TOTALS_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE2E8F0' },
};

const ERROR_CELL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFEE2E2' },
};

export interface TemplateLookups {
  accounts: readonly string[];
  incomeCategories: readonly string[];
  expenseCategories: readonly string[];
  defaultCurrency: string;
}

function toExcelColumnLetter(colNumber: number): string {
  let col = colNumber;
  let letter = '';
  while (col > 0) {
    const remainder = (col - 1) % 26;
    letter = String.fromCharCode(65 + remainder) + letter;
    col = Math.floor((col - 1) / 26);
  }
  return letter;
}

/**
 * Validates file extension, byte size, and ZIP magic signature for .xlsx uploads.
 */
export function validateUploadedSpreadsheetFile(
  buffer: Buffer,
  fileName: string,
): { fileType: 'xlsx' | 'csv'; cleanFileName: string } {
  const cleanFileName = fileName.replace(/[^a-zA-Z0-9._-\s]/g, '_').trim() || 'upload';
  const lower = cleanFileName.toLowerCase();

  if (buffer.byteLength === 0) {
    throw new ValidationError('Uploaded file is empty');
  }
  if (buffer.byteLength > IMPORT_LIMITS.MAX_FILE_BYTES) {
    throw new ValidationError('File exceeds the 5 MB upload limit');
  }

  if (lower.endsWith('.xlsx')) {
    const hasZipMagic =
      buffer.byteLength >= 4 && ZIP_MAGIC_BYTES.every((byte, idx) => buffer[idx] === byte);
    if (!hasZipMagic) {
      throw new ValidationError(
        'Invalid .xlsx file signature. Please upload a valid Excel workbook.',
      );
    }
    return { fileType: 'xlsx', cleanFileName };
  }

  if (lower.endsWith('.csv')) {
    return { fileType: 'csv', cleanFileName };
  }

  throw new ValidationError('Unsupported file format. Only .xlsx and .csv files are accepted.');
}

function cellValueToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    if ('error' in value) {
      return '';
    }
    if ('result' in value && value.result !== undefined) {
      return cellValueToString(value.result);
    }
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join('');
    }
    if ('text' in value) {
      if (typeof value.text === 'string') return value.text;
      if (value.text && typeof value.text === 'object') {
        return cellValueToString(value.text);
      }
    }
    if ('hyperlink' in value && typeof value.hyperlink === 'string') {
      return value.hyperlink;
    }
    return '';
  }
  return String(value);
}

function deduplicateHeaders(rawHeaders: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = raw.trim() || `Column ${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

function countHeaderCandidateLabels(row: ExcelJS.Row): {
  nonEmptyCount: number;
  textLabelCount: number;
  lastCol: number;
} {
  let nonEmptyCount = 0;
  let textLabelCount = 0;
  let lastCol = 0;
  const seenMergedMasters = new Set<string>();

  row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    if (cell.isMerged && cell.master && cell.master !== cell) {
      if (seenMergedMasters.has(cell.master.address)) return;
      seenMergedMasters.add(cell.master.address);
    }
    const text = cellValueToString(cell.value).trim();
    if (!text) return;
    nonEmptyCount += 1;
    if (colNumber > lastCol) lastCol = colNumber;
    // Distinguish column labels from pure numbers/dates
    if (!/^[+-]?[\d.,/%₹$€£¥\s-]+$/.test(text) && !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      textLabelCount += 1;
    }
  });

  return { nonEmptyCount, textLabelCount, lastCol };
}

function detectWorksheetHeaderRow(sheet: ExcelJS.Worksheet): {
  headerRowNumber: number;
  lastCol: number;
} {
  const maxScan = Math.min(Math.max(sheet.rowCount, 1), 10);
  let bestRowNumber = 1;
  let bestScore = { nonEmptyCount: 0, textLabelCount: 0, lastCol: 0 };
  const row1Score = countHeaderCandidateLabels(sheet.getRow(1));

  bestScore = row1Score;
  for (let r = 2; r <= maxScan; r += 1) {
    const candidate = countHeaderCandidateLabels(sheet.getRow(r));
    if (candidate.nonEmptyCount > bestScore.nonEmptyCount) {
      const hasMuchBetterHeaderShape =
        bestScore.nonEmptyCount === 0 ||
        candidate.textLabelCount >= bestScore.textLabelCount + 2 ||
        (bestScore.nonEmptyCount <= 1 && candidate.nonEmptyCount >= 2);
      if (hasMuchBetterHeaderShape) {
        bestRowNumber = r;
        bestScore = candidate;
      }
    }
  }

  return { headerRowNumber: bestRowNumber, lastCol: bestScore.lastCol };
}

/**
 * Parses an uploaded .xlsx or .csv buffer into headers, rows, sheet list,
 * and auto-detected column mappings.
 */
export async function parseUploadedSpreadsheet(
  buffer: Buffer,
  fileName: string,
  targetType: ImportEntityType,
  requestedSheet?: string,
): Promise<ParseImportResponseDTO> {
  const { fileType, cleanFileName } = validateUploadedSpreadsheetFile(buffer, fileName);

  if (fileType === 'csv') {
    const text = buffer.toString('utf-8');
    const matrix = parseCsvText(text);
    if (matrix.length < 2) {
      throw new ValidationError('CSV file must include a header row and at least one data row');
    }

    const rawHeaders = deduplicateHeaders(matrix[0]);
    const dataRows = matrix.slice(1);
    const truncated = dataRows.length > IMPORT_LIMITS.MAX_ROWS;
    const bounded = dataRows.slice(0, IMPORT_LIMITS.MAX_ROWS);

    const rows: RawImportRow[] = bounded.map((rowCells, idx) => {
      const cells: Record<string, string> = {};
      rawHeaders.forEach((header, colIdx) => {
        cells[header] = (rowCells[colIdx] ?? '').trim();
      });
      return { rowNumber: idx + 2, cells };
    });

    return {
      fileName: cleanFileName,
      fileType: 'csv',
      targetType,
      sheets: ['CSV'],
      selectedSheet: 'CSV',
      headers: rawHeaders,
      totalRows: rows.length,
      suggestedMapping: autoMapColumns(targetType, rawHeaders),
      rows,
      truncated,
    };
  }

  const workbook = new ExcelJS.Workbook();
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
  await workbook.xlsx.load(arrayBuffer);

  const visibleSheets = workbook.worksheets.filter((sheet) => {
    const lowerName = sheet.name.toLowerCase();
    return (
      sheet.state !== 'hidden' &&
      sheet.state !== 'veryHidden' &&
      !sheet.name.startsWith('_') &&
      lowerName !== 'instructions' &&
      lowerName !== 'summary'
    );
  });

  if (visibleSheets.length === 0) {
    throw new ValidationError('Workbook contains no readable data worksheets');
  }

  const expectedSheetName = IMPORT_ENTITY_META[targetType].sheetName.toLowerCase();
  const selected =
    (requestedSheet
      ? visibleSheets.find((s) => s.name === requestedSheet)
      : visibleSheets.find((s) => s.name.toLowerCase() === expectedSheetName)) ?? visibleSheets[0];

  const { headerRowNumber, lastCol } = detectWorksheetHeaderRow(selected);
  const headerRow = selected.getRow(headerRowNumber);
  const maxCol = Math.max(lastCol, headerRow.cellCount);

  if (maxCol === 0) {
    throw new ValidationError(`Sheet "${selected.name}" has an empty header row`);
  }

  // Build a dense array so blank leading or intermediate header columns never leave undefined holes
  const rawHeaderList: string[] = [];
  let lastNonEmptyHeaderIdx = -1;
  for (let colNumber = 1; colNumber <= maxCol; colNumber += 1) {
    const label = cellValueToString(headerRow.getCell(colNumber).value).trim();
    rawHeaderList.push(label);
    if (label) {
      lastNonEmptyHeaderIdx = colNumber - 1;
    }
  }

  if (lastNonEmptyHeaderIdx < 0) {
    throw new ValidationError(`Sheet "${selected.name}" has an empty header row`);
  }

  const cleanHeaders = deduplicateHeaders(rawHeaderList.slice(0, lastNonEmptyHeaderIdx + 1));
  const rows: RawImportRow[] = [];
  let truncated = false;

  selected.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= headerRowNumber) return;
    if (rows.length >= IMPORT_LIMITS.MAX_ROWS) {
      truncated = true;
      return;
    }

    const cells: Record<string, string> = {};
    let hasContent = false;

    for (let idx = 0; idx < cleanHeaders.length; idx += 1) {
      const header = cleanHeaders[idx];
      const text = cellValueToString(row.getCell(idx + 1).value).trim();
      if (text) hasContent = true;
      cells[header] = text;
    }

    // Skip summary/totals footer rows when re-importing an exported sheet
    const firstCell = (cells[cleanHeaders[0]] ?? '').toLowerCase();
    if (!hasContent || firstCell === 'total' || firstCell === 'totals') {
      return;
    }

    rows.push({ rowNumber, cells });
  });

  if (rows.length === 0) {
    throw new ValidationError(`Sheet "${selected.name}" contains no data rows`);
  }

  return {
    fileName: cleanFileName,
    fileType: 'xlsx',
    targetType,
    sheets: visibleSheets.map((s) => s.name),
    selectedSheet: selected.name,
    headers: cleanHeaders,
    totalRows: rows.length,
    suggestedMapping: autoMapColumns(targetType, cleanHeaders),
    rows,
    truncated,
  };
}

/**
 * Generates a styled Excel (.xlsx) template workbook populated with the user's own
 * accounts and categories as Excel dropdown data validations, number/date formats,
 * realistic example rows, and a dedicated Instructions worksheet.
 */
export async function generateTemplateWorkbookBuffer(
  type: TemplateType,
  lookups: TemplateLookups,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FinFlow';
  workbook.created = new Date();

  const entityList: readonly ImportEntityType[] = type === 'all' ? IMPORT_ENTITY_TYPES : [type];

  // Hidden _Lookups sheet prevents Excel's 255-character inline list validation limit
  const lookupSheet = workbook.addWorksheet('_Lookups', { state: 'veryHidden' });
  const lookupRanges = new Map<string, string>();
  let nextLookupCol = 1;

  const registerLookupList = (key: string, values: readonly string[]): string | null => {
    const clean = Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));
    if (clean.length === 0) return null;
    const existing = lookupRanges.get(key);
    if (existing) return existing;

    const col = nextLookupCol;
    nextLookupCol += 1;
    const colLetter = toExcelColumnLetter(col);
    lookupSheet.getCell(1, col).value = key;
    clean.forEach((item, idx) => {
      lookupSheet.getCell(idx + 2, col).value = sanitizeSpreadsheetCell(item);
    });
    const formula = `'_Lookups'!$${colLetter}$2:$${colLetter}$${clean.length + 1}`;
    lookupRanges.set(key, formula);
    return formula;
  };

  const defaultExpenseCats =
    lookups.expenseCategories.length > 0
      ? lookups.expenseCategories
      : ['Food & Dining', 'Groceries', 'Transport', 'Utilities', 'Rent'];
  const defaultIncomeCats =
    lookups.incomeCategories.length > 0
      ? lookups.incomeCategories
      : ['Salary', 'Freelance', 'Dividends', 'Interest'];
  const accountsFormula = registerLookupList(
    'accounts',
    lookups.accounts.length > 0 ? lookups.accounts : ['HDFC Savings', 'Cash Wallet', 'Credit Card'],
  );
  const incomeCategoriesFormula = registerLookupList('income_categories', defaultIncomeCats);
  const expenseCategoriesFormula = registerLookupList('expense_categories', defaultExpenseCats);
  const budgetCategoriesFormula = registerLookupList('budget_categories', [
    'Overall',
    ...defaultExpenseCats,
  ]);
  const allCategoriesFormula = registerLookupList('all_categories', [
    ...defaultIncomeCats,
    ...defaultExpenseCats,
  ]);
  const booleanFormula = registerLookupList('booleans', ['true', 'false']);
  const iconFormula = registerLookupList('category_icons', CATEGORY_ICON_KEYS);
  const colorFormula = registerLookupList('category_colors', CATEGORY_COLOR_KEYS);
  const exchangeFormula = registerLookupList('investment_exchanges', INVESTMENT_EXCHANGES);

  // Build entity worksheets
  for (const entity of entityList) {
    const meta = IMPORT_ENTITY_META[entity];
    const cols = IMPORT_COLUMN_DEFINITIONS[entity];
    const sheet = workbook.addWorksheet(meta.sheetName, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.columns = cols.map((col) => ({
      header: col.required ? `${col.label} *` : col.label,
      key: col.key,
      width: Math.max(col.label.length + 6, col.example.length + 6, 16),
    }));

    const headerRow = sheet.getRow(1);
    headerRow.height = 28;
    headerRow.eachCell((cell) => {
      cell.fill = HEADER_FILL;
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
      cell.border = {
        bottom: { style: 'medium', color: { argb: 'FF38BDF8' } },
      };
    });

    // Populate 2 realistic example rows using user's actual accounts/categories when available
    const sampleRows = buildTemplateExampleRows(entity, lookups);
    sampleRows.forEach((sample) => {
      const added = sheet.addRow(sample);
      added.height = 22;
      added.eachCell((cell, colNumber) => {
        const def = cols[colNumber - 1];
        if (!def) return;
        if (def.dataType === 'money') {
          cell.numFmt = '#,##0.00';
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (def.dataType === 'number') {
          cell.numFmt = '#,##0.####';
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (def.dataType === 'date') {
          cell.numFmt = 'yyyy-mm-dd';
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        } else {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        }
      });
    });

    // Apply Excel dropdown data validation and column formats down to row 500
    cols.forEach((def, colIndex) => {
      const colNumber = colIndex + 1;
      const colLetter = toExcelColumnLetter(colNumber);

      let listFormula: string | null = null;
      if (def.lookupSource === 'accounts') {
        listFormula = accountsFormula;
      } else if (def.lookupSource === 'income_categories') {
        listFormula = incomeCategoriesFormula;
      } else if (def.lookupSource === 'expense_categories') {
        listFormula =
          entity === 'budgets' && def.key === 'category'
            ? budgetCategoriesFormula
            : expenseCategoriesFormula;
      } else if (entity === 'categories' && def.key === 'parentCategory') {
        listFormula = allCategoriesFormula;
      } else if (entity === 'categories' && def.key === 'icon') {
        listFormula = iconFormula;
      } else if (entity === 'categories' && def.key === 'color') {
        listFormula = colorFormula;
      } else if (entity === 'investments' && def.key === 'exchange') {
        listFormula = exchangeFormula;
      } else if (def.dataType === 'boolean') {
        listFormula = booleanFormula;
      } else if (def.allowedValues && def.allowedValues.length > 0) {
        listFormula = registerLookupList(`${entity}_${def.key}`, def.allowedValues);
      }

      for (let rowIdx = 2; rowIdx <= 500; rowIdx += 1) {
        const cell = sheet.getCell(`${colLetter}${rowIdx}`);
        if (def.dataType === 'money') {
          cell.numFmt = '#,##0.00';
        } else if (def.dataType === 'number') {
          cell.numFmt = '#,##0.####';
        } else if (def.dataType === 'date') {
          cell.numFmt = 'yyyy-mm-dd';
        }
        if (listFormula) {
          cell.dataValidation = {
            type: 'list',
            allowBlank: !def.required,
            formulae: [listFormula],
            showErrorMessage: true,
            errorStyle: 'warning',
            errorTitle: `Invalid ${def.label}`,
            error: `Choose a valid ${def.label} from the dropdown list.`,
          };
        }
      }
    });
  }

  // Instructions sheet
  const instructions = workbook.addWorksheet('Instructions', {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  instructions.mergeCells('A1:F1');
  const titleCell = instructions.getCell('A1');
  titleCell.value = 'FinFlow Import Template — Column Reference & Rules';
  titleCell.fill = HEADER_FILL;
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  instructions.getRow(1).height = 32;

  instructions.mergeCells('A2:F2');
  const noteCell = instructions.getCell('A2');
  noteCell.value =
    'Required columns are marked with *. Enter amounts in major currency units (e.g., 450.50); FinFlow converts them to exact integer minor units automatically. Dates should use YYYY-MM-DD.';
  noteCell.fill = SUBHEADER_FILL;
  noteCell.font = { name: 'Calibri', size: 10, color: { argb: 'FFE2E8F0' } };
  noteCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  instructions.getRow(2).height = 28;

  const instrHeaders = ['Sheet', 'Column', 'Required', 'Format', 'Allowed Values', 'Description'];
  const headerRow = instructions.addRow(instrHeaders);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = TOTALS_FILL;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  for (const entity of entityList) {
    const meta = IMPORT_ENTITY_META[entity];
    for (const def of IMPORT_COLUMN_DEFINITIONS[entity]) {
      let allowed = 'Any text';
      if (def.lookupSource === 'accounts') {
        allowed =
          lookups.accounts.length > 0 ? lookups.accounts.join(', ') : 'Your FinFlow accounts';
      } else if (def.lookupSource === 'income_categories') {
        allowed =
          lookups.incomeCategories.length > 0
            ? lookups.incomeCategories.join(', ')
            : 'Your income categories';
      } else if (def.lookupSource === 'expense_categories') {
        const base =
          lookups.expenseCategories.length > 0
            ? lookups.expenseCategories.join(', ')
            : 'Your expense categories';
        allowed = entity === 'budgets' && def.key === 'category' ? `Overall, ${base}` : base;
      } else if (entity === 'categories' && def.key === 'parentCategory') {
        allowed = 'Existing parent category name (matching Type)';
      } else if (entity === 'categories' && def.key === 'icon') {
        allowed = CATEGORY_ICON_KEYS.join(', ');
      } else if (entity === 'categories' && def.key === 'color') {
        allowed = CATEGORY_COLOR_KEYS.join(', ');
      } else if (entity === 'investments' && def.key === 'exchange') {
        allowed = INVESTMENT_EXCHANGES.join(', ');
      } else if (def.dataType === 'boolean') {
        allowed = 'true, false';
      } else if (def.allowedValues) {
        allowed = def.allowedValues.join(', ');
      } else if (def.dataType === 'date') {
        allowed = 'YYYY-MM-DD';
      } else if (def.dataType === 'money') {
        allowed = 'Numeric (e.g. 1250.50)';
      } else if (def.dataType === 'number') {
        allowed = 'Numeric';
      }

      instructions.addRow([
        meta.sheetName,
        def.label,
        def.required ? 'Yes' : 'Optional',
        def.dataType.toUpperCase(),
        allowed,
        def.description,
      ]);
    }
  }

  instructions.columns = [
    { width: 16 },
    { width: 22 },
    { width: 12 },
    { width: 12 },
    { width: 38 },
    { width: 52 },
  ];

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}

function buildTemplateExampleRows(
  entity: ImportEntityType,
  lookups: TemplateLookups,
): Array<Record<string, string | number>> {
  const account1 = lookups.accounts[0] ?? 'HDFC Savings';
  const account2 = lookups.accounts[1] ?? account1;
  const incCat1 = lookups.incomeCategories[0] ?? 'Salary';
  const incCat2 = lookups.incomeCategories[1] ?? 'Freelance';
  const expCat1 = lookups.expenseCategories[0] ?? 'Food & Dining';
  const expCat2 = lookups.expenseCategories[1] ?? 'Groceries';
  const ccy = lookups.defaultCurrency || 'INR';

  switch (entity) {
    case 'income':
      return [
        {
          date: '2026-04-01',
          title: 'Monthly Salary',
          amount: 125000,
          currency: ccy,
          account: account1,
          category: incCat1,
          status: 'received',
          tags: 'payroll, primary',
          notes: 'April salary credit',
          isRecurring: 'true',
          recurrenceFrequency: 'monthly',
        },
        {
          date: '2026-04-12',
          title: 'Design Advisory Retainer',
          amount: 28500.5,
          currency: ccy,
          account: account2,
          category: incCat2,
          status: 'received',
          tags: 'freelance, invoice',
          notes: 'Q2 sprint milestone',
          isRecurring: 'false',
          recurrenceFrequency: '',
        },
      ];
    case 'expenses':
      return [
        {
          date: '2026-04-03',
          merchant: 'Swiggy',
          amount: 485,
          currency: ccy,
          account: account1,
          category: expCat1,
          paymentMethod: 'upi',
          tags: 'dinner, delivery',
          notes: 'Weekday dinner',
          subCategory: '',
          isRecurring: 'false',
          recurrenceFrequency: '',
        },
        {
          date: '2026-04-05',
          merchant: 'Blinkit',
          amount: 1420.75,
          currency: ccy,
          account: account2,
          category: expCat2,
          paymentMethod: 'card',
          tags: 'groceries, household',
          notes: 'Weekly pantry restock',
          subCategory: '',
          isRecurring: 'true',
          recurrenceFrequency: 'weekly',
        },
      ];
    case 'accounts':
      return [
        {
          name: 'HDFC Savings',
          type: 'bank',
          currency: ccy,
          openingBalance: 145000,
          bankName: 'HDFC Bank',
          last4: '4821',
          creditLimit: '',
          minimumBalance: 10000,
          billingDay: '',
          dueDay: '',
          isArchived: 'false',
        },
        {
          name: 'ICICI Amazon Pay Card',
          type: 'credit_card',
          currency: ccy,
          openingBalance: 0,
          bankName: 'ICICI Bank',
          last4: '9032',
          creditLimit: 250000,
          minimumBalance: '',
          billingDay: 15,
          dueDay: 5,
          isArchived: 'false',
        },
      ];
    case 'categories':
      return [
        {
          name: 'Groceries',
          type: 'expense',
          budget: 15000,
          icon: 'shopping-cart',
          color: 'emerald',
          parentCategory: '',
          isArchived: 'false',
        },
        {
          name: 'Consulting',
          type: 'income',
          budget: '',
          icon: 'briefcase',
          color: 'sky',
          parentCategory: '',
          isArchived: 'false',
        },
      ];
    case 'budgets':
      return [
        {
          category: expCat1,
          period: 'monthly',
          amount: 15000,
          alertThreshold: 80,
        },
        {
          category: 'Overall',
          period: 'monthly',
          amount: 60000,
          alertThreshold: 85,
        },
      ];
    case 'loans':
      return [
        {
          direction: 'lent',
          counterpartyName: 'Rohan Sharma',
          principal: 20000,
          currency: ccy,
          interestType: 'none',
          interestRate: 0,
          startDate: '2026-02-01',
          dueDate: '2026-06-01',
          status: 'active',
          counterpartyEmail: 'rohan@example.com',
          counterpartyPhone: '+91-9876543210',
          notes: 'Flight booking advance',
          emiAmount: 5000,
          emiFrequency: 'monthly',
          totalInstallments: 4,
          notifyCounterpartyOnOverdue: 'false',
        },
      ];
    case 'investments':
      return [
        {
          assetType: 'stock',
          symbol: 'RELIANCE',
          name: 'Reliance Industries Ltd',
          exchange: 'NSE',
          quantity: 12,
          avgBuyPrice: 2450.5,
          currency: ccy,
          account: account1,
          notes: 'Core equity holding',
          annualRatePercent: '',
          startDate: '2026-01-10',
          maturityDate: '',
          compoundingFrequency: '',
          monthlyInstallment: '',
          sipAmount: '',
          sipFrequency: '',
          sipDayOfMonth: '',
          sipActive: 'false',
          lossAlertThresholdPercent: 15,
          autoPostIncome: 'false',
        },
        {
          assetType: 'fd',
          symbol: 'HDFCFD2026',
          name: 'HDFC Fixed Deposit 2026',
          exchange: 'MANUAL',
          quantity: 1,
          avgBuyPrice: 100000,
          currency: ccy,
          account: account1,
          notes: '1-year term deposit',
          annualRatePercent: 7.1,
          startDate: '2026-01-01',
          maturityDate: '2027-01-01',
          compoundingFrequency: 'quarterly',
          monthlyInstallment: '',
          sipAmount: '',
          sipFrequency: '',
          sipDayOfMonth: '',
          sipActive: 'false',
          lossAlertThresholdPercent: '',
          autoPostIncome: 'true',
        },
      ];
  }
}

export interface ExportSheetColumn {
  key: string;
  header: string;
  type: 'text' | 'money' | 'number' | 'date';
  sumInTotals?: boolean;
}

export interface ExportSheetData {
  name: string;
  columns: readonly ExportSheetColumn[];
  rows: readonly Record<string, string | number | null | undefined>[];
  summaryTotalMajor?: number;
}

/**
 * Generates a styled Excel (.xlsx) export workbook with a Summary sheet,
 * frozen dark-navy header rows, auto-sized columns, number/date formats,
 * formula-injection protection, and SUM totals rows.
 */
export async function generateExportWorkbookBuffer(
  sheets: readonly ExportSheetData[],
  meta: { exportedBy: string; currency: string; filtersLabel: string },
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FinFlow';
  workbook.created = new Date();

  // Summary Sheet first
  const summarySheet = workbook.addWorksheet('Summary', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  summarySheet.mergeCells('A1:D1');
  const title = summarySheet.getCell('A1');
  title.value = 'FinFlow Financial Export Summary';
  title.fill = HEADER_FILL;
  title.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  title.alignment = { vertical: 'middle', horizontal: 'left' };
  summarySheet.getRow(1).height = 32;

  summarySheet.getCell('A2').value = 'Generated At (UTC)';
  summarySheet.getCell('B2').value = new Date().toISOString();
  summarySheet.getCell('C2').value = 'Default Currency';
  summarySheet.getCell('D2').value = meta.currency;
  summarySheet.getCell('A3').value = 'Applied Filters';
  summarySheet.getCell('B3').value = sanitizeSpreadsheetCell(meta.filtersLabel || 'None');
  summarySheet.getCell('C3').value = 'Workspace';
  summarySheet.getCell('D3').value = sanitizeSpreadsheetCell(meta.exportedBy);

  const summaryHeader = summarySheet.addRow([
    'Module Sheet',
    'Records Exported',
    'Total Amount',
    'Notes',
  ]);
  summaryHeader.height = 24;
  summaryHeader.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  for (const sheetDef of sheets) {
    const row = summarySheet.addRow([
      sheetDef.name,
      sheetDef.rows.length,
      sheetDef.summaryTotalMajor !== undefined ? sheetDef.summaryTotalMajor : '',
      sheetDef.rows.length === 0 ? 'No matching records' : 'Included in workbook',
    ]);
    row.getCell(2).numFmt = '#,##0';
    if (sheetDef.summaryTotalMajor !== undefined) {
      row.getCell(3).numFmt = '#,##0.00';
    }
  }

  summarySheet.columns = [{ width: 24 }, { width: 20 }, { width: 22 }, { width: 32 }];

  // Data sheets
  for (const sheetDef of sheets) {
    const safeName = sheetDef.name.slice(0, 31);
    const sheet = workbook.addWorksheet(safeName, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    const maxWidths = sheetDef.columns.map((col) => Math.max(col.header.length + 4, 14));

    const headerRow = sheet.addRow(sheetDef.columns.map((c) => c.header));
    headerRow.height = 26;
    headerRow.eachCell((cell, colIdx) => {
      const col = sheetDef.columns[colIdx - 1];
      cell.fill = HEADER_FILL;
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: col?.type === 'money' || col?.type === 'number' ? 'right' : 'left',
      };
    });

    for (const rowObj of sheetDef.rows) {
      const values = sheetDef.columns.map((col, idx) => {
        const raw = rowObj[col.key];
        if (raw === null || raw === undefined) return '';
        if (col.type === 'money' || col.type === 'number') {
          const num = typeof raw === 'number' ? raw : Number(raw);
          const displayLen = Number.isFinite(num) ? num.toFixed(2).length + 3 : 6;
          maxWidths[idx] = Math.min(48, Math.max(maxWidths[idx], displayLen));
          return Number.isFinite(num) ? num : '';
        }
        const safeText = sanitizeSpreadsheetCell(String(raw));
        maxWidths[idx] = Math.min(48, Math.max(maxWidths[idx], safeText.length + 3));
        return safeText;
      });

      const added = sheet.addRow(values);
      added.eachCell((cell, colIdx) => {
        const col = sheetDef.columns[colIdx - 1];
        if (!col) return;
        if (col.type === 'money') {
          cell.numFmt = '#,##0.00';
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (col.type === 'number') {
          cell.numFmt = '#,##0.####';
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (col.type === 'date') {
          cell.numFmt = 'yyyy-mm-dd';
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        } else {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        }
      });
    }

    // Add Totals row with live Excel SUM formulas on numeric/monetary sum columns
    if (sheetDef.rows.length > 0 && sheetDef.columns.some((c) => c.sumInTotals)) {
      const lastDataRow = sheetDef.rows.length + 1;
      const totalsValues = sheetDef.columns.map((col, idx) => {
        if (idx === 0) return 'TOTAL';
        if (col.sumInTotals) {
          const letter = toExcelColumnLetter(idx + 1);
          return { formula: `SUM(${letter}2:${letter}${lastDataRow})` };
        }
        return '';
      });

      const totalsRow = sheet.addRow(totalsValues);
      totalsRow.height = 24;
      totalsRow.eachCell((cell, colIdx) => {
        const col = sheetDef.columns[colIdx - 1];
        cell.fill = TOTALS_FILL;
        cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
        cell.border = { top: { style: 'thin', color: { argb: 'FF64748B' } } };
        if (col?.type === 'money') {
          cell.numFmt = '#,##0.00';
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (col?.type === 'number') {
          cell.numFmt = '#,##0.####';
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        }
      });
    }

    sheet.columns = maxWidths.map((width) => ({ width }));
  }

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}

/**
 * Generates a downloadable .xlsx error report containing only failed rows,
 * highlighting offending cells and listing every row's error message.
 */
export async function generateErrorReportBuffer(
  targetType: ImportEntityType,
  headers: readonly string[],
  failedRows: ReadonlyArray<{
    rowNumber: number;
    cells: Record<string, string>;
    errors: ReadonlyArray<{ column: string; message: string }>;
  }>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FinFlow';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Import Errors', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const resolvedHeaders =
    headers.length > 0 ? headers : IMPORT_COLUMN_DEFINITIONS[targetType].map((c) => c.label);

  const allHeaders = ['Source Row #', ...resolvedHeaders, 'Validation Errors'];
  const headerRow = sheet.addRow(allHeaders);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  for (const failed of failedRows) {
    const errorColumns = new Set(failed.errors.map((e) => e.column.toLowerCase()));
    const summary = failed.errors.map((e) => `[${e.column}] ${e.message}`).join('; ');

    const values = [
      failed.rowNumber,
      ...resolvedHeaders.map((h) => sanitizeSpreadsheetCell(failed.cells[h] ?? '')),
      sanitizeSpreadsheetCell(summary),
    ];

    const added = sheet.addRow(values);
    added.eachCell((cell, colIdx) => {
      if (colIdx >= 2 && colIdx <= resolvedHeaders.length + 1) {
        const headerName = resolvedHeaders[colIdx - 2]?.toLowerCase() ?? '';
        if (errorColumns.has(headerName)) {
          cell.fill = ERROR_CELL_FILL;
          cell.font = { color: { argb: 'FF991B1B' }, bold: true };
        }
      }
      if (colIdx === allHeaders.length) {
        cell.font = { color: { argb: 'FF991B1B' } };
        cell.alignment = { wrapText: true, vertical: 'middle' };
      }
    });
  }

  sheet.columns = [
    { width: 14 },
    ...resolvedHeaders.map((h) => ({ width: Math.max(h.length + 6, 16) })),
    { width: 52 },
  ];

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}
