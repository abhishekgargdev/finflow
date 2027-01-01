import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICON_KEYS,
  type CategoryIconKey,
  type CategoryTone,
} from '@/constants/categories';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { IMPORT_COLUMN_DEFINITIONS, type ImportEntityType } from '@/constants/import-export';
import { RECURRENCE_FREQUENCIES } from '@/constants/income';
import { COMPOUNDING_FREQUENCIES, SIP_FREQUENCIES } from '@/constants/investments';
import { LOAN_EMI_FREQUENCIES } from '@/constants/loans';
import { toMinor } from '@/lib/money';
import {
  normalizedAccountRowSchema,
  normalizedBudgetRowSchema,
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

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const CURRENCY_ALIAS_MAP: Record<string, CurrencyCode> = {
  '₹': 'INR',
  RS: 'INR',
  'RS.': 'INR',
  RUPEE: 'INR',
  RUPEES: 'INR',
  $: 'USD',
  US$: 'USD',
  DOLLAR: 'USD',
  DOLLARS: 'USD',
  '€': 'EUR',
  EURO: 'EUR',
  '£': 'GBP',
  POUND: 'GBP',
  '¥': 'JPY',
  YEN: 'JPY',
};

const PAYMENT_METHOD_ALIASES: Record<string, string> = {
  upi: 'upi',
  gpay: 'upi',
  'google pay': 'upi',
  googlepay: 'upi',
  phonepe: 'upi',
  'phone pe': 'upi',
  paytm: 'upi',
  bhim: 'upi',
  cred: 'upi',
  card: 'card',
  cc: 'card',
  dc: 'card',
  'credit card': 'card',
  credit_card: 'card',
  creditcard: 'card',
  'debit card': 'card',
  debit_card: 'card',
  debitcard: 'card',
  visa: 'card',
  mastercard: 'card',
  rupay: 'card',
  amex: 'card',
  cash: 'cash',
  cod: 'cash',
  'cash on delivery': 'cash',
  netbanking: 'netbanking',
  'net banking': 'netbanking',
  net_banking: 'netbanking',
  neft: 'netbanking',
  imps: 'netbanking',
  rtgs: 'netbanking',
  'bank transfer': 'netbanking',
  bank_transfer: 'netbanking',
  transfer: 'netbanking',
  wire: 'netbanking',
  online: 'netbanking',
  ecs: 'netbanking',
  nach: 'netbanking',
  autopay: 'netbanking',
  'auto debit': 'netbanking',
  cheque: 'other',
  check: 'other',
  wallet: 'other',
  other: 'other',
};

const ACCOUNT_TYPE_ALIASES: Record<string, string> = {
  bank: 'bank',
  checking: 'bank',
  current: 'bank',
  'current account': 'bank',
  'bank account': 'bank',
  salary: 'bank',
  'salary account': 'bank',
  savings: 'savings',
  saving: 'savings',
  'savings account': 'savings',
  cash: 'cash',
  'petty cash': 'cash',
  wallet: 'wallet',
  'digital wallet': 'wallet',
  paytm: 'wallet',
  credit_card: 'credit_card',
  'credit card': 'credit_card',
  creditcard: 'credit_card',
  cc: 'credit_card',
  card: 'credit_card',
  other: 'other',
  brokerage: 'other',
  demat: 'other',
  investment: 'other',
};

const ASSET_TYPE_ALIASES: Record<string, string> = {
  stock: 'stock',
  stocks: 'stock',
  equity: 'stock',
  equities: 'stock',
  share: 'stock',
  shares: 'stock',
  mutual_fund: 'mutual_fund',
  'mutual fund': 'mutual_fund',
  'mutual funds': 'mutual_fund',
  mf: 'mutual_fund',
  sip: 'mutual_fund',
  etf: 'etf',
  etfs: 'etf',
  index: 'etf',
  crypto: 'crypto',
  cryptocurrency: 'crypto',
  bitcoin: 'crypto',
  gold: 'gold',
  sgb: 'gold',
  silver: 'silver',
  fd: 'fd',
  'fixed deposit': 'fd',
  rd: 'rd',
  'recurring deposit': 'rd',
  ppf: 'ppf',
  'public provident fund': 'ppf',
  epf: 'ppf',
  nps: 'nps',
  bond: 'bond',
  bonds: 'bond',
  debenture: 'bond',
  real_estate: 'real_estate',
  'real estate': 'real_estate',
  property: 'real_estate',
  other: 'other',
};

const LOAN_DIRECTION_ALIASES: Record<string, string> = {
  lent: 'lent',
  given: 'lent',
  give: 'lent',
  lending: 'lent',
  owed_to_me: 'lent',
  'owed to me': 'lent',
  borrowed: 'borrowed',
  taken: 'borrowed',
  received: 'borrowed',
  borrowing: 'borrowed',
  debt: 'borrowed',
  i_owe: 'borrowed',
  'i owe': 'borrowed',
};

const LOAN_STATUS_ALIASES: Record<string, string> = {
  active: 'active',
  pending: 'active',
  open: 'active',
  unpaid: 'active',
  ongoing: 'active',
  partial: 'partial',
  'partially paid': 'partial',
  partially_paid: 'partial',
  closed: 'closed',
  settled: 'closed',
  paid: 'closed',
  repaid: 'closed',
  completed: 'closed',
  overdue: 'overdue',
  late: 'overdue',
  defaulted: 'overdue',
};

const LOAN_INTEREST_TYPE_ALIASES: Record<string, string> = {
  none: 'none',
  zero: 'none',
  '0': 'none',
  'no interest': 'none',
  simple: 'simple',
  si: 'simple',
  compound: 'compound',
  ci: 'compound',
};

const INCOME_STATUS_ALIASES: Record<string, string> = {
  received: 'received',
  completed: 'received',
  paid: 'received',
  credited: 'received',
  settled: 'received',
  scheduled: 'scheduled',
  pending: 'scheduled',
  upcoming: 'scheduled',
  expected: 'scheduled',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  failed: 'cancelled',
  void: 'cancelled',
};

const CATEGORY_TYPE_ALIASES: Record<string, string> = {
  income: 'income',
  inflow: 'income',
  credit: 'income',
  earning: 'income',
  earnings: 'income',
  expense: 'expense',
  expenses: 'expense',
  outflow: 'expense',
  debit: 'expense',
  spending: 'expense',
  spend: 'expense',
};

function normalizeEnumToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, ' ');
}

