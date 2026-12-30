import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  IMPORT_ENTITY_TYPES,
  IMPORT_LIMITS,
  type ImportEntityType,
} from '@/constants/import-export';
import { ValidationError } from '@/lib/errors';
import { fromMinor } from '@/lib/money';
import { autoMapColumns } from './mapper';
import type { JsonBackupEnvelope, ParseImportResponseDTO, RawImportRow } from './schema';

export type MultiModuleBackupKey =
  | 'accounts'
  | 'transfers'
  | 'balanceAdjustments'
  | 'categories'
  | 'tags'
  | 'income'
  | 'expenses'
  | 'budgets'
  | 'bills'
  | 'billPayments'
  | 'loans'
  | 'loanPayments'
  | 'holdings'
  | 'investmentTransactions'
  | 'watchlist'
  | 'assets'
  | 'liabilities'
  | 'netWorthSnapshots'
  | 'goals';

export const BACKUP_MODULE_KEYS: readonly MultiModuleBackupKey[] = [
  'accounts',
  'transfers',
  'balanceAdjustments',
  'categories',
  'tags',
  'income',
  'expenses',
  'budgets',
  'bills',
  'billPayments',
  'loans',
  'loanPayments',
  'holdings',
  'investmentTransactions',
  'watchlist',
  'assets',
  'liabilities',
  'netWorthSnapshots',
  'goals',
] as const;

const MODULE_KEY_ALIASES: Record<string, MultiModuleBackupKey> = {
  account: 'accounts',
  accounts: 'accounts',
  transfer: 'transfers',
  transfers: 'transfers',
  balanceadjustment: 'balanceAdjustments',
  balanceadjustments: 'balanceAdjustments',
  balance_adjustments: 'balanceAdjustments',
  category: 'categories',
  categories: 'categories',
  tag: 'tags',
  tags: 'tags',
  income: 'income',
  incomes: 'income',
  expense: 'expenses',
  expenses: 'expenses',
  budget: 'budgets',
  budgets: 'budgets',
  bill: 'bills',
  bills: 'bills',
  billpayment: 'billPayments',
  billpayments: 'billPayments',
  bill_payments: 'billPayments',
  loan: 'loans',
  loans: 'loans',
  loanpayment: 'loanPayments',
  loanpayments: 'loanPayments',
  loan_payments: 'loanPayments',
  holding: 'holdings',
  holdings: 'holdings',
  investment: 'holdings',
  investments: 'holdings',
  investmenttransaction: 'investmentTransactions',
  investmenttransactions: 'investmentTransactions',
  investment_transactions: 'investmentTransactions',
  watchlist: 'watchlist',
  watchlists: 'watchlist',
  investment_watchlists: 'watchlist',
  asset: 'assets',
  assets: 'assets',
  liability: 'liabilities',
  liabilities: 'liabilities',
  networthsnapshot: 'netWorthSnapshots',
  networthsnapshots: 'netWorthSnapshots',
  net_worth_snapshots: 'netWorthSnapshots',
  goal: 'goals',
  goals: 'goals',
  financialgoals: 'goals',
  financial_goals: 'goals',
};

const BACKUP_KEY_TO_IMPORT_ENTITY: Partial<Record<MultiModuleBackupKey, ImportEntityType>> = {
  accounts: 'accounts',
  categories: 'categories',
  income: 'income',
  expenses: 'expenses',
  budgets: 'budgets',
  loans: 'loans',
  holdings: 'investments',
};

/**
 * Converts any JSON primitive or value into a clean string without risking
 * `[object Object]` output.
 */
export function jsonValueToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => jsonValueToString(item))
      .filter(Boolean)
      .join(', ');
  }
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickCurrency(raw: unknown, fallback: CurrencyCode): CurrencyCode {
  if (typeof raw === 'string') {
    const upper = raw.trim().toUpperCase();
    if ((SUPPORTED_CURRENCY_CODES as readonly string[]).includes(upper)) {
      return upper as CurrencyCode;
    }
  }
  return fallback;
}

function isImportEntity(value: string): value is ImportEntityType {
  return (IMPORT_ENTITY_TYPES as readonly string[]).includes(value);
}

function normalizeModuleKey(rawKey: string): MultiModuleBackupKey | null {
  const cleaned = rawKey
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const compact = cleaned.replace(/_/g, '');
  return MODULE_KEY_ALIASES[cleaned] ?? MODULE_KEY_ALIASES[compact] ?? null;
}

