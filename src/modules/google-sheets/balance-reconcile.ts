import { ACCOUNT_TYPES, type AccountType } from '@/constants/accounts';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  normalizeAccountType,
  normalizeLookupKey,
  parseMoneyToMinor,
} from '@/modules/import-export/mapper';

export interface SheetAccountBalanceRow {
  name: string;
  normalizedName: string;
  type: AccountType;
  currency: CurrencyCode;
  openingBalanceMinor: number | null;
  currentBalanceMinor: number;
  bankName: string | null;
  last4: string | null;
  creditLimitMinor: number | null;
}

export interface LocalAccountSnapshot {
  id: string;
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  openingBalanceMinor: number;
  currentBalanceMinor: number;
}

export type BalanceReconciliationAction = 'add_income' | 'add_expense' | 'none';
export type BalanceReconciliationSource =
  'user_confirmed' | 'sheet_mismatch' | 'ledger_drift' | 'matched';

export interface AccountReconciliationPlanItem {
  accountId: string;
  accountName: string;
  currency: CurrencyCode;
  previousBalanceMinor: number;
  ledgerBalanceMinor: number;
  sheetBalanceMinor: number | null;
  targetBalanceMinor: number;
  /** Adjustment needed on transactions (targetBalance - ledgerBalance). Positive => add income, negative => add expense. */
  transactionDeltaMinor: number;
  /** Adjustment needed on Account.currentBalance (targetBalance - previousBalance). */
  accountBalanceDeltaMinor: number;
  source: BalanceReconciliationSource;
  action: BalanceReconciliationAction;
}