export function normalizePaymentMethod(raw: string): string {
  const token = normalizeEnumToken(raw);
  if (!token) return 'upi';
  return (
    PAYMENT_METHOD_ALIASES[token] ??
    PAYMENT_METHOD_ALIASES[token.replace(/\s+/g, '_')] ??
    (token.includes('upi') ||
    token.includes('gpay') ||
    token.includes('phonepe') ||
    token.includes('paytm')
      ? 'upi'
      : token.includes('card')
        ? 'card'
        : token.includes('net') ||
            token.includes('neft') ||
            token.includes('imps') ||
            token.includes('transfer')
          ? 'netbanking'
          : token.includes('cash')
            ? 'cash'
            : token)
  );
}

export function normalizeAccountType(raw: string): string {
  const token = normalizeEnumToken(raw);
  if (!token) return 'bank';
  return (
    ACCOUNT_TYPE_ALIASES[token] ??
    ACCOUNT_TYPE_ALIASES[token.replace(/\s+/g, '_')] ??
    (token.includes('credit')
      ? 'credit_card'
      : token.includes('saving')
        ? 'savings'
        : token.includes('wallet')
          ? 'wallet'
          : token.includes('cash')
            ? 'cash'
            : token.includes('bank')
              ? 'bank'
              : token)
  );
}

export function normalizeAssetType(raw: string): string {
  const token = normalizeEnumToken(raw);
  if (!token) return 'stock';
  return (
    ASSET_TYPE_ALIASES[token] ??
    ASSET_TYPE_ALIASES[token.replace(/\s+/g, '_')] ??
    (token.includes('mutual')
      ? 'mutual_fund'
      : token.includes('stock') || token.includes('equity')
        ? 'stock'
        : token.includes('fixed')
          ? 'fd'
          : token.includes('recurring')
            ? 'rd'
            : token.includes('estate')
              ? 'real_estate'
              : token)
  );
}

export function normalizeLoanDirection(raw: string): string {
  const token = normalizeEnumToken(raw);
  return (
    LOAN_DIRECTION_ALIASES[token] ?? LOAN_DIRECTION_ALIASES[token.replace(/\s+/g, '_')] ?? token
  );
}

