import { z } from 'zod';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import type { ImportEntityType } from '@/constants/import-export';
import { aiService } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { fromMinor } from '@/lib/money';
import {
  normalizeAccountType,
  normalizeAssetType,
  normalizeCategoryType,
  normalizeIncomeStatus,
  normalizeLoanDirection,
  normalizeLoanInterestType,
  normalizeLoanStatus,
  normalizeLookupKey,
  normalizePaymentMethod,
  parseCurrencyOrDefault,
  parseFlexibleDate,
  parseMoneyToMinor,
} from './mapper';
import type {
  AiReviewResponseDTO,
  AiReviewSuggestion,
  ColumnMapping,
  RawImportRow,
} from './schema';

export interface WorkspaceCategoryRef {
  name: string;
  type: 'income' | 'expense';
}

const GENERIC_CATEGORY_NAMES = new Set([
  '',
  'other',
  'others',
  'misc',
  'miscellaneous',
  'general',
  'uncategorized',
  'unknown',
  'none',
  'na',
  'n/a',
]);

const MERCHANT_CATEGORY_RULES: ReadonlyArray<{
  patterns: readonly RegExp[];
  expenseCategory: string;
  incomeCategory?: string;
}> = [
  {
    patterns: [
      /\b(swiggy|zomato|ubereats|uber eats|dominos|pizza|mcdonald|kfc|starbucks|cafe|coffee|restaurant|dining|biryani|burger|subway|haldiram|barbeque)\b/i,
    ],
    expenseCategory: 'Food & Dining',
  },
  {
    patterns: [
      /\b(blinkit|zepto|instamart|bigbasket|dmart|grocery|groceries|supermarket|reliance fresh|more megastore|nature.?s basket|milk|vegetables)\b/i,
    ],
    expenseCategory: 'Groceries',
  },
  {
    patterns: [
      /\b(uber|ola|rapido|namma yatri|metro|irctc|makemytrip|goibibo|indigo|air india|vistara|petrol|diesel|fuel|hpcl|bpcl|iocl|shell|fastag|parking|toll|auto|cab|flight|train)\b/i,
    ],
    expenseCategory: 'Transport',
  },
  {
    patterns: [
      /\b(rent|landlord|brokerage|nobroker|maintenance|society|housing|pg rent|hostel)\b/i,
    ],
    expenseCategory: 'Rent & Housing',
  },
  {
    patterns: [
      /\b(airtel|jio|vodafone|vi prepaid|bsnl|act fibernet|broadband|wifi|internet|electricity|bescom|tata power|adani electricity|mseb|water bill|gas bill|indane|bharatgas|hp gas|lpg|recharge|mobile bill|utility|utilities)\b/i,
    ],
    expenseCategory: 'Bills & Utilities',
  },
  {
    patterns: [
      /\b(netflix|spotify|amazon prime|prime video|hotstar|disney|youtube premium|apple one|icloud|sony liv|zee5|bookmyshow|pvr|inox|cinema|movie|game|steam|playstation|ott|subscription)\b/i,
    ],
    expenseCategory: 'Entertainment',
  },
  {
    patterns: [
      /\b(amazon|flipkart|myntra|ajio|nykaa|meesho|croma|reliance digital|decathlon|ikea|zara|h&m|uniqlo|apple store|shopping)\b/i,
    ],
    expenseCategory: 'Shopping',
  },
  {
    patterns: [
      /\b(apollo|pharmeasy|1mg|netmeds|medplus|hospital|clinic|doctor|pharmacy|medical|health|lab|thyrocare|dentist|gym|cult\.?fit)\b/i,
    ],
    expenseCategory: 'Healthcare',
  },
  {
    patterns: [
      /\b(lic|insurance|policybazaar|star health|hdfc ergo|icici lombard|acko|digit|premium)\b/i,
    ],
    expenseCategory: 'Insurance',
  },
  {
    patterns: [
      /\b(udemy|coursera|edx|tuition|school|college|fees|books|education|course|coaching)\b/i,
    ],
    expenseCategory: 'Education',
  },
  {
    patterns: [
      /\b(zerodha|groww|upstox|kuvera|coin|sip|mutual fund|ppf|nps|smallcase|etf|indmoney)\b/i,
    ],
    expenseCategory: 'Investment',
  },
  {
    patterns: [/\b(salary|payroll|stipend|wages|bonus)\b/i],
    expenseCategory: 'Other',
    incomeCategory: 'Salary',
  },
  {
    patterns: [/\b(freelance|consulting|retainer|invoice|client|upwork|fiverr|advisory)\b/i],
    expenseCategory: 'Other',
    incomeCategory: 'Freelance',
  },
  {
    patterns: [/\b(dividend|interest|fd interest|cashback|refund|reward)\b/i],
    expenseCategory: 'Other',
    incomeCategory: 'Interest',
  },
];

