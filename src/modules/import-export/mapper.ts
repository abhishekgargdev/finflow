import { DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  IMPORT_COLUMN_DEFINITIONS,
  type ImportEntityType,
} from '@/constants/import-export';
import { toMinor } from '@/lib/money';
import {
  normalizedAccountRowSchema,
  normalizedCategoryRowSchema,
  normalizedExpenseRowSchema,
  normalizedIncomeRowSchema,
  normalizedInvestmentRowSchema,
  normalizedLoanRowSchema,
  type CellIssue,
  type ColumnMapping,
  type RawImportRow,
  type UnknownEntityItem,
  type ValidatedImportRow,
} from './schema';

export function normalizeLookupKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeHeaderToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Automatically maps uploaded spreadsheet headers to FinFlow target fields using
 * exact label matches, synonym lookup, and safe substring fallback.
 */
export function autoMapColumns(
  targetType: ImportEntityType,
  headers: readonly string[],
): ColumnMapping {
  const defs = IMPORT_COLUMN_DEFINITIONS[targetType];
  const mapping: ColumnMapping = {};
  const usedHeaders = new Set<string>();
  const normalizedHeaders = headers.map((header) => ({
    raw: header,
    norm: normalizeHeaderToken(header),
  }));

  for (const def of defs) {
    const candidates = [
      normalizeHeaderToken(def.key),
      normalizeHeaderToken(def.label),
      ...def.synonyms.map(normalizeHeaderToken),
    ];

    let matchedHeader: string | null = null;

    // 1. Exact token match
    for (const item of normalizedHeaders) {
      if (usedHeaders.has(item.raw)) continue;
      if (candidates.includes(item.norm)) {
        matchedHeader = item.raw;
        break;
      }
    }

    // 2. Contains match when no exact match found
    if (!matchedHeader) {
      for (const item of normalizedHeaders) {
        if (usedHeaders.has(item.raw) || item.norm.length < 3) continue;
        if (candidates.some((cand) => cand.length >= 3 && item.norm.includes(cand))) {
          matchedHeader = item.raw;
          break;
        }
      }
    }

    mapping[def.key] = matchedHeader;
    if (matchedHeader) {
      usedHeaders.add(matchedHeader);
    }
  }

  return mapping;
}

/**
 * Parses common spreadsheet date formats (ISO, YYYY/MM/DD, DD-MM-YYYY, DD/MM/YYYY,
 * Excel serial numbers) into a canonical YYYY-MM-DD UTC string.
 */
export function parseFlexibleDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  // ISO date or ISO datetime
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(value);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    return formatValidDateParts(year, month, day);
  }

  // DD-MM-YYYY or DD/MM/YYYY (common in Indian bank statements)
  const dmyMatch = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(value);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (first > 12) {
      return formatValidDateParts(year, second, first);
    }
    if (second > 12) {
      return formatValidDateParts(year, first, second);
    }
    // Default to DD/MM/YYYY for INR-first FinFlow convention
    return formatValidDateParts(year, second, first);
  }

  // Excel serial number (days since 1899-12-30)
  if (/^\d{5}(?:\.\d+)?$/.test(value)) {
    const serial = Math.floor(Number(value));
    if (serial >= 25_000 && serial <= 80_000) {
      const utcMs = Date.UTC(1899, 11, 30) + serial * 86_400_000;
      const d = new Date(utcMs);
      return d.toISOString().slice(0, 10);
    }
  }

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime()) && parsed.getUTCFullYear() >= 1970 && parsed.getUTCFullYear() <= 2100) {
    return parsed.toISOString().slice(0, 10);
  }

  return null;
}

function formatValidDateParts(year: number, month: number, day: number): string | null {
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const check = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== iso) {
    return null;
  }
  return iso;
}

/**
 * Parses a currency string (e.g. "₹1,250.50", "450", "(120.00)") into integer minor units
 * using exact string scaling without IEEE-754 float drift.
 */