export function normalizeLoanStatus(raw: string): string {
  const token = normalizeEnumToken(raw);
  if (!token) return 'active';
  return LOAN_STATUS_ALIASES[token] ?? LOAN_STATUS_ALIASES[token.replace(/\s+/g, '_')] ?? token;
}

export function normalizeLoanInterestType(raw: string): string {
  const token = normalizeEnumToken(raw);
  if (!token) return 'none';
  return LOAN_INTEREST_TYPE_ALIASES[token] ?? token;
}

export function normalizeIncomeStatus(raw: string): string {
  const token = normalizeEnumToken(raw);
  if (!token) return 'received';
  return INCOME_STATUS_ALIASES[token] ?? token;
}

export function normalizeCategoryType(raw: string): string {
  const token = normalizeEnumToken(raw);
  if (!token) return 'expense';
  return CATEGORY_TYPE_ALIASES[token] ?? token;
}

const CATEGORY_ICON_ALIASES: Record<string, CategoryIconKey> = {
  sparkles: 'heart',
  users: 'heart',
  family: 'heart',
  'book-open': 'graduation-cap',
  book: 'graduation-cap',
  books: 'graduation-cap',
  education: 'graduation-cap',
  banknote: 'wallet',
  cash: 'wallet',
  money: 'wallet',
  coins: 'wallet',
  rupee: 'wallet',
  phone: 'wifi',
  smartphone: 'wifi',
  mobile: 'wifi',
  internet: 'wifi',
  bolt: 'zap',
  electricity: 'zap',
  food: 'utensils',
  dining: 'utensils',
  restaurant: 'utensils',
  grocery: 'shopping-cart',
  groceries: 'shopping-cart',
  shopping: 'shopping-bag',
  health: 'heart-pulse',
  medical: 'heart-pulse',
  hospital: 'heart-pulse',
  travel: 'plane',
  flight: 'plane',
  movie: 'film',
  movies: 'film',
  entertainment: 'film',
  salary: 'briefcase',
  business: 'building-2',
  freelance: 'laptop',
  investment: 'trending-up',
  investments: 'trending-up',
  loan: 'landmark',
  bank: 'landmark',
  emi: 'landmark',
  insurance: 'shield-check',
  gym: 'dumbbell',
  fitness: 'dumbbell',
  misc: 'folder',
  other: 'folder',
  'help-circle': 'folder',
  'more-horizontal': 'folder',
  'hand-coins': 'wallet',
  'arrow-down-left': 'trending-up',
  'arrow-up-right': 'wallet',
};

const CATEGORY_COLOR_ALIASES: Record<string, CategoryTone> = {
  yellow: 'amber',
  gold: 'amber',
  purple: 'violet',
  lavender: 'violet',
  blue: 'sky',
  azure: 'sky',
  green: 'emerald',
  mint: 'emerald',
  red: 'rose',
  crimson: 'rose',
  gray: 'slate',
  grey: 'slate',
  neutral: 'slate',
  zinc: 'slate',
  stone: 'slate',
  magenta: 'pink',
  fuchsia: 'pink',
  aqua: 'cyan',
  turquoise: 'teal',
};

export function normalizeCategoryIcon(raw: string): {
  icon: CategoryIconKey;
  usedFallback: boolean;
} {
  const token = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
  if (!token) return { icon: 'folder', usedFallback: false };
  if ((CATEGORY_ICON_KEYS as readonly string[]).includes(token)) {
    return { icon: token as CategoryIconKey, usedFallback: false };
  }
  const mapped = CATEGORY_ICON_ALIASES[token];
  if (mapped) return { icon: mapped, usedFallback: false };
  return { icon: 'folder', usedFallback: true };
}