const CATEGORY_TYPO_SYNONYMS: Record<string, string> = {
  food: 'Food & Dining',
  foods: 'Food & Dining',
  dining: 'Food & Dining',
  'food and dining': 'Food & Dining',
  'food & dinning': 'Food & Dining',
  'food dinning': 'Food & Dining',
  restaurant: 'Food & Dining',
  restaurants: 'Food & Dining',
  'eat out': 'Food & Dining',
  grocry: 'Groceries',
  grocery: 'Groceries',
  grocerys: 'Groceries',
  grocceries: 'Groceries',
  travel: 'Transport',
  commute: 'Transport',
  cab: 'Transport',
  fuel: 'Transport',
  transportaion: 'Transport',
  trasport: 'Transport',
  rent: 'Rent & Housing',
  housing: 'Rent & Housing',
  'house rent': 'Rent & Housing',
  bills: 'Bills & Utilities',
  utility: 'Bills & Utilities',
  utilites: 'Bills & Utilities',
  electricity: 'Bills & Utilities',
  entertaiment: 'Entertainment',
  'entertainment & ott': 'Entertainment',
  ott: 'Entertainment',
  subscription: 'Subscriptions',
  subcriptions: 'Subscriptions',
  subs: 'Subscriptions',
  health: 'Healthcare',
  medical: 'Healthcare',
  medicine: 'Healthcare',
  medicines: 'Healthcare',
  shoping: 'Shopping',
  cloths: 'Shopping',
  clothes: 'Shopping',
  salry: 'Salary',
  payroll: 'Salary',
  wages: 'Salary',
  freelnace: 'Freelance',
  consultancy: 'Freelance',
  investments: 'Investment',
  invest: 'Investment',
  misc: 'Other',
  miscellaneous: 'Other',
};

const llmSuggestionsSchema = z.object({
  categoryFixes: z
    .array(
      z.object({
        from: z.string().min(1),
        to: z.string().min(1).max(48),
        reason: z.string().min(1).max(160),
      }),
    )
    .max(60)
    .default([]),
  merchantCleanups: z
    .array(
      z.object({
        from: z.string().min(1),
        to: z.string().min(1).max(100),
        reason: z.string().min(1).max(160),
      }),
    )
    .max(60)
    .default([]),
  summary: z.string().max(240).optional(),
});

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function findBestWorkspaceCategory(
  candidate: string,
  expectedType: 'income' | 'expense',
  existingCategories: readonly WorkspaceCategoryRef[],
): string | null {
  const normCandidate = normalizeLookupKey(candidate);
  if (!normCandidate) return null;

  const typed = existingCategories.filter((c) => c.type === expectedType);
  if (typed.length === 0) return null;

  // 1. Exact case-insensitive match
  const exact = typed.find((c) => normalizeLookupKey(c.name) === normCandidate);
  if (exact) return exact.name;

  // 2. Substring match (e.g. "Food" matches "Food & Dining")
  const contains = typed.find((c) => {
    const norm = normalizeLookupKey(c.name);
    return norm.includes(normCandidate) || normCandidate.includes(norm);
  });
  if (contains) return contains.name;

  // 3. Close edit distance match (typos)
  let best: { name: string; dist: number } | null = null;
  for (const cat of typed) {
    const norm = normalizeLookupKey(cat.name);
    const dist = levenshtein(normCandidate, norm);
    const threshold = Math.max(1, Math.floor(Math.min(normCandidate.length, norm.length) * 0.34));
    if (dist <= threshold && (!best || dist < best.dist)) {
      best = { name: cat.name, dist };
    }
  }
  return best?.name ?? null;
}