export function parseMoneyToMinor(
  raw: string,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isAccountingNegative = trimmed.startsWith('(') && trimmed.endsWith(')');
  const unwrapped = isAccountingNegative ? `-${trimmed.slice(1, -1)}` : trimmed;
  const cleaned = unwrapped.replace(/[₹$€£¥,\s]/g, '').replace(/^[A-Z]{3}\s*/i, '');

  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    return null;
  }

  try {
    return toMinor(cleaned, currency);
  } catch {
    return null;
  }
}

export function parseCurrencyOrDefault(
  raw: string,
  fallback: CurrencyCode = DEFAULT_CURRENCY,
): { currency: CurrencyCode; valid: boolean } {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) {
    return { currency: fallback, valid: true };
  }
  if ((SUPPORTED_CURRENCY_CODES as readonly string[]).includes(trimmed)) {
    return { currency: trimmed as CurrencyCode, valid: true };
  }
  return { currency: fallback, valid: false };
}

export function parseTagsCell(raw: string): string[] {
  if (!raw.trim()) return [];
  return Array.from(
    new Set(
      raw
        .split(/[,;|]/)
        .map((part) => part.trim().toLowerCase())
        .filter((part) => part.length > 0)
        .slice(0, 10),
    ),
  );
}

/**
 * Generates a deterministic duplicate fingerprint for an entity row.
 * For income/expenses: matches date + integer minor amount + merchant/source + account.
 */
export function buildDuplicateKey(
  targetType: ImportEntityType,
  normalized: Record<string, unknown>,
): string | null {
  switch (targetType) {
    case 'expenses': {
      const date = String(normalized.date ?? '');
      const amountMinor = String(normalized.amountMinor ?? '');
      const merchant = normalizeLookupKey(String(normalized.merchant ?? ''));
      const account = normalizeLookupKey(String(normalized.accountName ?? ''));
      return date && amountMinor && merchant && account
        ? `exp:${date}|${amountMinor}|${merchant}|${account}`
        : null;
    }
    case 'income': {
      const date = String(normalized.date ?? '');
      const amountMinor = String(normalized.amountMinor ?? '');
      const title = normalizeLookupKey(String(normalized.title ?? ''));
      const account = normalizeLookupKey(String(normalized.accountName ?? ''));
      return date && amountMinor && title && account
        ? `inc:${date}|${amountMinor}|${title}|${account}`
        : null;
    }
    case 'accounts': {
      const name = normalizeLookupKey(String(normalized.name ?? ''));
      const type = String(normalized.type ?? '').toLowerCase();
      return name && type ? `acc:${name}|${type}` : null;
    }
    case 'categories': {
      const name = normalizeLookupKey(String(normalized.name ?? ''));
      const type = String(normalized.type ?? '').toLowerCase();
      return name && type ? `cat:${name}|${type}` : null;
    }
    case 'loans': {
      const direction = String(normalized.direction ?? '').toLowerCase();
      const counterparty = normalizeLookupKey(String(normalized.counterpartyName ?? ''));
      const principal = String(normalized.principalMinor ?? '');
      const startDate = String(normalized.startDate ?? '');
      return direction && counterparty && principal && startDate
        ? `loan:${direction}|${counterparty}|${principal}|${startDate}`
        : null;
    }
    case 'investments': {
      const assetType = String(normalized.assetType ?? '').toLowerCase();
      const symbol = String(normalized.symbol ?? '').trim().toUpperCase();
      const exchange = String(normalized.exchange ?? '').trim().toUpperCase();
      return assetType && symbol ? `inv:${assetType}|${symbol}|${exchange}` : null;
    }
    default:
      return null;
  }
}

export interface ValidationContext {
  defaultCurrency: CurrencyCode;
  knownAccountsByKey: ReadonlyMap<string, { id: string; name: string; type: string; currency: string }>;
  knownCategoriesByKey: ReadonlyMap<string, { id: string; name: string; type: string }>;
  existingDuplicateIds: ReadonlyMap<string, string>;
}

export interface ValidationEngineResult {
  rows: ValidatedImportRow[];
  unknownAccounts: UnknownEntityItem[];
  unknownCategories: UnknownEntityItem[];
  summary: {
    totalRows: number;
    validCount: number;
    warningCount: number;
    errorCount: number;
    skippedCount: number;
    duplicateCount: number;
  };
}