export function normalizeCategoryColor(raw: string): {
  color: CategoryTone;
  usedFallback: boolean;
} {
  const token = raw
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  if (!token) return { color: 'sky', usedFallback: false };
  if ((CATEGORY_COLOR_KEYS as readonly string[]).includes(token)) {
    return { color: token as CategoryTone, usedFallback: false };
  }
  const mapped = CATEGORY_COLOR_ALIASES[token];
  if (mapped) return { color: mapped, usedFallback: false };
  return { color: 'sky', usedFallback: true };
}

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

  // DD MMM YYYY or DD-MMM-YYYY (e.g. "15 Apr 2026" or "15-April-2026")
  const dMonYMatch = /^(\d{1,2})[\s\-/]+([a-zA-Z]{3,9})[\s\-/,]+(\d{4})$/.exec(value);
  if (dMonYMatch) {
    const day = Number(dMonYMatch[1]);
    const month = MONTH_NAME_MAP[dMonYMatch[2].toLowerCase()];
    const year = Number(dMonYMatch[3]);
    if (month) return formatValidDateParts(year, month, day);
  }

  // MMM DD, YYYY (e.g. "Apr 15, 2026")
  const monDYMatch = /^([a-zA-Z]{3,9})[\s\-/]+(\d{1,2}),?[\s\-/]+(\d{4})$/.exec(value);
  if (monDYMatch) {
    const month = MONTH_NAME_MAP[monDYMatch[1].toLowerCase()];
    const day = Number(monDYMatch[2]);
    const year = Number(monDYMatch[3]);
    if (month) return formatValidDateParts(year, month, day);
  }

  // Unix timestamp in seconds (10 digits) or milliseconds (13 digits)
  if (/^\d{10}$/.test(value)) {
    const d = new Date(Number(value) * 1000);
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 1970 && d.getUTCFullYear() <= 2100) {
      return d.toISOString().slice(0, 10);
    }
  }
  if (/^\d{13}$/.test(value)) {
    const d = new Date(Number(value));
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 1970 && d.getUTCFullYear() <= 2100) {
      return d.toISOString().slice(0, 10);
    }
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
  if (
    !Number.isNaN(parsed.getTime()) &&
    parsed.getUTCFullYear() >= 1970 &&
    parsed.getUTCFullYear() <= 2100
  ) {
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
  const trimmed = raw
    .trim()
    .replace(/\u00A0/g, ' ')
    .replace(/−/g, '-');
  if (!trimmed) return null;

  const isAccountingNegative = trimmed.startsWith('(') && trimmed.endsWith(')');
  let unwrapped = isAccountingNegative ? `-${trimmed.slice(1, -1).trim()}` : trimmed;

  // Handle bank statement DR / CR suffixes
  if (/\b(?:DR|DEBIT)\b\.?$/i.test(unwrapped)) {
    unwrapped = unwrapped.replace(/\s*\b(?:DR|DEBIT)\b\.?$/i, '').trim();
    if (!unwrapped.startsWith('-')) unwrapped = `-${unwrapped}`;
  } else if (/\b(?:CR|CREDIT)\b\.?$/i.test(unwrapped)) {
    unwrapped = unwrapped.replace(/\s*\b(?:CR|CREDIT)\b\.?$/i, '').trim();
  }

  let cleaned = unwrapped
    .replace(/[₹$€£¥\s]/g, '')
    .replace(/^(?:INR|USD|EUR|GBP|JPY|AUD|CAD|SGD|AED|RS\.?)/i, '')
    .replace(/(?:INR|USD|EUR|GBP|JPY|AUD|CAD|SGD|AED)$/i, '');

  // Convert European decimal style "1.250,50" -> "1250.50" or "45,50" -> "45.50"
  if (/^-?\d{1,3}(?:\.\d{3})+,\d{1,4}$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d+,\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }

  // Handle scientific notation (e.g. 1.5e3)
  if (/^-?\d+(?:\.\d+)?[eE][+-]?\d+$/.test(cleaned)) {
    const num = Number(cleaned);
    if (!Number.isFinite(num)) return null;
    cleaned = num.toFixed(4).replace(/\.?0+$/, '');
  }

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
  const aliased = CURRENCY_ALIAS_MAP[trimmed];
  if (aliased) {
    return { currency: aliased, valid: true };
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

function safeKeyPart(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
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
      const date = safeKeyPart(normalized.date);
      const amountMinor = safeKeyPart(normalized.amountMinor);
      const merchant = normalizeLookupKey(safeKeyPart(normalized.merchant));
      const account = normalizeLookupKey(safeKeyPart(normalized.accountName));
      return date && amountMinor && merchant && account
        ? `exp:${date}|${amountMinor}|${merchant}|${account}`
        : null;
    }
    case 'income': {
      const date = safeKeyPart(normalized.date);
      const amountMinor = safeKeyPart(normalized.amountMinor);
      const title = normalizeLookupKey(safeKeyPart(normalized.title));
      const account = normalizeLookupKey(safeKeyPart(normalized.accountName));
      return date && amountMinor && title && account
        ? `inc:${date}|${amountMinor}|${title}|${account}`
        : null;
    }
    case 'accounts': {
      const name = normalizeLookupKey(safeKeyPart(normalized.name));
      const type = safeKeyPart(normalized.type).toLowerCase();
      return name && type ? `acc:${name}|${type}` : null;
    }
    case 'categories': {
      const name = normalizeLookupKey(safeKeyPart(normalized.name));
      const type = safeKeyPart(normalized.type).toLowerCase();
      return name && type ? `cat:${name}|${type}` : null;
    }
    case 'budgets': {
      const cat = normalized.categoryName
        ? normalizeLookupKey(safeKeyPart(normalized.categoryName))
        : '__overall__';
      const period = safeKeyPart(normalized.period || 'monthly').toLowerCase();
      return `bud:${cat}|${period}`;
    }
    case 'loans': {
      const direction = safeKeyPart(normalized.direction).toLowerCase();
      const counterparty = normalizeLookupKey(safeKeyPart(normalized.counterpartyName));
      const principal = safeKeyPart(normalized.principalMinor);
      const startDate = safeKeyPart(normalized.startDate);
      return direction && counterparty && principal && startDate
        ? `loan:${direction}|${counterparty}|${principal}|${startDate}`
        : null;
    }
    case 'investments': {
      const assetType = safeKeyPart(normalized.assetType).toLowerCase();
      const symbol = safeKeyPart(normalized.symbol).trim().toUpperCase();
      const exchange = safeKeyPart(normalized.exchange).trim().toUpperCase();
      const name = normalizeLookupKey(safeKeyPart(normalized.name));
      return assetType && symbol ? `inv:${assetType}|${symbol}|${exchange}|${name}` : null;
    }
    default:
      return null;
  }
}