function cleanMerchantOrTitle(raw: string): string {
  let cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  // Remove noisy UPI / IMPS / POS bank narration prefixes & trailing handles
  const withoutPrefix = cleaned
    .replace(/^(?:UPI|POS|IMPS|NEFT|RTGS|ACH|ECS|MMT|BIL|VPS|IPS)[/\-\s:]+/i, '')
    .replace(/[@][a-z0-9._-]+$/i, '')
    .replace(/[/\-]\d{6,}.*$/, '')
    .replace(/\s+\d{8,}$/, '')
    .trim();

  if (withoutPrefix.length >= 2) {
    cleaned = withoutPrefix;
  }

  // Convert ALL-CAPS merchant strings into readable Title Case
  if (cleaned.length >= 4 && cleaned === cleaned.toUpperCase() && /[A-Z]/.test(cleaned)) {
    cleaned = cleaned.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  return cleaned;
}

function resolveCategorySuggestion(
  rawCategory: string,
  merchantOrTitle: string,
  expectedType: 'income' | 'expense',
  existingCategories: readonly WorkspaceCategoryRef[],
): { suggested: string; reason: string; confidence: 'high' | 'medium' } | null {
  const trimmed = rawCategory.trim();
  const norm = normalizeLookupKey(trimmed);

  // Exact match to an existing workspace category already? No change needed.
  const exactExisting = existingCategories.find(
    (c) => c.type === expectedType && normalizeLookupKey(c.name) === norm,
  );
  if (exactExisting) {
    if (exactExisting.name !== trimmed) {
      return {
        suggested: exactExisting.name,
        reason: `Standardizes casing to match existing category "${exactExisting.name}"`,
        confidence: 'high',
      };
    }
    return null;
  }

  // 1. If category is missing or generic ("Misc", "Other", "General"), try inferring from merchant/title first
  if (GENERIC_CATEGORY_NAMES.has(norm) && merchantOrTitle.trim()) {
    for (const rule of MERCHANT_CATEGORY_RULES) {
      if (rule.patterns.some((re) => re.test(merchantOrTitle))) {
        const baseName =
          expectedType === 'income'
            ? (rule.incomeCategory ?? 'Other Income')
            : rule.expenseCategory;
        const matched =
          findBestWorkspaceCategory(baseName, expectedType, existingCategories) ?? baseName;
        if (matched !== trimmed) {
          return {
            suggested: matched,
            reason: `Inferred category "${matched}" from "${merchantOrTitle.trim().slice(0, 40)}"`,
            confidence: 'medium',
          };
        }
      }
    }
  }

  // 2. Typo / synonym dictionary -> prefer user's existing workspace category if present
  const synonymTarget = CATEGORY_TYPO_SYNONYMS[norm];
  if (synonymTarget) {
    const matched =
      findBestWorkspaceCategory(synonymTarget, expectedType, existingCategories) ?? synonymTarget;
    if (matched !== trimmed) {
      return {
        suggested: matched,
        reason: `Normalized "${trimmed}" to standard category "${matched}"`,
        confidence: 'high',
      };
    }
  }

  // 3. Fuzzy match directly against user's existing workspace categories
  const fuzzy = findBestWorkspaceCategory(trimmed, expectedType, existingCategories);
  if (fuzzy && fuzzy !== trimmed) {
    return {
      suggested: fuzzy,
      reason: `Matched existing workspace category "${fuzzy}"`,
      confidence: 'medium',
    };
  }

  return null;
}

/**
 * Pure deterministic import data reviewer. Detects messy categories, payment modes,
 * enums, currency aliases, noisy merchant narrations, non-ISO dates, and negative/formatted amounts.
 */
export function analyzeImportRowsDeterministic(
  targetType: ImportEntityType,
  rows: readonly RawImportRow[],
  mapping: ColumnMapping,
  existingCategories: readonly WorkspaceCategoryRef[],
  defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
): AiReviewSuggestion[] {
  const suggestions: AiReviewSuggestion[] = [];
  const seenKey = new Set<string>();
  const MAX_SUGGESTIONS = 250;

  const push = (
    rowNumber: number,
    field: string,
    currentValue: string,
    suggestedValue: string,
    reason: string,
    confidence: 'high' | 'medium' | 'low',
    source: 'ai' | 'deterministic' = 'deterministic',
  ) => {
    if (suggestions.length >= MAX_SUGGESTIONS) return;
    const header = mapping[field];
    if (!header) return;
    if (suggestedValue === currentValue) return;
    const key = `${rowNumber}:${field}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    suggestions.push({
      id: `${rowNumber}-${field}`,
      rowNumber,
      field,
      header,
      currentValue,
      suggestedValue,
      reason,
      confidence,
      source,
    });
  };

  for (const row of rows) {
    if (suggestions.length >= MAX_SUGGESTIONS) break;
    const read = (field: string): string => {
      const h = mapping[field];
      return h ? (row.cells[h] ?? '').trim() : '';
    };

    // Date standardization
    for (const dateField of ['date', 'startDate', 'dueDate'] as const) {
      const raw = read(dateField);
      if (!raw) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        const parsed = parseFlexibleDate(raw);
        if (parsed && parsed !== raw) {
          push(row.rowNumber, dateField, raw, parsed, 'Standardized date to YYYY-MM-DD', 'high');
        }
      }
    }

    // Currency alias standardization
    const rawCurrency = read('currency');
    if (rawCurrency) {
      const ccy = parseCurrencyOrDefault(rawCurrency, defaultCurrency);
      if (ccy.valid && ccy.currency !== rawCurrency) {
        push(
          row.rowNumber,
          'currency',
          rawCurrency,
          ccy.currency,
          `Normalized currency symbol/code to ${ccy.currency}`,
          'high',
        );
      }
    }

    // Money cleanup (DR/CR, currency symbols, negative debits, European commas)
    const moneyFields =
      targetType === 'accounts'
        ? ['creditLimit']
        : targetType === 'categories'
          ? ['budget']
          : targetType === 'loans'
            ? ['principal']
            : targetType === 'investments'
              ? ['avgBuyPrice']
              : ['amount'];

    for (const field of moneyFields) {
      const raw = read(field);
      if (!raw) continue;
      const ccy = parseCurrencyOrDefault(rawCurrency, defaultCurrency).currency;
      const minor = parseMoneyToMinor(raw, ccy);
      if (minor !== null) {
        const absMinor = Math.abs(minor);
        const majorStr = String(fromMinor(absMinor, ccy));
        const hasNoise =
          minor < 0 ||
          /[₹$€£¥,\s]|DR|CR|DEBIT|CREDIT/i.test(raw) ||
          (raw.startsWith('(') && raw.endsWith(')'));
        if (hasNoise && majorStr !== raw) {
          push(
            row.rowNumber,
            field,
            raw,
            majorStr,
            minor < 0
              ? 'Converted negative debit value into positive amount'
              : 'Removed currency symbols/commas for clean numeric import',
            'high',
          );
        }
      }
    }

    if (targetType === 'expenses' || targetType === 'income') {
      const expectedType = targetType === 'income' ? 'income' : 'expense';
      const titleField = targetType === 'income' ? 'title' : 'merchant';
      const rawTitle = read(titleField);
      const cleanedTitle = cleanMerchantOrTitle(rawTitle);
      if (rawTitle && cleanedTitle && cleanedTitle !== rawTitle) {
        push(
          row.rowNumber,
          titleField,
          rawTitle,
          cleanedTitle,
          'Cleaned noisy bank/UPI prefix or uppercase formatting',
          'medium',
        );
      }

      const rawCategory = read('category');
      const catFix = resolveCategorySuggestion(
        rawCategory,
        cleanedTitle || rawTitle,
        expectedType,
        existingCategories,
      );
      if (catFix) {
        push(
          row.rowNumber,
          'category',
          rawCategory,
          catFix.suggested,
          catFix.reason,
          catFix.confidence,
        );
      }

      if (targetType === 'expenses') {
        const rawMode = read('paymentMethod');
        if (rawMode) {
          const normMode = normalizePaymentMethod(rawMode);
          if (
            normMode !== rawMode &&
            ['upi', 'card', 'cash', 'netbanking', 'other'].includes(normMode)
          ) {
            push(
              row.rowNumber,
              'paymentMethod',
              rawMode,
              normMode,
              `Mapped payment method "${rawMode}" to "${normMode}"`,
              'high',
            );
          }
        }
      } else {
        const rawStatus = read('status');
        if (rawStatus) {
          const normStatus = normalizeIncomeStatus(rawStatus);
          if (
            normStatus !== rawStatus &&
            ['received', 'scheduled', 'cancelled'].includes(normStatus)
          ) {
            push(
              row.rowNumber,
              'status',
              rawStatus,
              normStatus,
              `Standardized status to "${normStatus}"`,
              'high',
            );
          }
        }
      }
    } else if (targetType === 'accounts') {
      const rawType = read('type');
      if (rawType) {
        const normType = normalizeAccountType(rawType);
        if (normType !== rawType) {
          push(
            row.rowNumber,
            'type',
            rawType,
            normType,
            `Mapped account type to "${normType}"`,
            'high',
          );
        }
      }
    } else if (targetType === 'categories') {
      const rawType = read('type');
      if (rawType) {
        const normType = normalizeCategoryType(rawType);
        if (normType !== rawType) {
          push(
            row.rowNumber,
            'type',
            rawType,
            normType,
            `Normalized category type to "${normType}"`,
            'high',
          );
        }
      }
    } else if (targetType === 'budgets') {
      const rawCategory = read('category');
      if (rawCategory && normalizeLookupKey(rawCategory) !== 'overall') {
        const catFix = resolveCategorySuggestion(rawCategory, '', 'expense', existingCategories);
        if (catFix) {
          push(
            row.rowNumber,
            'category',
            rawCategory,
            catFix.suggested,
            catFix.reason,
            catFix.confidence,
          );
        }
      }
    } else if (targetType === 'loans') {
      const rawDir = read('direction');
      if (rawDir) {
        const normDir = normalizeLoanDirection(rawDir);
        if (normDir !== rawDir && (normDir === 'lent' || normDir === 'borrowed')) {
          push(
            row.rowNumber,
            'direction',
            rawDir,
            normDir,
            `Mapped loan direction to "${normDir}"`,
            'high',
          );
        }
      }
      const rawStatus = read('status');
      if (rawStatus) {
        const normStatus = normalizeLoanStatus(rawStatus);
        if (
          normStatus !== rawStatus &&
          ['active', 'partial', 'closed', 'overdue'].includes(normStatus)
        ) {
          push(
            row.rowNumber,
            'status',
            rawStatus,
            normStatus,
            `Mapped loan status to "${normStatus}"`,
            'high',
          );
        }
      }
      const rawIntType = read('interestType');
      if (rawIntType) {
        const normInt = normalizeLoanInterestType(rawIntType);
        if (normInt !== rawIntType && ['none', 'simple', 'compound'].includes(normInt)) {
          push(
            row.rowNumber,
            'interestType',
            rawIntType,
            normInt,
            `Mapped interest type to "${normInt}"`,
            'high',
          );
        }
      }
    } else if (targetType === 'investments') {
      const rawAsset = read('assetType');
      if (rawAsset) {
        const normAsset = normalizeAssetType(rawAsset);
        if (normAsset !== rawAsset) {
          push(
            row.rowNumber,
            'assetType',
            rawAsset,
            normAsset,
            `Mapped asset class to "${normAsset}"`,
            'high',
          );
        }
      }
      const rawSymbol = read('symbol');
      if (rawSymbol && rawSymbol !== rawSymbol.toUpperCase()) {
        push(
          row.rowNumber,
          'symbol',
          rawSymbol,
          rawSymbol.toUpperCase(),
          'Uppercased ticker symbol',
          'high',
        );
      }
    }
  }

  return suggestions;
}

/**
 * Full AI Advisor review: runs fast deterministic checks first, then optionally
 * enriches category & merchant suggestions using the configured LLM provider
 * (sending only compact, PII-stripped unique value lists). Always falls back cleanly.
 */
export async function runImportAiReview(params: {
  userId: string;
  targetType: ImportEntityType;
  rows: readonly RawImportRow[];
  mapping: ColumnMapping;
  existingCategories: readonly WorkspaceCategoryRef[];
  defaultCurrency?: CurrencyCode;
  useAi?: boolean;
}): Promise<AiReviewResponseDTO> {
  const {
    userId,
    targetType,
    rows,
    mapping,
    existingCategories,
    defaultCurrency = DEFAULT_CURRENCY,
    useAi = true,
  } = params;

  const deterministic = analyzeImportRowsDeterministic(
    targetType,
    rows,
    mapping,
    existingCategories,
    defaultCurrency,
  );

  // Only invoke LLM when requested, configured, and working on expense/income/budget categories or merchants
  const canEnrichWithLlm =
    useAi &&
    (targetType === 'expenses' || targetType === 'income' || targetType === 'budgets') &&
    aiService.getConfiguredProviders().length > 0;

  if (!canEnrichWithLlm) {
    return {
      source: 'deterministic',
      summary:
        deterministic.length > 0
          ? `Found ${deterministic.length} recommended ${deterministic.length === 1 ? 'fix' : 'fixes'} using smart financial rules.`
          : 'All rows look clean and ready to import.',
      checkedRows: rows.length,
      suggestions: deterministic,
    };
  }

  try {
    const catHeader = mapping.category;
    const titleField = targetType === 'income' ? 'title' : 'merchant';
    const titleHeader = mapping[titleField];

    const uniqueCategories = Array.from(
      new Set(
        catHeader
          ? rows.map((r) => (r.cells[catHeader] ?? '').trim()).filter((v) => v.length > 0)
          : [],
      ),
    ).slice(0, 60);

    const uniqueMerchants = Array.from(
      new Set(
        titleHeader
          ? rows
              .map((r) => (r.cells[titleHeader] ?? '').trim())
              .filter((v) => v.length > 0 && !v.includes('@'))
          : [],
      ),
    ).slice(0, 60);

    const allowedCats = existingCategories
      .filter((c) => c.type === (targetType === 'income' ? 'income' : 'expense'))
      .map((c) => c.name)
      .slice(0, 50);

    if (uniqueCategories.length === 0 && uniqueMerchants.length === 0) {
      return {
        source: 'deterministic',
        summary:
          deterministic.length > 0
            ? `Found ${deterministic.length} recommended fixes using smart rules.`
            : 'All rows look clean and ready to import.',
        checkedRows: rows.length,
        suggestions: deterministic,
      };
    }

    const aiResult = await aiService.generateJSON({
      userId,
      skipRateLimit: false,
      useCache: true,
      cacheContext: `import-review:${targetType}:${uniqueCategories.join('|')}:${allowedCats.join('|')}`,
      systemInstruction: [
        'You are FinFlow Import Data Advisor.',
        'Review unique category names and merchant/title strings extracted from a spreadsheet/JSON import.',
        "Suggest clean, consistent category renames (preferring the user's existing workspace categories when close) and clean merchant/title formatting.",
        'NEVER change valid names unnecessarily. Return JSON only matching the requested schema.',
      ].join(' '),
      userPrompt: JSON.stringify({
        targetType,
        existingWorkspaceCategories: allowedCats,
        importedCategories: uniqueCategories,
        sampleMerchantsOrTitles: uniqueMerchants,
      }),
      schema: llmSuggestionsSchema,
    });

    const merged = [...deterministic];
    const seen = new Set(merged.map((s) => `${s.rowNumber}:${s.field}`));
    const catFixMap = new Map(
      aiResult.data.categoryFixes
        .filter((f) => f.from.trim() !== f.to.trim())
        .map((f) => [normalizeLookupKey(f.from), f]),
    );
    const merchantFixMap = new Map(
      aiResult.data.merchantCleanups
        .filter((f) => f.from.trim() !== f.to.trim())
        .map((f) => [normalizeLookupKey(f.from), f]),
    );

    for (const row of rows) {
      if (merged.length >= 250) break;
      if (catHeader) {
        const rawCat = (row.cells[catHeader] ?? '').trim();
        const fix = catFixMap.get(normalizeLookupKey(rawCat));
        if (fix && !seen.has(`${row.rowNumber}:category`) && fix.to.trim() !== rawCat) {
          seen.add(`${row.rowNumber}:category`);
          merged.push({
            id: `${row.rowNumber}-category`,
            rowNumber: row.rowNumber,
            field: 'category',
            header: catHeader,
            currentValue: rawCat,
            suggestedValue: fix.to.trim().slice(0, 48),
            reason: fix.reason.slice(0, 160),
            confidence: 'medium',
            source: 'ai',
          });
        }
      }

      if (titleHeader) {
        const rawTitle = (row.cells[titleHeader] ?? '').trim();
        const fix = merchantFixMap.get(normalizeLookupKey(rawTitle));
        if (fix && !seen.has(`${row.rowNumber}:${titleField}`) && fix.to.trim() !== rawTitle) {
          seen.add(`${row.rowNumber}:${titleField}`);
          merged.push({
            id: `${row.rowNumber}-${titleField}`,
            rowNumber: row.rowNumber,
            field: titleField,
            header: titleHeader,
            currentValue: rawTitle,
            suggestedValue: fix.to.trim().slice(0, 120),
            reason: fix.reason.slice(0, 160),
            confidence: 'medium',
            source: 'ai',
          });
        }
      }
    }

    return {
      source: 'ai',
      provider: aiResult.provider,
      model: aiResult.model,
      summary:
        aiResult.data.summary?.trim() ||
        (merged.length > 0
          ? `AI Advisor found ${merged.length} data improvements across ${rows.length} rows.`
          : 'AI Advisor reviewed your data and everything looks clean.'),
      checkedRows: rows.length,
      suggestions: merged,
    };
  } catch (error) {
    logger.warn('AI import review unavailable; returning deterministic suggestions', { error });
    return {
      source: 'deterministic',
      summary:
        deterministic.length > 0
          ? `Found ${deterministic.length} recommended fixes using smart rules (AI advisor unavailable).`
          : 'All rows look clean and ready to import.',
      checkedRows: rows.length,
      suggestions: deterministic,
    };
  }
}