function readMappedValue(cells: Record<string, string>, mapping: ColumnMapping, fieldKey: string): string {
  const header = mapping[fieldKey];
  if (!header) return '';
  return (cells[header] ?? '').trim();
}

function getColumnLabel(targetType: ImportEntityType, mapping: ColumnMapping, fieldKey: string): string {
  const mappedHeader = mapping[fieldKey];
  if (mappedHeader) return mappedHeader;
  const def = IMPORT_COLUMN_DEFINITIONS[targetType].find((d) => d.key === fieldKey);
  return def?.label ?? fieldKey;
}

/**
 * Pure validation engine: maps raw cells to target fields, validates every row with Zod,
 * detects duplicates (against both existing DB records and earlier rows in the same file),
 * and collects unknown accounts and categories for resolution.
 */
export function validateImportRows(
  targetType: ImportEntityType,
  rawRows: readonly RawImportRow[],
  mapping: ColumnMapping,
  skippedRowNumbers: readonly number[],
  ctx: ValidationContext,
): ValidationEngineResult {
  const skippedSet = new Set(skippedRowNumbers);
  const seenFileKeys = new Map<string, number>();
  const unknownAccountTracker = new Map<string, { name: string; rows: number[] }>();
  const unknownCategoryTracker = new Map<string, { name: string; rows: number[] }>();

  let validCount = 0;
  let warningCount = 0;
  let errorCount = 0;
  let skippedCount = 0;
  let duplicateCount = 0;

  const validatedRows: ValidatedImportRow[] = rawRows.map((rawRow) => {
    const mappedValues: Record<string, string> = {};
    for (const def of IMPORT_COLUMN_DEFINITIONS[targetType]) {
      mappedValues[def.key] = readMappedValue(rawRow.cells, mapping, def.key);
    }

    if (skippedSet.has(rawRow.rowNumber)) {
      skippedCount += 1;
      return {
        rowNumber: rawRow.rowNumber,
        cells: rawRow.cells,
        mappedValues,
        status: 'skipped',
        issues: [],
        isDuplicate: false,
        duplicateMatchId: null,
        duplicateReason: null,
        duplicateKey: null,
        normalized: null,
      };
    }

    const issues: CellIssue[] = [];
    const addIssue = (field: string, message: string, severity: 'error' | 'warning' = 'error') => {
      issues.push({
        field,
        column: getColumnLabel(targetType, mapping, field),
        message,
        severity,
      });
    };

    const normalized = parseAndValidateSingleRow(
      targetType,
      mappedValues,
      ctx.defaultCurrency,
      addIssue,
    );

    // Check unknown accounts & categories on rows that parsed cleanly or partially
    if (targetType === 'income' || targetType === 'expenses') {
      const accountName = mappedValues.account ?? '';
      if (accountName) {
        const key = normalizeLookupKey(accountName);
        if (!ctx.knownAccountsByKey.has(key)) {
          addIssue(
            'account',
            `Account "${accountName}" does not exist yet — resolve in Step 5`,
            'warning',
          );
          const entry = unknownAccountTracker.get(key) ?? { name: accountName, rows: [] };
          entry.rows.push(rawRow.rowNumber);
          unknownAccountTracker.set(key, entry);
        }
      }

      const categoryName = mappedValues.category ?? '';
      if (categoryName) {
        const expectedCatType = targetType === 'income' ? 'income' : 'expense';
        const key = `${expectedCatType}:${normalizeLookupKey(categoryName)}`;
        if (!ctx.knownCategoriesByKey.has(key)) {
          addIssue(
            'category',
            `Category "${categoryName}" does not exist yet — resolve in Step 5`,
            'warning',
          );
          const entry = unknownCategoryTracker.get(key) ?? { name: categoryName, rows: [] };
          entry.rows.push(rawRow.rowNumber);
          unknownCategoryTracker.set(key, entry);
        }
      }
    } else if (targetType === 'investments') {
      const accountName = mappedValues.account ?? '';
      if (accountName) {
        const key = normalizeLookupKey(accountName);
        if (!ctx.knownAccountsByKey.has(key)) {
          addIssue(
            'account',
            `Linked account "${accountName}" not found — resolve in Step 5`,
            'warning',
          );
          const entry = unknownAccountTracker.get(key) ?? { name: accountName, rows: [] };
          entry.rows.push(rawRow.rowNumber);
          unknownAccountTracker.set(key, entry);
        }
      }
    }

    let isDuplicate = false;
    let duplicateMatchId: string | null = null;
    let duplicateReason: string | null = null;
    let duplicateKey: string | null = null;

    if (normalized) {
      duplicateKey = buildDuplicateKey(targetType, normalized);
      if (duplicateKey) {
        const existingId = ctx.existingDuplicateIds.get(duplicateKey);
        if (existingId) {
          isDuplicate = true;
          duplicateMatchId = existingId;
          duplicateReason = 'Matches an existing record in your FinFlow workspace';
        } else if (seenFileKeys.has(duplicateKey)) {
          isDuplicate = true;
          duplicateReason = `Duplicate of row #${seenFileKeys.get(duplicateKey)} in this file`;
        } else {
          seenFileKeys.set(duplicateKey, rawRow.rowNumber);
        }
      }
    }

    if (isDuplicate) {
      duplicateCount += 1;
      addIssue(
        targetType === 'expenses' ? 'merchant' : targetType === 'income' ? 'title' : 'name',
        duplicateReason ?? 'Potential duplicate detected',
        'warning',
      );
    }

    const hasError = issues.some((issue) => issue.severity === 'error');
    const hasWarning = issues.some((issue) => issue.severity === 'warning');
    const status: ValidatedImportRow['status'] = hasError
      ? 'error'
      : hasWarning
        ? 'warning'
        : 'valid';

    if (status === 'error') {
      errorCount += 1;
    } else if (status === 'warning') {
      warningCount += 1;
      validCount += 1;
    } else {
      validCount += 1;
    }

    return {
      rowNumber: rawRow.rowNumber,
      cells: rawRow.cells,
      mappedValues,
      status,
      issues,
      isDuplicate,
      duplicateMatchId,
      duplicateReason,
      duplicateKey,
      normalized: hasError ? null : normalized,
    };
  });

  const unknownAccounts: UnknownEntityItem[] = Array.from(unknownAccountTracker.entries()).map(
    ([normalizedName, item]) => ({
      name: item.name,
      normalizedName,
      occurrences: item.rows.length,
      rowNumbers: item.rows,
    }),
  );

  const unknownCategories: UnknownEntityItem[] = Array.from(unknownCategoryTracker.entries()).map(
    ([compositeKey, item]) => ({
      name: item.name,
      normalizedName: compositeKey.includes(':') ? compositeKey.slice(compositeKey.indexOf(':') + 1) : compositeKey,
      occurrences: item.rows.length,
      rowNumbers: item.rows,
    }),
  );

  return {
    rows: validatedRows,
    unknownAccounts,
    unknownCategories,
    summary: {
      totalRows: rawRows.length,
      validCount,
      warningCount,
      errorCount,
      skippedCount,
      duplicateCount,
    },
  };
}