export interface ValidationContext {
  defaultCurrency: CurrencyCode;
  knownAccountsByKey: ReadonlyMap<
    string,
    { id: string; name: string; type: string; currency: string }
  >;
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

function readMappedValue(
  cells: Record<string, string>,
  mapping: ColumnMapping,
  fieldKey: string,
): string {
  const header = mapping[fieldKey];
  if (!header) return '';
  return (cells[header] ?? '').trim();
}

function getColumnLabel(
  targetType: ImportEntityType,
  mapping: ColumnMapping,
  fieldKey: string,
): string {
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
    } else if (targetType === 'budgets') {
      const categoryName = (mappedValues.category ?? '').trim();
      if (categoryName && normalizeLookupKey(categoryName) !== 'overall') {
        const key = `expense:${normalizeLookupKey(categoryName)}`;
        if (!ctx.knownCategoriesByKey.has(key)) {
          addIssue(
            'category',
            `Category "${categoryName}" does not exist yet — resolve in Step 5`,
            'warning',
          );
          const entry = unknownCategoryTracker.get(normalizeLookupKey(categoryName)) ?? {
            name: categoryName,
            rows: [],
          };
          entry.rows.push(rawRow.rowNumber);
          unknownCategoryTracker.set(normalizeLookupKey(categoryName), entry);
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
      normalizedName: compositeKey.includes(':')
        ? compositeKey.slice(compositeKey.indexOf(':') + 1)
        : compositeKey,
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

function parseBooleanCell(raw: string | undefined): boolean {
  const cleaned = (raw ?? '').trim().toLowerCase();
  return cleaned === 'true' || cleaned === 'yes' || cleaned === '1' || cleaned === 'y';
}

function parseOptionalInt(raw: string | undefined, min: number, max: number): number | null {
  const cleaned = (raw ?? '').replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Math.min(max, Math.max(min, Math.trunc(num)));
}

function parseOptionalEnum<T extends string>(
  raw: string | undefined,
  allowed: readonly T[],
): T | null {
  const cleaned = (raw ?? '').trim().toLowerCase();
  if (!cleaned) return null;
  return (allowed as readonly string[]).includes(cleaned) ? (cleaned as T) : null;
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
      const rawAmountMinor = parseMoneyToMinor(values.amount ?? '', currencyRes.currency);
      let amountMinor = rawAmountMinor;
      if (rawAmountMinor !== null && rawAmountMinor < 0) {
        amountMinor = Math.abs(rawAmountMinor);
        addIssue('amount', 'Negative amount converted to positive value', 'warning');
      } else if (rawAmountMinor === null || rawAmountMinor === 0) {
        addIssue('amount', 'Amount must be a positive number');
      }

      const recurrenceFrequency = parseOptionalEnum(
        values.recurrenceFrequency,
        RECURRENCE_FREQUENCIES,
      );
      const isRecurring = parseBooleanCell(values.isRecurring) || Boolean(recurrenceFrequency);

      const candidate = {
        date: dateIso ?? '',
        title: values.title ?? '',
        amountMinor: amountMinor ?? 0,
        currency: currencyRes.currency,
        accountName: values.account ?? '',
        categoryName: values.category ?? '',
        status: normalizeIncomeStatus(values.status ?? ''),
        tags: parseTagsCell(values.tags ?? ''),
        notes: values.notes ?? '',
        isRecurring,
        recurrenceFrequency: isRecurring ? (recurrenceFrequency ?? 'monthly') : null,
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
      return parsed.data;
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
      const rawAmountMinor = parseMoneyToMinor(values.amount ?? '', currencyRes.currency);
      let amountMinor = rawAmountMinor;
      if (rawAmountMinor !== null && rawAmountMinor < 0) {
        amountMinor = Math.abs(rawAmountMinor);
        addIssue('amount', 'Negative debit amount converted to positive value', 'warning');
      } else if (rawAmountMinor === null || rawAmountMinor === 0) {
        addIssue('amount', 'Amount must be a positive number');
      }

      const recurrenceFrequency = parseOptionalEnum(
        values.recurrenceFrequency,
        RECURRENCE_FREQUENCIES,
      );
      const isRecurring = parseBooleanCell(values.isRecurring) || Boolean(recurrenceFrequency);

      const candidate = {
        date: dateIso ?? '',
        merchant: values.merchant ?? '',
        amountMinor: amountMinor ?? 0,
        currency: currencyRes.currency,
        accountName: values.account ?? '',
        categoryName: values.category ?? '',
        subCategoryName: values.subCategory?.trim() ? values.subCategory.trim() : null,
        paymentMethod: normalizePaymentMethod(values.paymentMethod ?? ''),
        tags: parseTagsCell(values.tags ?? ''),
        notes: values.notes ?? '',
        isRecurring,
        recurrenceFrequency: isRecurring ? (recurrenceFrequency ?? 'monthly') : null,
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
      return parsed.data;
    }

    case 'accounts': {
      const currencyRes = parseCurrencyOrDefault(values.currency ?? '', defaultCurrency);
      if (!currencyRes.valid) {
        addIssue('currency', `Unsupported currency "${values.currency}"`);
      }
      const balanceMinor = parseMoneyToMinor(values.openingBalance || '0', currencyRes.currency);
      if (balanceMinor === null) {
        addIssue('openingBalance', 'Opening balance must be a valid number');
      }
      const creditLimitMinor = values.creditLimit
        ? parseMoneyToMinor(values.creditLimit, currencyRes.currency)
        : null;
      if (values.creditLimit && creditLimitMinor === null) {
        addIssue('creditLimit', 'Credit limit must be a valid non-negative number');
      }
      const minimumBalanceMinor = values.minimumBalance
        ? parseMoneyToMinor(values.minimumBalance, currencyRes.currency)
        : null;
      if (values.minimumBalance && minimumBalanceMinor === null) {
        addIssue('minimumBalance', 'Minimum balance must be a valid non-negative number');
      }
      const last4Digits = values.last4 ? values.last4.replace(/\D/g, '').slice(-4) : null;

      const candidate = {
        name: values.name ?? '',
        type: normalizeAccountType(values.type ?? ''),
        currency: currencyRes.currency,
        openingBalanceMinor: balanceMinor ?? 0,
        bankName: values.bankName ? values.bankName : null,
        last4: last4Digits && last4Digits.length === 4 ? last4Digits : null,
        creditLimitMinor: creditLimitMinor !== null ? Math.abs(creditLimitMinor) : null,
        minimumBalanceMinor: minimumBalanceMinor !== null ? Math.abs(minimumBalanceMinor) : null,
        billingDay: parseOptionalInt(values.billingDay, 1, 31),
        dueDay: parseOptionalInt(values.dueDay, 1, 31),
        isArchived: parseBooleanCell(values.isArchived),
      };

      const parsed = normalizedAccountRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          addIssue(mapZodPathToField(err.path[0]), err.message);
        }
        return null;
      }
      return parsed.data;
    }

    case 'categories': {
      const budgetMinor = values.budget ? parseMoneyToMinor(values.budget, defaultCurrency) : null;
      if (values.budget && budgetMinor === null) {
        addIssue('budget', 'Monthly budget must be a valid non-negative number');
      }

      const iconRes = normalizeCategoryIcon(values.icon ?? '');
      if (iconRes.usedFallback && values.icon?.trim()) {
        addIssue('icon', `Unknown icon "${values.icon.trim()}" mapped to "folder"`, 'warning');
      }
      const colorRes = normalizeCategoryColor(values.color ?? '');
      if (colorRes.usedFallback && values.color?.trim()) {
        addIssue('color', `Unknown color "${values.color.trim()}" mapped to "sky"`, 'warning');
      }

      const candidate = {
        name: values.name ?? '',
        type: normalizeCategoryType(values.type ?? ''),
        budgetMinor: budgetMinor !== null ? Math.abs(budgetMinor) : null,
        icon: iconRes.icon,
        color: colorRes.color,
        parentCategoryName: values.parentCategory?.trim() ? values.parentCategory.trim() : null,
        isArchived: parseBooleanCell(values.isArchived),
      };

      const parsed = normalizedCategoryRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          addIssue(mapZodPathToField(err.path[0]), err.message);
        }
        return null;
      }
      return parsed.data;
    }

    case 'budgets': {
      const rawCat = (values.category ?? '').trim();
      const categoryName =
        !rawCat || normalizeLookupKey(rawCat) === 'overall' ? null : rawCat.slice(0, 48);
      const rawAmountMinor = parseMoneyToMinor(values.amount ?? '', defaultCurrency);
      const amountMinor = rawAmountMinor !== null ? Math.abs(rawAmountMinor) : null;
      if (amountMinor === null || amountMinor <= 0) {
        addIssue('amount', 'Monthly limit must be a positive number');
      }
      const rawThreshold = values.alertThreshold
        ? Math.trunc(Number(values.alertThreshold.replace(/%/g, '').trim()))
        : 80;
      const clampedThreshold = Number.isFinite(rawThreshold)
        ? Math.min(99, Math.max(50, rawThreshold))
        : 80;

      const candidate = {
        categoryName,
        period: 'monthly' as const,
        amountMinor: amountMinor ?? 0,
        alertThreshold: clampedThreshold,
      };

      const parsed = normalizedBudgetRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          const field = mapZodPathToField(err.path[0]);
          if (field === 'amount' && (amountMinor === null || amountMinor <= 0)) continue;
          addIssue(field, err.message);
        }
        return null;
      }
      return parsed.data;
    }

    case 'loans': {
      const currencyRes = parseCurrencyOrDefault(values.currency ?? '', defaultCurrency);
      if (!currencyRes.valid) {
        addIssue('currency', `Unsupported currency "${values.currency}"`);
      }
      const rawPrincipalMinor = parseMoneyToMinor(values.principal ?? '', currencyRes.currency);
      const principalMinor = rawPrincipalMinor !== null ? Math.abs(rawPrincipalMinor) : null;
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
      const parsedRate = values.interestRate
        ? Number(values.interestRate.replace(/%/g, '').trim())
        : 0;
      if (Number.isNaN(parsedRate)) {
        addIssue('interestRate', 'Interest rate must be numeric');
      }

      const emiAmountRaw = values.emiAmount
        ? parseMoneyToMinor(values.emiAmount, currencyRes.currency)
        : null;
      const emiAmountMinor = emiAmountRaw !== null ? Math.abs(emiAmountRaw) : null;

      const candidate = {
        direction: normalizeLoanDirection(values.direction ?? ''),
        counterpartyName: values.counterpartyName ?? '',
        principalMinor: principalMinor ?? 0,
        currency: currencyRes.currency,
        interestType: normalizeLoanInterestType(values.interestType ?? ''),
        interestRate: Number.isNaN(parsedRate) ? 0 : Math.min(200, Math.max(0, parsedRate)),
        startDate: startDateIso ?? '',
        dueDate: dueDateIso,
        status: normalizeLoanStatus(values.status ?? ''),
        counterpartyEmail: values.counterpartyEmail ? values.counterpartyEmail : null,
        counterpartyPhone: values.counterpartyPhone ? values.counterpartyPhone : null,
        notes: values.notes ?? '',
        emiAmountMinor,
        emiFrequency: parseOptionalEnum(values.emiFrequency, LOAN_EMI_FREQUENCIES),
        totalInstallments: parseOptionalInt(values.totalInstallments, 1, 600),
        notifyCounterpartyOnOverdue: parseBooleanCell(values.notifyCounterpartyOnOverdue),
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
      return parsed.data;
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
      const rawPriceMinor = parseMoneyToMinor(values.avgBuyPrice ?? '', currencyRes.currency);
      const avgBuyPriceMinor = rawPriceMinor !== null ? Math.abs(rawPriceMinor) : null;
      if (avgBuyPriceMinor === null || avgBuyPriceMinor <= 0) {
        addIssue('avgBuyPrice', 'Average buy price must be a positive number');
      }

      const annualRateRaw = values.annualRatePercent
        ? Number(values.annualRatePercent.replace(/%/g, '').trim())
        : null;
      const annualRatePercent =
        annualRateRaw !== null && Number.isFinite(annualRateRaw)
          ? Math.min(50, Math.max(0, annualRateRaw))
          : null;
      const monthlyInstRaw = values.monthlyInstallment
        ? parseMoneyToMinor(values.monthlyInstallment, currencyRes.currency)
        : null;
      const sipAmountRaw = values.sipAmount
        ? parseMoneyToMinor(values.sipAmount, currencyRes.currency)
        : null;
      const sipAmountMinor =
        sipAmountRaw !== null && Math.abs(sipAmountRaw) > 0 ? Math.abs(sipAmountRaw) : null;
      const lossAlertRaw = values.lossAlertThresholdPercent
        ? Number(values.lossAlertThresholdPercent.replace(/%/g, '').trim())
        : null;
      const lossAlertThresholdPercent =
        lossAlertRaw !== null && Number.isFinite(lossAlertRaw)
          ? Math.min(100, Math.max(0, lossAlertRaw))
          : null;

      const candidate = {
        assetType: normalizeAssetType(values.assetType ?? ''),
        symbol: values.symbol ?? '',
        name: values.name ?? '',
        exchange: values.exchange ?? '',
        quantity: Number.isFinite(qty) ? qty : 0,
        avgBuyPriceMinor: avgBuyPriceMinor ?? 0,
        currency: currencyRes.currency,
        accountName: values.account ? values.account : null,
        notes: values.notes ?? '',
        annualRatePercent,
        startDate: values.startDate ? parseFlexibleDate(values.startDate) : null,
        maturityDate: values.maturityDate ? parseFlexibleDate(values.maturityDate) : null,
        compoundingFrequency: parseOptionalEnum(
          values.compoundingFrequency,
          COMPOUNDING_FREQUENCIES,
        ),
        monthlyInstallmentMinor: monthlyInstRaw !== null ? Math.abs(monthlyInstRaw) : null,
        sipAmountMinor,
        sipFrequency: parseOptionalEnum(values.sipFrequency, SIP_FREQUENCIES),
        sipDayOfMonth: parseOptionalInt(values.sipDayOfMonth, 1, 28),
        sipActive: values.sipActive ? parseBooleanCell(values.sipActive) : Boolean(sipAmountMinor),
        lossAlertThresholdPercent,
        autoPostIncome: parseBooleanCell(values.autoPostIncome),
      };

      const parsed = normalizedInvestmentRowSchema.safeParse(candidate);
      if (!parsed.success) {
        for (const err of parsed.error.issues) {
          const field = mapZodPathToField(err.path[0]);
          if (field === 'quantity' && (!Number.isFinite(qty) || qty <= 0)) continue;
          if (field === 'avgBuyPrice' && (avgBuyPriceMinor === null || avgBuyPriceMinor <= 0))
            continue;
          addIssue(field, err.message);
        }
        return null;
      }
      return parsed.data;
    }
  }
}

function mapZodPathToField(segment: string | number | symbol | undefined): string {
  const key = String(segment ?? '');
  const map: Record<string, string> = {
    amountMinor: 'amount',
    accountName: 'account',
    categoryName: 'category',
    subCategoryName: 'subCategory',
    parentCategoryName: 'parentCategory',
    openingBalanceMinor: 'openingBalance',
    creditLimitMinor: 'creditLimit',
    minimumBalanceMinor: 'minimumBalance',
    budgetMinor: 'budget',
    principalMinor: 'principal',
    emiAmountMinor: 'emiAmount',
    avgBuyPriceMinor: 'avgBuyPrice',
    monthlyInstallmentMinor: 'monthlyInstallment',
    sipAmountMinor: 'sipAmount',
  };
  return map[key] ?? key;
}