function normalizeImportEntityAlias(raw: string | undefined): ImportEntityType | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (isImportEntity(cleaned)) return cleaned;
  const modKey = normalizeModuleKey(cleaned);
  if (!modKey) return null;
  return BACKUP_KEY_TO_IMPORT_ENTITY[modKey] ?? null;
}

/**
 * Minor-unit money fields present inside FinFlow full-backup JSON documents.
 */
const MINOR_MONEY_FIELDS = new Set<string>([
  'amount',
  'amountMinor',
  'feeMinor',
  'openingBalance',
  'currentBalance',
  'minimumBalance',
  'creditLimit',
  'previousBalanceMinor',
  'newBalanceMinor',
  'deltaMinor',
  'budget',
  'principal',
  'avgBuyPrice',
  'price',
  'fees',
  'monthlyInstallmentMinor',
  'purchaseValue',
  'currentValue',
  'outstanding',
  'emi',
  'accountsMinor',
  'creditCardDebtMinor',
  'investmentsMinor',
  'assetsMinor',
  'liabilitiesMinor',
  'borrowedLoansMinor',
  'totalAssetsMinor',
  'totalLiabilitiesMinor',
  'netWorthMinor',
  'targetMinor',
  'currentMinor',
  'monthlyContributionMinor',
]);

/**
 * Flattens a single JSON record into string cell pairs suitable for the Import Wizard.
 * Handles nested `counterparty`, `recurrenceRule`, `emi`, `fixedReturn`, `sip`, arrays (like `tags`),
 * ISO dates, and minor-to-major conversion when `unitMode === 'minor'`.
 */
function flattenJsonRecord(
  record: Record<string, unknown>,
  unitMode: 'minor' | 'major',
  defaultCurrency: CurrencyCode,
): Record<string, string> {
  const currency = pickCurrency(record.currency, defaultCurrency);
  const out: Record<string, string> = {};

  const formatMoney = (val: unknown): string => {
    if (unitMode === 'minor' && typeof val === 'number' && Number.isFinite(val)) {
      return String(fromMinor(Math.trunc(val), currency));
    }
    return jsonValueToString(val);
  };

  const formatDate = (val: unknown): string => {
    const text = jsonValueToString(val);
    return /^\d{4}-\d{2}-\d{2}T/.test(text) ? text.slice(0, 10) : text;
  };

  for (const [rawKey, rawValue] of Object.entries(record)) {
    if (
      rawKey === '_id' ||
      rawKey === '__v' ||
      rawKey === 'id' ||
      rawKey === 'userId' ||
      rawKey === 'deletedAt' ||
      rawKey === 'createdAt' ||
      rawKey === 'updatedAt' ||
      rawKey === 'normalizedMerchant' ||
      rawKey === 'normalizedName' ||
      rawKey === 'attachments' ||
      rawKey === 'recurrenceParentId' ||
      rawKey === 'recurrenceOccurrenceKey' ||
      rawKey === 'groupExpenseId' ||
      rawKey === 'isDemo' ||
      rawKey === 'isSplit' ||
      rawKey === 'lastLossAlertAt' ||
      rawKey === 'lastSipRemindedAt' ||
      rawKey === 'lastOverdueNotifiedAt' ||
      rawKey === 'thresholdAlertSentMonth' ||
      rawKey === 'exceededAlertSentMonth'
    ) {
      continue;
    }

    if (rawKey === 'counterparty' && isPlainObject(rawValue)) {
      if (rawValue.name !== undefined) out.counterpartyName = jsonValueToString(rawValue.name);
      if (rawValue.email !== undefined) out.counterpartyEmail = jsonValueToString(rawValue.email);
      if (rawValue.phone !== undefined) out.counterpartyPhone = jsonValueToString(rawValue.phone);
      continue;
    }

    if (rawKey === 'recurrenceRule' && isPlainObject(rawValue)) {
      if (rawValue.frequency !== undefined) {
        out.recurrenceFrequency = jsonValueToString(rawValue.frequency);
      }
      continue;
    }

    if (rawKey === 'emi' && isPlainObject(rawValue)) {
      if (rawValue.amount !== undefined) out.emiAmount = formatMoney(rawValue.amount);
      if (rawValue.frequency !== undefined)
        out.emiFrequency = jsonValueToString(rawValue.frequency);
      if (rawValue.totalInstallments !== undefined) {
        out.totalInstallments = jsonValueToString(rawValue.totalInstallments);
      }
      continue;
    }

    if (rawKey === 'fixedReturn' && isPlainObject(rawValue)) {
      if (rawValue.annualRatePercent !== undefined) {
        out.annualRatePercent = jsonValueToString(rawValue.annualRatePercent);
      }
      if (rawValue.startDate !== undefined) out.startDate = formatDate(rawValue.startDate);
      if (rawValue.maturityDate !== undefined && rawValue.maturityDate !== null) {
        out.maturityDate = formatDate(rawValue.maturityDate);
      }
      if (rawValue.compoundingFrequency !== undefined) {
        out.compoundingFrequency = jsonValueToString(rawValue.compoundingFrequency);
      }
      if (
        rawValue.monthlyInstallmentMinor !== undefined &&
        rawValue.monthlyInstallmentMinor !== null
      ) {
        out.monthlyInstallment = formatMoney(rawValue.monthlyInstallmentMinor);
      }
      continue;
    }

    if (rawKey === 'sip' && isPlainObject(rawValue)) {
      if (rawValue.amountMinor !== undefined) out.sipAmount = formatMoney(rawValue.amountMinor);
      if (rawValue.frequency !== undefined)
        out.sipFrequency = jsonValueToString(rawValue.frequency);
      if (rawValue.dayOfMonth !== undefined) {
        out.sipDayOfMonth = jsonValueToString(rawValue.dayOfMonth);
      }
      if (rawValue.active !== undefined) out.sipActive = jsonValueToString(rawValue.active);
      continue;
    }

    if (
      rawKey === 'date' ||
      rawKey === 'startDate' ||
      rawKey === 'dueDate' ||
      rawKey === 'maturityDate' ||
      rawKey === 'deadline' ||
      rawKey === 'occurredAt' ||
      rawKey === 'performedAt' ||
      rawKey === 'purchaseDate' ||
      rawKey === 'snapshotDate'
    ) {
      out[rawKey] = formatDate(rawValue);
      continue;
    }

    if (
      unitMode === 'minor' &&
      MINOR_MONEY_FIELDS.has(rawKey) &&
      typeof rawValue === 'number' &&
      Number.isFinite(rawValue)
    ) {
      out[rawKey] = String(fromMinor(Math.trunc(rawValue), currency));
      continue;
    }

    out[rawKey] = jsonValueToString(rawValue);
  }

  return out;
}