export interface BalanceReconciliationPlan {
  items: AccountReconciliationPlanItem[];
  newAccountsFromSheet: SheetAccountBalanceRow[];
  matchedCount: number;
  mismatchCount: number;
  adjustmentsPlanned: number;
  totalAdjustedIncomeMinor: number;
  totalAdjustedExpenseMinor: number;
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return '';
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findColumnIndex(headers: readonly string[], candidates: readonly string[]): number {
  const normHeaders = headers.map(normalizeHeader);
  for (const cand of candidates) {
    const idx = normHeaders.indexOf(cand);
    if (idx >= 0) return idx;
  }
  for (const cand of candidates) {
    const idx = normHeaders.findIndex((h) => h.includes(cand));
    if (idx >= 0) return idx;
  }
  return -1;
}

function pickCurrency(raw: string, fallback: CurrencyCode): CurrencyCode {
  const upper = raw.trim().toUpperCase();
  if ((SUPPORTED_CURRENCY_CODES as readonly string[]).includes(upper)) {
    return upper as CurrencyCode;
  }
  return fallback;
}

function pickAccountType(raw: string): AccountType {
  const normalized = normalizeAccountType(raw);
  if ((ACCOUNT_TYPES as readonly string[]).includes(normalized)) {
    return normalized as AccountType;
  }
  return 'bank';
}

/**
 * Parses rows read from a Google Sheet `Accounts` or `Bank Accounts` tab into
 * canonical integer minor-unit balance snapshots. Safely ignores blank/totals rows.
 */
export function parseSheetAccountBalances(
  values: readonly (readonly unknown[])[],
  fallbackCurrency: CurrencyCode = DEFAULT_CURRENCY,
): SheetAccountBalanceRow[] {
  if (!values || values.length < 2) return [];

  const headers = values[0].map((v) => cellToString(v));
  const nameIdx = findColumnIndex(headers, ['account name', 'name', 'account']);
  const currentBalIdx = findColumnIndex(headers, ['current balance', 'balance', 'closing balance']);
  if (nameIdx < 0 || currentBalIdx < 0) return [];

  const openingBalIdx = findColumnIndex(headers, ['opening balance', 'initial balance']);
  const typeIdx = findColumnIndex(headers, ['account type', 'type']);
  const currencyIdx = findColumnIndex(headers, ['currency', 'ccy']);
  const bankIdx = findColumnIndex(headers, [
    'bank institution',
    'bank name',
    'bank',
    'institution',
  ]);
  const last4Idx = findColumnIndex(headers, ['last 4 digits', 'last4', 'last 4']);
  const creditLimitIdx = findColumnIndex(headers, ['credit limit', 'limit']);

  const parsed: SheetAccountBalanceRow[] = [];
  const seenNames = new Set<string>();

  for (let i = 1; i < values.length; i += 1) {
    const row = values[i];
    if (!row || row.length === 0) continue;

    const name = cellToString(row[nameIdx]);
    if (!name) continue;
    const normName = normalizeLookupKey(name);
    if (normName === 'total' || normName === 'totals' || seenNames.has(normName)) {
      continue;
    }

    const currency =
      currencyIdx >= 0
        ? pickCurrency(cellToString(row[currencyIdx]), fallbackCurrency)
        : fallbackCurrency;
    const currentRaw = cellToString(row[currentBalIdx]);
    if (!currentRaw) continue;
    const currentBalanceMinor = parseMoneyToMinor(currentRaw, currency);
    if (currentBalanceMinor === null) continue;

    const openingRaw = openingBalIdx >= 0 ? cellToString(row[openingBalIdx]) : '';
    const openingBalanceMinor = openingRaw ? parseMoneyToMinor(openingRaw, currency) : null;

    const creditRaw = creditLimitIdx >= 0 ? cellToString(row[creditLimitIdx]) : '';
    const creditLimitMinor = creditRaw ? parseMoneyToMinor(creditRaw, currency) : null;

    const last4Digits =
      last4Idx >= 0 ? cellToString(row[last4Idx]).replace(/\D/g, '').slice(-4) : '';
    const bankNameRaw = bankIdx >= 0 ? cellToString(row[bankIdx]) : '';

    seenNames.add(normName);
    parsed.push({
      name: name.slice(0, 60),
      normalizedName: normName,
      type: typeIdx >= 0 ? pickAccountType(cellToString(row[typeIdx])) : 'bank',
      currency,
      openingBalanceMinor,
      currentBalanceMinor,
      bankName: bankNameRaw ? bankNameRaw.slice(0, 60) : null,
      last4: last4Digits.length === 4 ? last4Digits : null,
      creditLimitMinor: creditLimitMinor !== null ? Math.abs(creditLimitMinor) : null,
    });
  }

  return parsed;
}

/**
 * Pure reconciliation planner comparing:
 * 1. Google Sheet balance (when present for an account) vs FinFlow account balance & ledger sum
 * 2. FinFlow account `currentBalance` vs ledger sum (`openingBalance + receivedIncome - expenses + transfersIn - transfersOut`)
 *
 * When a mismatch is detected, emits exact integer minor-unit adjustment actions
 * (`add_income` for positive delta, `add_expense` for negative delta) so that after
 * reconciliation: `sheetBalance === currentBalance === ledgerBalance`.
 */
export function computeBalanceReconciliationPlan(params: {
  accounts: readonly LocalAccountSnapshot[];
  /** Net ledger movement per accountId: receivedIncome - expenses + transfersIn - transfersOut - transferFees. */
  ledgerNetByAccountId: ReadonlyMap<string, number>;
  sheetBalances: readonly SheetAccountBalanceRow[];
  /** Explicit actual balances (in integer minor units) entered and confirmed by the user before sync. */
  confirmedBalanceByAccountId?: ReadonlyMap<string, number>;
}): BalanceReconciliationPlan {
  const sheetByName = new Map<string, SheetAccountBalanceRow>();
  for (const row of params.sheetBalances) {
    sheetByName.set(row.normalizedName, row);
  }

  const matchedSheetNames = new Set<string>();
  const items: AccountReconciliationPlanItem[] = [];

  let matchedCount = 0;
  let mismatchCount = 0;
  let adjustmentsPlanned = 0;
  let totalAdjustedIncomeMinor = 0;
  let totalAdjustedExpenseMinor = 0;

  for (const acc of params.accounts) {
    const normName = normalizeLookupKey(acc.name);
    const sheetRow = sheetByName.get(normName);
    if (sheetRow) {
      matchedSheetNames.add(normName);
    }

    const ledgerNet = Math.trunc(params.ledgerNetByAccountId.get(acc.id) ?? 0);
    const ledgerBalanceMinor = Math.trunc(acc.openingBalanceMinor) + ledgerNet;
    const previousBalanceMinor = Math.trunc(acc.currentBalanceMinor);
    const sheetBalanceMinor = sheetRow ? Math.trunc(sheetRow.currentBalanceMinor) : null;
    const rawConfirmed = params.confirmedBalanceByAccountId?.get(acc.id);
    const confirmedBalanceMinor =
      rawConfirmed !== undefined && Number.isFinite(rawConfirmed) ? Math.trunc(rawConfirmed) : null;

    // Priority: explicit user-confirmed balance > existing Google Sheet balance > FinFlow current balance
    const targetBalanceMinor = confirmedBalanceMinor ?? sheetBalanceMinor ?? previousBalanceMinor;
    const transactionDeltaMinor = targetBalanceMinor - ledgerBalanceMinor;
    const accountBalanceDeltaMinor = targetBalanceMinor - previousBalanceMinor;

    const hasUserMismatch =
      confirmedBalanceMinor !== null &&
      (confirmedBalanceMinor !== previousBalanceMinor ||
        confirmedBalanceMinor !== ledgerBalanceMinor);
    const hasSheetMismatch =
      confirmedBalanceMinor === null &&
      sheetBalanceMinor !== null &&
      (sheetBalanceMinor !== previousBalanceMinor || sheetBalanceMinor !== ledgerBalanceMinor);
    const hasLedgerDrift =
      confirmedBalanceMinor === null && sheetBalanceMinor === null && transactionDeltaMinor !== 0;

    let source: BalanceReconciliationSource = 'matched';
    if (hasUserMismatch) source = 'user_confirmed';
    else if (hasSheetMismatch) source = 'sheet_mismatch';
    else if (hasLedgerDrift) source = 'ledger_drift';

    let action: BalanceReconciliationAction = 'none';
    if (transactionDeltaMinor > 0) {
      action = 'add_income';
      adjustmentsPlanned += 1;
      totalAdjustedIncomeMinor += transactionDeltaMinor;
    } else if (transactionDeltaMinor < 0) {
      action = 'add_expense';
      adjustmentsPlanned += 1;
      totalAdjustedExpenseMinor += Math.abs(transactionDeltaMinor);
    }

    if (source === 'matched') {
      matchedCount += 1;
    } else {
      mismatchCount += 1;
    }

    items.push({
      accountId: acc.id,
      accountName: acc.name,
      currency: acc.currency,
      previousBalanceMinor,
      ledgerBalanceMinor,
      sheetBalanceMinor,
      targetBalanceMinor,
      transactionDeltaMinor,
      accountBalanceDeltaMinor,
      source,
      action,
    });
  }

  const newAccountsFromSheet = params.sheetBalances.filter(
    (row) => !matchedSheetNames.has(row.normalizedName),
  );

  return {
    items,
    newAccountsFromSheet,
    matchedCount,
    mismatchCount,
    adjustmentsPlanned,
    totalAdjustedIncomeMinor,
    totalAdjustedExpenseMinor,
  };
}