function parseAndValidateSingleRow(
  targetType: ImportEntityType,
  values: Record<string, string>,
  defaultCurrency: CurrencyCode,
  addIssue: (field: string, message: string, severity?: 'error' | 'warning') => void,
): Record<string, unknown> | null {
  switch (targetType) {
    case 'income': {
      const currencyRes = parseCurrencyOrDefault(values.currency ?? '', defaultCurrency);
      if (!currencyRes.valid) {
        addIssue('currency', `Unsupported currency "${values.currency}"`);
      }
      const dateIso = parseFlexibleDate(values.date ?? '');
      if (!dateIso) {
        addIssue('date', 'Invalid or missing date (use YYYY-MM-DD)');
      }
      const amountMinor = parseMoneyToMinor(values.amount ?? '', currencyRes.currency);
      if (amountMinor === null || amountMinor <= 0) {
        addIssue('amount', 'Amount must be a positive number');
      }

      const candidate = {
        date: dateIso ?? '',
        title: values.title ?? '',
        amountMinor: amountMinor ?? 0,
        currency: currencyRes.currency,
        accountName: values.account ?? '',
        categoryName: values.category ?? '',
        status: (values.status || 'received').toLowerCase(),
        tags: parseTagsCell(values.tags ?? ''),
        notes: values.notes ?? '',
      };

      const parsed = normalizedIncomeRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          const field = mapZodPathToField(err.path[0]);
          if (field === 'date' && !dateIso) continue;
          if (field === 'amount' && (amountMinor === null || amountMinor <= 0)) continue;
          addIssue(field, err.message);
        }
        return null;
      }
      return parsed.data as unknown as Record<string, unknown>;
    }

    case 'expenses': {
      const currencyRes = parseCurrencyOrDefault(values.currency ?? '', defaultCurrency);
      if (!currencyRes.valid) {
        addIssue('currency', `Unsupported currency "${values.currency}"`);
      }
      const dateIso = parseFlexibleDate(values.date ?? '');
      if (!dateIso) {
        addIssue('date', 'Invalid or missing date (use YYYY-MM-DD)');
      }
      const amountMinor = parseMoneyToMinor(values.amount ?? '', currencyRes.currency);
      if (amountMinor === null || amountMinor <= 0) {
        addIssue('amount', 'Amount must be a positive number');
      }

      const candidate = {
        date: dateIso ?? '',
        merchant: values.merchant ?? '',
        amountMinor: amountMinor ?? 0,
        currency: currencyRes.currency,
        accountName: values.account ?? '',
        categoryName: values.category ?? '',
        paymentMethod: (values.paymentMethod || 'upi').toLowerCase(),
        tags: parseTagsCell(values.tags ?? ''),
        notes: values.notes ?? '',
      };

      const parsed = normalizedExpenseRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          const field = mapZodPathToField(err.path[0]);
          if (field === 'date' && !dateIso) continue;
          if (field === 'amount' && (amountMinor === null || amountMinor <= 0)) continue;
          addIssue(field, err.message);
        }
        return null;
      }
      return parsed.data as unknown as Record<string, unknown>;
    }

    case 'accounts': {
      const currencyRes = parseCurrencyOrDefault(values.currency ?? '', defaultCurrency);
      if (!currencyRes.valid) {
        addIssue('currency', `Unsupported currency "${values.currency}"`);
      }
      const balanceMinor = parseMoneyToMinor(
        values.openingBalance || '0',
        currencyRes.currency,
      );
      if (balanceMinor === null) {
        addIssue('openingBalance', 'Opening balance must be a valid number');
      }
      const creditLimitMinor = values.creditLimit
        ? parseMoneyToMinor(values.creditLimit, currencyRes.currency)
        : null;
      if (values.creditLimit && creditLimitMinor === null) {
        addIssue('creditLimit', 'Credit limit must be a valid non-negative number');
      }

      const candidate = {
        name: values.name ?? '',
        type: (values.type ?? '').toLowerCase(),
        currency: currencyRes.currency,
        openingBalanceMinor: balanceMinor ?? 0,
        bankName: values.bankName ? values.bankName : null,
        last4: values.last4 ? values.last4 : null,
        creditLimitMinor,
      };

      const parsed = normalizedAccountRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          addIssue(mapZodPathToField(err.path[0]), err.message);
        }
        return null;
      }
      return parsed.data as unknown as Record<string, unknown>;
    }

    case 'categories': {
      const budgetMinor = values.budget
        ? parseMoneyToMinor(values.budget, defaultCurrency)
        : null;
      if (values.budget && budgetMinor === null) {
        addIssue('budget', 'Monthly budget must be a valid non-negative number');
      }

      const candidate = {
        name: values.name ?? '',
        type: (values.type ?? '').toLowerCase(),
        budgetMinor,
        icon: (values.icon || 'folder').toLowerCase(),
        color: (values.color || 'sky').toLowerCase(),
      };

      const parsed = normalizedCategoryRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          addIssue(mapZodPathToField(err.path[0]), err.message);
        }
        return null;
      }
      return parsed.data as unknown as Record<string, unknown>;
    }

    case 'loans': {
      const currencyRes = parseCurrencyOrDefault(values.currency ?? '', defaultCurrency);
      if (!currencyRes.valid) {
        addIssue('currency', `Unsupported currency "${values.currency}"`);
      }
      const principalMinor = parseMoneyToMinor(values.principal ?? '', currencyRes.currency);
      if (principalMinor === null || principalMinor <= 0) {
        addIssue('principal', 'Principal must be a positive number');
      }
      const startDateIso = parseFlexibleDate(values.startDate ?? '');
      if (!startDateIso) {
        addIssue('startDate', 'Invalid or missing start date (use YYYY-MM-DD)');
      }
      const dueDateIso = values.dueDate ? parseFlexibleDate(values.dueDate) : null;
      if (values.dueDate && !dueDateIso) {
        addIssue('dueDate', 'Invalid due date (use YYYY-MM-DD)');
      }
      const parsedRate = values.interestRate ? Number(values.interestRate.replace(/%/g, '').trim()) : 0;
      if (Number.isNaN(parsedRate)) {
        addIssue('interestRate', 'Interest rate must be numeric');
      }

      const candidate = {
        direction: (values.direction ?? '').toLowerCase(),
        counterpartyName: values.counterpartyName ?? '',
        principalMinor: principalMinor ?? 0,
        currency: currencyRes.currency,
        interestType: (values.interestType || 'none').toLowerCase(),
        interestRate: Number.isNaN(parsedRate) ? 0 : parsedRate,
        startDate: startDateIso ?? '',
        dueDate: dueDateIso,
        status: (values.status || 'active').toLowerCase(),
        counterpartyEmail: values.counterpartyEmail ? values.counterpartyEmail : null,
        counterpartyPhone: values.counterpartyPhone ? values.counterpartyPhone : null,
        notes: values.notes ?? '',
      };

      const parsed = normalizedLoanRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          const field = mapZodPathToField(err.path[0]);
          if (field === 'principal' && (principalMinor === null || principalMinor <= 0)) continue;
          if (field === 'startDate' && !startDateIso) continue;
          addIssue(field, err.message);
        }
        return null;
      }
      return parsed.data as unknown as Record<string, unknown>;
    }

    case 'investments': {
      const currencyRes = parseCurrencyOrDefault(values.currency ?? '', defaultCurrency);
      if (!currencyRes.valid) {
        addIssue('currency', `Unsupported currency "${values.currency}"`);
      }
      const qty = Number((values.quantity ?? '').replace(/,/g, '').trim());
      if (!Number.isFinite(qty) || qty <= 0) {
        addIssue('quantity', 'Quantity must be a positive number');
      }
      const avgBuyPriceMinor = parseMoneyToMinor(values.avgBuyPrice ?? '', currencyRes.currency);
      if (avgBuyPriceMinor === null || avgBuyPriceMinor <= 0) {
        addIssue('avgBuyPrice', 'Average buy price must be a positive number');
      }

      const candidate = {
        assetType: (values.assetType ?? '').toLowerCase(),
        symbol: values.symbol ?? '',
        name: values.name ?? '',
        exchange: values.exchange ?? '',
        quantity: Number.isFinite(qty) ? qty : 0,
        avgBuyPriceMinor: avgBuyPriceMinor ?? 0,
        currency: currencyRes.currency,
        accountName: values.account ? values.account : null,
        notes: values.notes ?? '',
      };

      const parsed = normalizedInvestmentRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          const field = mapZodPathToField(err.path[0]);
          if (field === 'quantity' && (!Number.isFinite(qty) || qty <= 0)) continue;
          if (field === 'avgBuyPrice' && (avgBuyPriceMinor === null || avgBuyPriceMinor <= 0)) continue;
          addIssue(field, err.message);
        }
        return null;
      }
      return parsed.data as unknown as Record<string, unknown>;
    }
  }
}

function mapZodPathToField(segment: string | number | symbol | undefined): string {
  const key = String(segment ?? '');
  const map: Record<string, string> = {
    amountMinor: 'amount',
    accountName: 'account',
    categoryName: 'category',
    openingBalanceMinor: 'openingBalance',
    creditLimitMinor: 'creditLimit',
    budgetMinor: 'budget',
    principalMinor: 'principal',
    avgBuyPriceMinor: 'avgBuyPrice',
  };
  return map[key] ?? key;
}