export interface DetectedJsonStructure {
  kind: 'single' | 'multi';
  unitMode: 'minor' | 'major';
  detectedModule: ImportEntityType | null;
  currency: CurrencyCode;
  schemaVersion: string;
  exportedAt: string;
  modules: Partial<Record<MultiModuleBackupKey, Array<Record<string, unknown>>>>;
  moduleCounts: Record<string, number>;
}

/**
 * Inspects any parsed JSON payload and classifies it as either a single-module array/wrapper
 * or a multi-module backup/bundle. Handles FinFlow exports, legacy full backups, and generic JSON.
 */
export function inspectJsonImportPayload(
  rawJson: unknown,
  fallbackTarget: ImportEntityType = 'expenses',
  defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
): DetectedJsonStructure {
  const nowIso = new Date().toISOString();

  // Case 1: Plain array of records -> single module
  if (Array.isArray(rawJson)) {
    const records = rawJson.filter(isPlainObject);
    if (records.length === 0) {
      throw new ValidationError('JSON array contains no valid record objects.');
    }
    const key = moduleKeyForImportEntity(fallbackTarget);
    return {
      kind: 'single',
      unitMode: 'major',
      detectedModule: fallbackTarget,
      currency: defaultCurrency,
      schemaVersion: IMPORT_LIMITS.BACKUP_SCHEMA_VERSION,
      exportedAt: nowIso,
      modules: { [key]: records },
      moduleCounts: { [key]: records.length },
    };
  }

  if (!isPlainObject(rawJson)) {
    throw new ValidationError('JSON file must contain an array of objects or a JSON object.');
  }

  const currency = pickCurrency(rawJson.currency, defaultCurrency);
  const schemaVersion =
    typeof rawJson.schemaVersion === 'string' && rawJson.schemaVersion.trim()
      ? rawJson.schemaVersion.trim()
      : IMPORT_LIMITS.BACKUP_SCHEMA_VERSION;
  const exportedAt =
    typeof rawJson.exportedAt === 'string' && rawJson.exportedAt.trim()
      ? rawJson.exportedAt.trim()
      : nowIso;

  const explicitUnitMode =
    rawJson.unitMode === 'minor' || rawJson.unitMode === 'major' ? rawJson.unitMode : null;
  const explicitModule = normalizeImportEntityAlias(
    typeof rawJson.module === 'string' ? rawJson.module : undefined,
  );

  // Case 2: FinFlow single-module export or wrapped single array ({ data: [...], rows: [...], items: [...], records: [...] })
  for (const wrapperKey of ['data', 'rows', 'items', 'records'] as const) {
    const candidate = rawJson[wrapperKey];
    if (Array.isArray(candidate)) {
      const records = candidate.filter(isPlainObject);
      if (records.length === 0) {
        throw new ValidationError(`JSON "${wrapperKey}" array contains no valid record objects.`);
      }
      const resolvedModule = explicitModule ?? fallbackTarget;
      const modKey = moduleKeyForImportEntity(resolvedModule);
      return {
        kind: 'single',
        unitMode: explicitUnitMode ?? 'major',
        detectedModule: resolvedModule,
        currency,
        schemaVersion,
        exportedAt,
        modules: { [modKey]: records },
        moduleCounts: { [modKey]: records.length },
      };
    }
  }

  // Case 3: Multi-module envelope ({ data: { accounts: [...], expenses: [...] } }) or top-level ({ expenses: [...], income: [...] })
  const container = isPlainObject(rawJson.data) ? rawJson.data : rawJson;
  const isFinFlowBackupEnvelope =
    isPlainObject(rawJson.data) &&
    (rawJson.app === 'FinFlow' || typeof rawJson.schemaVersion === 'string');

  const modules: Partial<Record<MultiModuleBackupKey, Array<Record<string, unknown>>>> = {};
  const moduleCounts: Record<string, number> = {};

  for (const [key, value] of Object.entries(container)) {
    if (!Array.isArray(value)) continue;
    const canonical = normalizeModuleKey(key);
    if (!canonical) continue;
    const records = value.filter(isPlainObject);
    if (records.length > 0) {
      modules[canonical] = records;
      moduleCounts[canonical] = records.length;
    } else {
      moduleCounts[canonical] = 0;
    }
  }

  const nonEmptyKeys = (Object.keys(modules) as MultiModuleBackupKey[]).filter(
    (k) => (modules[k]?.length ?? 0) > 0,
  );

  if (nonEmptyKeys.length === 0) {
    throw new ValidationError(
      'No importable records found in JSON. Provide an array of records or module keys like "expenses", "income", "accounts", "categories", "budgets", "loans", or "investments".',
    );
  }

  const inferredUnitMode: 'minor' | 'major' =
    explicitUnitMode ?? (isFinFlowBackupEnvelope && !explicitModule ? 'minor' : 'major');

  const singleMatchedKey = nonEmptyKeys.length === 1 ? nonEmptyKeys[0] : null;
  const detectedModule = singleMatchedKey
    ? (BACKUP_KEY_TO_IMPORT_ENTITY[singleMatchedKey] ?? fallbackTarget)
    : explicitModule;

  return {
    kind: nonEmptyKeys.length > 1 || isFinFlowBackupEnvelope ? 'multi' : 'single',
    unitMode: inferredUnitMode,
    detectedModule,
    currency,
    schemaVersion,
    exportedAt,
    modules,
    moduleCounts,
  };
}

export function moduleKeyForImportEntity(entity: ImportEntityType): MultiModuleBackupKey {
  if (entity === 'investments') return 'holdings';
  return entity;
}

/**
 * Normalizes any supported JSON payload into a canonical JsonBackupEnvelope
 * ready for `importExportService.restoreJsonBackup`.
 */
export function normalizeFlexibleJsonToBackupEnvelope(
  rawJson: unknown,
  fallbackTarget: ImportEntityType = 'expenses',
  defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
): {
  envelope: JsonBackupEnvelope;
  unitMode: 'minor' | 'major';
  detectedModule: ImportEntityType | null;
} {
  const inspected = inspectJsonImportPayload(rawJson, fallbackTarget, defaultCurrency);

  const data: JsonBackupEnvelope['data'] = {
    accounts: inspected.modules.accounts ?? [],
    transfers: inspected.modules.transfers ?? [],
    balanceAdjustments: inspected.modules.balanceAdjustments ?? [],
    categories: inspected.modules.categories ?? [],
    tags: inspected.modules.tags ?? [],
    income: inspected.modules.income ?? [],
    expenses: inspected.modules.expenses ?? [],
    budgets: inspected.modules.budgets ?? [],
    bills: inspected.modules.bills ?? [],
    billPayments: inspected.modules.billPayments ?? [],
    loans: inspected.modules.loans ?? [],
    loanPayments: inspected.modules.loanPayments ?? [],
    holdings: inspected.modules.holdings ?? [],
    investmentTransactions: inspected.modules.investmentTransactions ?? [],
    watchlist: inspected.modules.watchlist ?? [],
    assets: inspected.modules.assets ?? [],
    liabilities: inspected.modules.liabilities ?? [],
    netWorthSnapshots: inspected.modules.netWorthSnapshots ?? [],
    goals: inspected.modules.goals ?? [],
  };

  const envelope: JsonBackupEnvelope = {
    schemaVersion: inspected.schemaVersion,
    app: 'FinFlow',
    module: inspected.kind === 'single' ? (inspected.detectedModule ?? undefined) : undefined,
    unitMode: inspected.unitMode,
    exportedAt: inspected.exportedAt,
    currency: inspected.currency,
    counts: inspected.moduleCounts,
    data,
  };

  return {
    envelope,
    unitMode: inspected.unitMode,
    detectedModule: inspected.detectedModule,
  };
}

/**
 * Parses an uploaded .json buffer into the unified ParseImportResponseDTO used by the Import Wizard.
 */
export function parseUploadedJson(
  buffer: Buffer,
  fileName: string,
  targetType: ImportEntityType,
  requestedSheet?: string,
  defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
): ParseImportResponseDTO {
  const cleanFileName = fileName.replace(/[^a-zA-Z0-9._-\s]/g, '_').trim() || 'upload.json';
  if (buffer.byteLength === 0) {
    throw new ValidationError('Uploaded JSON file is empty.');
  }
  if (buffer.byteLength > IMPORT_LIMITS.MAX_JSON_BACKUP_BYTES) {
    throw new ValidationError('JSON file exceeds the 10 MB upload limit.');
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(buffer.toString('utf-8').replace(/^\uFEFF/, ''));
  } catch {
    throw new ValidationError('Invalid JSON syntax. Please check commas, quotes, and brackets.');
  }

  const inspected = inspectJsonImportPayload(rawJson, targetType, defaultCurrency);
  const availableKeys = (Object.keys(inspected.modules) as MultiModuleBackupKey[]).filter(
    (k) => (inspected.modules[k]?.length ?? 0) > 0,
  );

  // Pick which module to preview in the Import Wizard
  const requestedCanonical = requestedSheet ? normalizeModuleKey(requestedSheet) : null;
  const preferredCanonical = moduleKeyForImportEntity(targetType);

  const selectedKey: MultiModuleBackupKey =
    (requestedCanonical && availableKeys.includes(requestedCanonical)
      ? requestedCanonical
      : null) ??
    (availableKeys.includes(preferredCanonical) ? preferredCanonical : null) ??
    availableKeys[0];

  const records = inspected.modules[selectedKey] ?? [];
  const truncated = records.length > IMPORT_LIMITS.MAX_ROWS;
  const bounded = records.slice(0, IMPORT_LIMITS.MAX_ROWS);

  // Union of all header keys across bounded rows (preserving insertion order)
  const headerSet = new Set<string>();
  const flattenedList: Array<Record<string, string>> = [];

  for (const record of bounded) {
    const flat = flattenJsonRecord(record, inspected.unitMode, inspected.currency);
    for (const k of Object.keys(flat)) {
      headerSet.add(k);
    }
    flattenedList.push(flat);
  }

  const headers = Array.from(headerSet);
  if (headers.length === 0) {
    throw new ValidationError('JSON records contain no importable fields.');
  }

  const rows: RawImportRow[] = flattenedList.map((flat, idx) => {
    const cells: Record<string, string> = {};
    for (const header of headers) {
      cells[header] = flat[header] ?? '';
    }
    return { rowNumber: idx + 1, cells };
  });

  const resolvedTarget: ImportEntityType =
    BACKUP_KEY_TO_IMPORT_ENTITY[selectedKey] ?? inspected.detectedModule ?? targetType;

  return {
    fileName: cleanFileName,
    fileType: 'json',
    targetType: resolvedTarget,
    sheets: availableKeys,
    selectedSheet: selectedKey,
    headers,
    totalRows: rows.length,
    suggestedMapping: autoMapColumns(resolvedTarget, headers),
    rows,
    truncated,
    isMultiModule: inspected.kind === 'multi',
    detectedModule: inspected.detectedModule,
    moduleCounts: inspected.moduleCounts,
    unitMode: inspected.unitMode,
  };
}
