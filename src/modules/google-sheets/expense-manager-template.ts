import { sheets as googleSheets, type sheets_v4 } from '@googleapis/sheets';
import type { OAuth2Client } from 'google-auth-library';
import { sanitizeSpreadsheetCell } from '@/modules/import-export/csv';
import { formatSheetTitleForRange, withExponentialBackoff } from './sheets-engine';

// ============================================================================
// 1. DYNAMIC GLOBAL & TAB SETTINGS
// ============================================================================

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface ExpenseManagerSpreadsheetConfig {
  /** Authenticated user's display name (used to build the dynamic workbook title). */
  userName?: string | null;
  /** Optional explicit title override when provided by the user. */
  titleOverride?: string | null;
  /** Sheets locale (e.g., "en_US", "en_IN"). Defaults to "en_US". */
  locale?: string;
  /** IANA timezone (e.g., "Asia/Calcutta", "America/New_York"). Defaults to "Asia/Calcutta". */
  timeZone?: string;
  /** Auto-recalculation mode. Defaults to "ON_CHANGE". */
  autoRecalc?: 'ON_CHANGE' | 'MINUTE' | 'HOUR';
  /** Date format pattern applied to all Date columns. Defaults to "yyyy-mm-dd". */
  dateFormatPattern?: string;
  /** Currency symbol/threshold for conditional highlights (defaults to 1000 / 5000). */
  primaryHighlightThreshold?: number;
  highAmountThreshold?: number;
}

export const EXPENSE_MANAGER_DEFAULTS = {
  locale: 'en_US',
  timeZone: 'Asia/Calcutta',
  autoRecalc: 'ON_CHANGE' as const,
  dateFormatPattern: 'yyyy-mm-dd',
  primaryHighlightThreshold: 1000,
  highAmountThreshold: 5000,
} as const;

export const EXPENSE_MANAGER_CORE_TABS = {
  dashboard: 'Dashboard',
  calcData: 'Calc_Data',
  income: 'Income',
  lending: 'Lending',
  investments: 'Investments',
  bankAccounts: 'Bank Accounts',
} as const;

/**
 * Builds a dynamic spreadsheet title from the user's name (no static hardcoded owner name).
 * Examples: "Rahul Mehta" -> "Rahul Mehta Expense Manager", "" -> "Personal Expense Manager".
 */
export function buildExpenseManagerTitle(
  userName?: string | null,
  titleOverride?: string | null,
): string {
  const override = titleOverride?.trim();
  if (override) {
    return override.slice(0, 100);
  }
  const cleanName = (userName ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanName) {
    return 'Personal Expense Manager';
  }
  return `${cleanName} Expense Manager`.slice(0, 100);
}

/**
 * Formats a dynamic monthly expense tab name (e.g. (2026, 11) -> "Expenses Nov 2026").
 * `month1Based` is 1..12.
 */
export function formatMonthlyExpenseTabName(year: number, month1Based: number): string {
  const idx = Math.max(0, Math.min(11, Math.trunc(month1Based) - 1));
  const label = SHORT_MONTH_NAMES[idx] ?? 'Jan';
  return `Expenses ${label} ${Math.trunc(year)}`;
}

/**
 * Generates an ordered list of monthly expense tab names from any array of ISO dates
 * (e.g. user's actual expenses) OR falls back to the last `fallbackMonths` ending at `anchorDate`.
 */
export function deriveMonthlyExpenseTabs(options: {
  expenseDates?: readonly string[];
  anchorDate?: Date;
  fallbackMonths?: number;
}): string[] {
  const monthKeys = new Set<string>();
  for (const raw of options.expenseDates ?? []) {
    const m = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}/.exec(raw.trim());
    if (m && m[1] && m[2]) {
      monthKeys.add(`${m[1]}-${m[2]}`);
    }
  }

  if (monthKeys.size > 0) {
    return Array.from(monthKeys)
      .sort((a, b) => a.localeCompare(b))
      .map((key) => {
        const [y, mo] = key.split('-');
        return formatMonthlyExpenseTabName(Number(y), Number(mo));
      });
  }

  const anchor = options.anchorDate ?? new Date();
  const count = Math.max(1, options.fallbackMonths ?? 6);
  const tabs: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - offset, 1));
    tabs.push(formatMonthlyExpenseTabName(d.getUTCFullYear(), d.getUTCMonth() + 1));
  }
  return tabs;
}

/**
 * Builds the complete ordered tab list dynamically from the user's monthly expense tabs.
 */
export function buildExpenseManagerTabList(monthlyExpenseTabs: readonly string[]): string[] {
  return [
    EXPENSE_MANAGER_CORE_TABS.dashboard,
    ...monthlyExpenseTabs,
    EXPENSE_MANAGER_CORE_TABS.income,
    EXPENSE_MANAGER_CORE_TABS.lending,
    EXPENSE_MANAGER_CORE_TABS.investments,
    EXPENSE_MANAGER_CORE_TABS.bankAccounts,
    EXPENSE_MANAGER_CORE_TABS.calcData,
  ];
}

/**
 * Resolves frozen row count dynamically:
 * Freezes Row 1 on the most recent `frozenLatestCount` monthly expense tabs (default 2),
 * matching the rule without hardcoding month names.
 */
export function getTabFrozenRowCount(
  tabName: string,
  monthlyExpenseTabs: readonly string[],
  frozenLatestCount = 2,
): number {
  if (frozenLatestCount <= 0 || monthlyExpenseTabs.length === 0) return 0;
  const frozenSet = new Set(monthlyExpenseTabs.slice(-frozenLatestCount));
  return frozenSet.has(tabName) ? 1 : 0;
}

/** Only "Dashboard" hides gridlines; all other tabs keep gridlines visible. */
export function isTabGridlinesHidden(tabName: string): boolean {
  return tabName === EXPENSE_MANAGER_CORE_TABS.dashboard;
}

// ============================================================================
// 2. TAB SCHEMAS
// ============================================================================

export type ExpenseManagerColumnKind =
  'number' | 'string' | 'date' | 'formula' | 'number_or_string';

export interface ExpenseManagerColumnDef {
  letter: string;
  header: string;
  kind: ExpenseManagerColumnKind;
}

export const EXPENSE_TAB_COLUMNS: readonly ExpenseManagerColumnDef[] = [
  { letter: 'A', header: 'Amount', kind: 'number' },
  { letter: 'B', header: 'Source', kind: 'string' },
  { letter: 'C', header: 'Category', kind: 'string' },
  { letter: 'D', header: 'Date', kind: 'date' },
  { letter: 'E', header: 'Note', kind: 'string' },
  { letter: 'F', header: 'Payment Mode', kind: 'string' },
] as const;

export const INCOME_TAB_COLUMNS: readonly ExpenseManagerColumnDef[] = [
  { letter: 'A', header: 'Amount', kind: 'number' },
  { letter: 'B', header: 'Source', kind: 'string' },
  { letter: 'C', header: 'Category', kind: 'string' },
  { letter: 'D', header: 'Date', kind: 'date' },
  { letter: 'E', header: 'Note', kind: 'string' },
  { letter: 'F', header: 'Payment Mode', kind: 'string' },
] as const;

export const LENDING_TAB_COLUMNS: readonly ExpenseManagerColumnDef[] = [
  { letter: 'A', header: 'Person', kind: 'string' },
  { letter: 'B', header: 'Type', kind: 'string' },
  { letter: 'C', header: 'Amount', kind: 'number' },
  { letter: 'D', header: 'Amount Returned', kind: 'number' },
  { letter: 'E', header: 'Status', kind: 'string' },
  { letter: 'F', header: 'Date', kind: 'date' },
  { letter: 'G', header: 'Due Date', kind: 'date' },
  { letter: 'H', header: 'Note', kind: 'string' },
] as const;

export const INVESTMENTS_TAB_COLUMNS: readonly ExpenseManagerColumnDef[] = [
  { letter: 'A', header: 'Type', kind: 'string' },
  { letter: 'B', header: 'Name', kind: 'string' },
  { letter: 'C', header: 'Amount Invested', kind: 'number' },
  { letter: 'D', header: 'Current Value', kind: 'number' },
  { letter: 'E', header: 'Date', kind: 'date' },
  { letter: 'F', header: 'Note', kind: 'string' },
  { letter: 'G', header: 'Profit / Loss', kind: 'number' },
  { letter: 'H', header: 'Gain (%)', kind: 'number' },
  { letter: 'I', header: 'AI Recommendation', kind: 'formula' },
] as const;

export const BANK_ACCOUNTS_TAB_COLUMNS: readonly ExpenseManagerColumnDef[] = [
  { letter: 'A', header: 'Bank Name', kind: 'string' },
  { letter: 'B', header: 'Account Name', kind: 'string' },
  { letter: 'C', header: 'Account Type', kind: 'string' },
  { letter: 'D', header: 'Last 4 Digits', kind: 'number_or_string' },
  { letter: 'E', header: 'Current Balance', kind: 'number' },
  { letter: 'F', header: 'Opening Balance', kind: 'number' },
] as const;

/** Resolves column schema dynamically for any monthly expense tab or core data tab. */
export function getSchemaForTab(tabName: string): readonly ExpenseManagerColumnDef[] | null {
  if (tabName.startsWith('Expenses ')) return EXPENSE_TAB_COLUMNS;
  if (tabName === EXPENSE_MANAGER_CORE_TABS.income) return INCOME_TAB_COLUMNS;
  if (tabName === EXPENSE_MANAGER_CORE_TABS.lending) return LENDING_TAB_COLUMNS;
  if (tabName === EXPENSE_MANAGER_CORE_TABS.investments) return INVESTMENTS_TAB_COLUMNS;
  if (tabName === EXPENSE_MANAGER_CORE_TABS.bankAccounts) return BANK_ACCOUNTS_TAB_COLUMNS;
  return null;
}

// ============================================================================
// 3. DYNAMIC FORMULAS & AGGREGATION RULES
// ============================================================================

export interface CalcDataFormulaMap {
  A2: string; // Daily Expenses
  D2: string; // Monthly Expenses
  G2: string; // Yearly Expenses
  J2: string; // Monthly Investment
  M2: string; // Yearly Investment
  P2: string; // Lending Summary
  T2: string; // Total Expenses Scorecard
  V2: string; // Total Investments Scorecard
  X2: string; // Total Lending (Given) Scorecard
  Z2: string; // Total Lending (Returned) Scorecard
}

/**
 * Builds Calc_Data QUERY and SUM formulas dynamically across ALL provided monthly expense tabs.
 */
export function buildCalcDataFormulas(expenseTabs: readonly string[]): CalcDataFormulaMap {
  if (expenseTabs.length === 0) {
    throw new Error('At least one monthly expense tab is required to build Calc_Data formulas.');
  }

  const stackedAF = expenseTabs.map((tab) => `${formatSheetTitleForRange(tab)}!A2:F`).join('; ');
  const stackedAA = expenseTabs.map((tab) => `${formatSheetTitleForRange(tab)}!A2:A`).join('; ');

  const expenseSourceAF = expenseTabs.length === 1 ? stackedAF : `{${stackedAF}}`;
  const expenseSourceAA = expenseTabs.length === 1 ? stackedAA : `{${stackedAA}}`;

  return {
    A2: `=QUERY(${expenseSourceAF}, "SELECT Col4, SUM(Col1) WHERE Col1 IS NOT NULL GROUP BY Col4 LABEL Col4 'Date', SUM(Col1) 'Total Expense'", 0)`,
    D2: `=QUERY(${expenseSourceAF}, "SELECT MONTH(Col4)+1, SUM(Col1) WHERE Col1 IS NOT NULL GROUP BY MONTH(Col4)+1 LABEL MONTH(Col4)+1 'Month', SUM(Col1) 'Total Expense'", 0)`,
    G2: `=QUERY(${expenseSourceAF}, "SELECT YEAR(Col4), SUM(Col1) WHERE Col1 IS NOT NULL GROUP BY YEAR(Col4) LABEL YEAR(Col4) 'Year', SUM(Col1) 'Total Expense'", 0)`,
    J2: `=QUERY(Investments!A2:F, "SELECT MONTH(E)+1, SUM(C) WHERE C IS NOT NULL GROUP BY MONTH(E)+1 LABEL MONTH(E)+1 'Month', SUM(C) 'Total Investment'", 0)`,
    M2: `=QUERY(Investments!A2:F, "SELECT YEAR(E), SUM(C) WHERE C IS NOT NULL GROUP BY YEAR(E) LABEL YEAR(E) 'Year', SUM(C) 'Total Investment'", 0)`,
    P2: `=QUERY(Lending!A2:H, "SELECT A, SUM(C), SUM(D) WHERE A IS NOT NULL GROUP BY A LABEL A 'Person', SUM(C) 'Given', SUM(D) 'Returned'", 0)`,
    T2: `=SUM(${expenseSourceAA})`,
    V2: '=SUM(Investments!C2:C)',
    X2: '=SUM(Lending!C2:C)',
    Z2: '=SUM(Lending!D2:D)',
  };
}

export const DASHBOARD_LENDING_QUERY_CELL = 'F23';
export const DASHBOARD_LENDING_QUERY_FORMULA =
  '=QUERY(Calc_Data!P2:R, "SELECT * WHERE Col1 IS NOT NULL", 1)';

/**
 * Generates value update entries for Calc_Data and Dashboard F23 dynamically.
 */
export function buildTemplateFormulaValueUpdates(
  expenseTabs: readonly string[],
): sheets_v4.Schema$ValueRange[] {
  const formulas = buildCalcDataFormulas(expenseTabs);
  const calcTab = EXPENSE_MANAGER_CORE_TABS.calcData;
  const dashTab = EXPENSE_MANAGER_CORE_TABS.dashboard;

  return [
    { range: `${calcTab}!A2`, values: [[formulas.A2]] },
    { range: `${calcTab}!D2`, values: [[formulas.D2]] },
    { range: `${calcTab}!G2`, values: [[formulas.G2]] },
    { range: `${calcTab}!J2`, values: [[formulas.J2]] },
    { range: `${calcTab}!M2`, values: [[formulas.M2]] },
    { range: `${calcTab}!P2`, values: [[formulas.P2]] },
    {
      range: `${calcTab}!T1:Z2`,
      values: [
        [
          'Total Expenses',
          '',
          'Total Investments',
          '',
          'Total Lending (Given)',
          '',
          'Total Lending (Returned)',
        ],
        [formulas.T2, '', formulas.V2, '', formulas.X2, '', formulas.Z2],
      ],
    },
    {
      range: `${dashTab}!${DASHBOARD_LENDING_QUERY_CELL}`,
      values: [[DASHBOARD_LENDING_QUERY_FORMULA]],
    },
  ];
}

// ============================================================================
// 4. CONDITIONAL FORMATTING RULES (IN EXACT PRIORITY ORDER, DYNAMIC THRESHOLDS)
// ============================================================================

export interface ExpenseConditionalRuleSpec {
  id: string;
  label: string;
  formula: string;
  backgroundHex: string;
  categories?: readonly string[];
  minAmount: number;
  inclusive: boolean;
}

const EXPENSE_CATEGORY_COLOR_GROUPS: readonly {
  id: string;
  label: string;
  categories?: readonly string[];
  highHex: string;
  midHex: string;
}[] = [
  {
    id: 'inv',
    label: 'Investment',
    categories: ['Investment'],
    highHex: '#C6E5CC',
    midHex: '#E2F2E5',
  },
  { id: 'family', label: 'Family', categories: ['Family'], highHex: '#E2CCF4', midHex: '#F2E5F9' },
  {
    id: 'rent',
    label: 'Rent & Housing',
    categories: ['Rent & Housing'],
    highHex: '#CCDDFA',
    midHex: '#E5EFFC',
  },
  {
    id: 'bills',
    label: 'Bills & Utilities',
    categories: ['Bills & Utilities'],
    highHex: '#FCE0B2',
    midHex: '#FFF2D8',
  },
  {
    id: 'travel',
    label: 'Travel & Transport',
    categories: ['Travel & Transport'],
    highHex: '#B2E0E0',
    midHex: '#DBEFEF',
  },
  {
    id: 'food-ent',
    label: 'Food & Dining OR Entertainment & OTT',
    categories: ['Food & Dining', 'Entertainment & OTT'],
    highHex: '#F9CCCC',
    midHex: '#FCE8E8',
  },
  {
    id: 'other',
    label: 'Any Other Category (Fallback)',
    highHex: '#F2E0C6',
    midHex: '#F9F2E5',
  },
];

/**
 * Generates the 14 priority-ordered expense conditional formatting rules dynamically
 * using configurable amount thresholds (defaults: high >= 5000, mid > 1000).
 */
export function buildExpenseConditionalRules(
  options: {
    midThreshold?: number;
    highThreshold?: number;
  } = {},
): ExpenseConditionalRuleSpec[] {
  const mid = options.midThreshold ?? EXPENSE_MANAGER_DEFAULTS.primaryHighlightThreshold;
  const high = options.highThreshold ?? EXPENSE_MANAGER_DEFAULTS.highAmountThreshold;
  const rules: ExpenseConditionalRuleSpec[] = [];

  for (const group of EXPENSE_CATEGORY_COLOR_GROUPS) {
    const categoryClause = !group.categories
      ? ''
      : group.categories.length === 1
        ? `,$C2="${group.categories[0]}"`
        : `,OR(${group.categories.map((c) => `$C2="${c}"`).join(',')})`;

    rules.push(
      {
        id: `${group.id}-${high}`,
        label: `${group.label} >= ${high}`,
        formula: `=AND(ISNUMBER($A2),$A2>=${high}${categoryClause})`,
        backgroundHex: group.highHex,
        ...(group.categories ? { categories: group.categories } : {}),
        minAmount: high,
        inclusive: true,
      },
      {
        id: `${group.id}-${mid}`,
        label: `${group.label} > ${mid}`,
        formula: `=AND(ISNUMBER($A2),$A2>${mid}${categoryClause})`,
        backgroundHex: group.midHex,
        ...(group.categories ? { categories: group.categories } : {}),
        minAmount: mid,
        inclusive: false,
      },
    );
  }

  return rules;
}

export interface SingleHighlightRuleSpec {
  tabName: 'Income' | 'Lending' | 'Investments' | 'Bank Accounts';
  startColumnIndex: number; // 0-based inclusive
  endColumnIndex: number; // 0-based exclusive
  startColLetter: string;
  endColLetter: string;
  threshold: number;
  backgroundHex: string;
  bold: boolean;
}

/**
 * Generates the 4 single amount-highlight rules (`> threshold`, `#FFF2CC`, Bold)
 * with dynamic row bounds computed from the user's actual row counts.
 */
export function buildSingleHighlightRules(
  threshold: number = EXPENSE_MANAGER_DEFAULTS.primaryHighlightThreshold,
): SingleHighlightRuleSpec[] {
  return [
    {
      tabName: 'Income',
      startColumnIndex: 0,
      endColumnIndex: 1,
      startColLetter: 'A',
      endColLetter: 'A',
      threshold,
      backgroundHex: '#FFF2CC',
      bold: true,
    },
    {
      tabName: 'Lending',
      startColumnIndex: 2,
      endColumnIndex: 4,
      startColLetter: 'C',
      endColLetter: 'D',
      threshold,
      backgroundHex: '#FFF2CC',
      bold: true,
    },
    {
      tabName: 'Investments',
      startColumnIndex: 2,
      endColumnIndex: 4,
      startColLetter: 'C',
      endColLetter: 'D',
      threshold,
      backgroundHex: '#FFF2CC',
      bold: true,
    },
    {
      tabName: 'Bank Accounts',
      startColumnIndex: 4,
      endColumnIndex: 6,
      startColLetter: 'E',
      endColLetter: 'F',
      threshold,
      backgroundHex: '#FFF2CC',
      bold: true,
    },
  ];
}

export function hexToSheetsRgb(hex: string): sheets_v4.Schema$Color {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  return {
    red: parseInt(clean.slice(0, 2), 16) / 255,
    green: parseInt(clean.slice(2, 4), 16) / 255,
    blue: parseInt(clean.slice(4, 6), 16) / 255,
  };
}

/**
 * Evaluates the 14 priority conditional formatting rules dynamically (first match wins),
 * so web UI rows match the exact Google Sheet highlight colors.
 */
export function resolveExpenseRowHighlight(
  amount: number,
  category: string,
  options?: { midThreshold?: number; highThreshold?: number },
): string | null {
  if (!Number.isFinite(amount)) return null;
  const rules = buildExpenseConditionalRules(options);
  for (const rule of rules) {
    const matchesAmount = rule.inclusive ? amount >= rule.minAmount : amount > rule.minAmount;
    if (!matchesAmount) continue;
    if (!rule.categories || rule.categories.includes(category)) {
      return rule.backgroundHex;
    }
  }
  return null;
}

export function buildExpenseConditionalFormatRequests(
  sheetId: number,
  lastRow: number,
  options?: { midThreshold?: number; highThreshold?: number },
): sheets_v4.Schema$Request[] {
  const endRowIndex = Math.max(2, lastRow);
  const rules = buildExpenseConditionalRules(options);
  return rules.map((rule, index) => ({
    addConditionalFormatRule: {
      index,
      rule: {
        ranges: [
          {
            sheetId,
            startRowIndex: 1,
            endRowIndex,
            startColumnIndex: 0,
            endColumnIndex: 6, // A:F
          },
        ],
        booleanRule: {
          condition: {
            type: 'CUSTOM_FORMULA',
            values: [{ userEnteredValue: rule.formula }],
          },
          format: {
            backgroundColor: hexToSheetsRgb(rule.backgroundHex),
          },
        },
      },
    },
  }));
}

export function buildSingleHighlightRequest(
  sheetId: number,
  spec: SingleHighlightRuleSpec,
  lastRow: number,
): sheets_v4.Schema$Request {
  const endRowIndex = Math.max(2, lastRow);
  return {
    addConditionalFormatRule: {
      index: 0,
      rule: {
        ranges: [
          {
            sheetId,
            startRowIndex: 1,
            endRowIndex,
            startColumnIndex: spec.startColumnIndex,
            endColumnIndex: spec.endColumnIndex,
          },
        ],
        booleanRule: {
          condition: {
            type: 'NUMBER_GREATER',
            values: [{ userEnteredValue: String(spec.threshold) }],
          },
          format: {
            backgroundColor: hexToSheetsRgb(spec.backgroundHex),
            textFormat: { bold: spec.bold },
          },
        },
      },
    },
  };
}

// ============================================================================
// 5. DASHBOARD CHARTS & SCORECARDS (Dynamic Calc_Data source bounds)
// ============================================================================

function anchorCell(
  sheetId: number,
  row1Based: number,
  colLetter: string,
): sheets_v4.Schema$GridCoordinate {
  return {
    sheetId,
    rowIndex: Math.max(0, row1Based - 1),
    columnIndex: Math.max(0, colLetter.toUpperCase().charCodeAt(0) - 65),
  };
}

function buildScorecardChartRequest(params: {
  dashboardSheetId: number;
  calcDataSheetId: number;
  title: string;
  anchorRow: number;
  anchorCol: string;
  valueColIndex: number;
}): sheets_v4.Schema$Request {
  return {
    addChart: {
      chart: {
        spec: {
          title: params.title,
          scorecardChart: {
            keyValueData: {
              sourceRange: {
                sources: [
                  {
                    sheetId: params.calcDataSheetId,
                    startRowIndex: 1,
                    endRowIndex: 2,
                    startColumnIndex: params.valueColIndex,
                    endColumnIndex: params.valueColIndex + 1,
                  },
                ],
              },
            },
            aggregateType: 'SUM',
          },
        },
        position: {
          overlayPosition: {
            anchorCell: anchorCell(params.dashboardSheetId, params.anchorRow, params.anchorCol),
            widthPixels: 220,
            heightPixels: 110,
          },
        },
      },
    },
  };
}

function buildColumnChartRequest(params: {
  dashboardSheetId: number;
  calcDataSheetId: number;
  title: string;
  anchorRow: number;
  anchorCol: string;
  domainColIndex: number;
  seriesColIndex: number;
  domainTitle: string;
  seriesTitle: string;
  sourceEndRow: number;
}): sheets_v4.Schema$Request {
  return {
    addChart: {
      chart: {
        spec: {
          title: params.title,
          basicChart: {
            chartType: 'COLUMN',
            legendPosition: 'NO_LEGEND',
            headerCount: 1,
            axis: [
              { position: 'BOTTOM_AXIS', title: params.domainTitle },
              { position: 'LEFT_AXIS', title: params.seriesTitle },
            ],
            domains: [
              {
                domain: {
                  sourceRange: {
                    sources: [
                      {
                        sheetId: params.calcDataSheetId,
                        startRowIndex: 0,
                        endRowIndex: params.sourceEndRow,
                        startColumnIndex: params.domainColIndex,
                        endColumnIndex: params.domainColIndex + 1,
                      },
                    ],
                  },
                },
              },
            ],
            series: [
              {
                series: {
                  sourceRange: {
                    sources: [
                      {
                        sheetId: params.calcDataSheetId,
                        startRowIndex: 0,
                        endRowIndex: params.sourceEndRow,
                        startColumnIndex: params.seriesColIndex,
                        endColumnIndex: params.seriesColIndex + 1,
                      },
                    ],
                  },
                },
                targetAxis: 'LEFT_AXIS',
              },
            ],
          },
        },
        position: {
          overlayPosition: {
            anchorCell: anchorCell(params.dashboardSheetId, params.anchorRow, params.anchorCol),
            widthPixels: 420,
            heightPixels: 260,
          },
        },
      },
    },
  };
}

/**
 * Builds the 6 Dashboard visualizations sourced dynamically from Calc_Data.
 */
export function buildDashboardChartRequests(
  dashboardSheetId: number,
  calcDataSheetId: number,
  options: { existingChartIds?: readonly number[]; calcDataRowCount?: number } = {},
): sheets_v4.Schema$Request[] {
  const sourceEndRow = Math.max(1000, options.calcDataRowCount ?? 1000);
  const deleteRequests: sheets_v4.Schema$Request[] = (options.existingChartIds ?? []).map(
    (chartId) => ({ deleteEmbeddedObject: { objectId: chartId } }),
  );

  return [
    ...deleteRequests,
    buildScorecardChartRequest({
      dashboardSheetId,
      calcDataSheetId,
      title: 'Total Expenses',
      anchorRow: 4,
      anchorCol: 'B',
      valueColIndex: 19, // T
    }),
    buildScorecardChartRequest({
      dashboardSheetId,
      calcDataSheetId,
      title: 'Total Investments',
      anchorRow: 4,
      anchorCol: 'E',
      valueColIndex: 21, // V
    }),
    buildScorecardChartRequest({
      dashboardSheetId,
      calcDataSheetId,
      title: 'Total Lending (Given)',
      anchorRow: 4,
      anchorCol: 'H',
      valueColIndex: 23, // X
    }),
    buildColumnChartRequest({
      dashboardSheetId,
      calcDataSheetId,
      title: 'Daily Expenses',
      anchorRow: 10,
      anchorCol: 'B',
      domainColIndex: 0, // A
      seriesColIndex: 1, // B
      domainTitle: 'Date',
      seriesTitle: 'Total Expense',
      sourceEndRow,
    }),
    buildColumnChartRequest({
      dashboardSheetId,
      calcDataSheetId,
      title: 'Monthly Expenses',
      anchorRow: 10,
      anchorCol: 'G',
      domainColIndex: 3, // D
      seriesColIndex: 4, // E
      domainTitle: 'Month',
      seriesTitle: 'Total Expense',
      sourceEndRow,
    }),
    buildColumnChartRequest({
      dashboardSheetId,
      calcDataSheetId,
      title: 'Monthly Investments',
      anchorRow: 23,
      anchorCol: 'B',
      domainColIndex: 9, // J
      seriesColIndex: 10, // K
      domainTitle: 'Month',
      seriesTitle: 'Total Investment',
      sourceEndRow,
    }),
  ];
}

// ============================================================================
// 6. BIDIRECTIONAL ROW MAPPERS & PARSERS
// ============================================================================

export interface ExpenseSheetRow {
  amount: number;
  source: string;
  category: string;
  date: string; // yyyy-mm-dd
  note: string;
  paymentMode: string;
}

export interface LendingSheetRow {
  person: string;
  type: string;
  amount: number;
  amountReturned: number;
  status: string;
  date: string;
  dueDate: string;
  note: string;
}

export interface InvestmentSheetRow {
  type: string;
  name: string;
  amountInvested: number;
  currentValue: number;
  date: string;
  note: string;
  profitLoss: number;
  gainPercent: number;
  aiRecommendation: string;
}

export interface BankAccountSheetRow {
  bankName: string;
  accountName: string;
  accountType: string;
  last4Digits: string;
  currentBalance: number;
  openingBalance: number;
}

function toCellString(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  return '';
}

function parseFiniteNumber(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const cleaned = toCellString(raw)
    .replace(/[₹$,€£,\s%]/g, '')
    .trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function normalizeIsoDate(raw: unknown): string {
  const s = toCellString(raw);
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

/**
 * Dynamically maps ANY valid ISO date ("YYYY-MM-DD") to its monthly tab name
 * (e.g. "2027-02-14" -> "Expenses Feb 2027").
 */
export function resolveMonthlyExpenseTab(isoDate: string): string | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}/.exec(isoDate.trim());
  if (!match || !match[1] || !match[2]) return null;
  return formatMonthlyExpenseTabName(Number(match[1]), Number(match[2]));
}

export function serializeExpenseOrIncomeRow(row: ExpenseSheetRow): (string | number)[] {
  return [
    row.amount,
    sanitizeSpreadsheetCell(row.source),
    sanitizeSpreadsheetCell(row.category),
    normalizeIsoDate(row.date),
    sanitizeSpreadsheetCell(row.note),
    sanitizeSpreadsheetCell(row.paymentMode),
  ];
}

export function parseExpenseOrIncomeRow(cells: readonly unknown[]): ExpenseSheetRow | null {
  const amount = parseFiniteNumber(cells[0]);
  const source = toCellString(cells[1]);
  const category = toCellString(cells[2]);
  const date = normalizeIsoDate(cells[3]);
  if (amount === 0 && !source && !date) return null;
  return {
    amount,
    source,
    category,
    date,
    note: toCellString(cells[4]),
    paymentMode: toCellString(cells[5]),
  };
}

export function serializeLendingRow(row: LendingSheetRow): (string | number)[] {
  return [
    sanitizeSpreadsheetCell(row.person),
    sanitizeSpreadsheetCell(row.type),
    row.amount,
    row.amountReturned,
    sanitizeSpreadsheetCell(row.status),
    normalizeIsoDate(row.date),
    normalizeIsoDate(row.dueDate),
    sanitizeSpreadsheetCell(row.note),
  ];
}

export function parseLendingRow(cells: readonly unknown[]): LendingSheetRow | null {
  const person = toCellString(cells[0]);
  const amount = parseFiniteNumber(cells[2]);
  if (!person && amount === 0) return null;
  return {
    person,
    type: toCellString(cells[1]),
    amount,
    amountReturned: parseFiniteNumber(cells[3]),
    status: toCellString(cells[4]),
    date: normalizeIsoDate(cells[5]),
    dueDate: normalizeIsoDate(cells[6]),
    note: toCellString(cells[7]),
  };
}

export function serializeInvestmentRow(row: InvestmentSheetRow): (string | number)[] {
  return [
    sanitizeSpreadsheetCell(row.type),
    sanitizeSpreadsheetCell(row.name),
    row.amountInvested,
    row.currentValue,
    normalizeIsoDate(row.date),
    sanitizeSpreadsheetCell(row.note),
    row.profitLoss,
    row.gainPercent,
    row.aiRecommendation.startsWith('=')
      ? row.aiRecommendation
      : sanitizeSpreadsheetCell(row.aiRecommendation),
  ];
}

export function parseInvestmentRow(cells: readonly unknown[]): InvestmentSheetRow | null {
  const name = toCellString(cells[1]);
  const amountInvested = parseFiniteNumber(cells[2]);
  if (!name && amountInvested === 0) return null;
  const currentValue = parseFiniteNumber(cells[3]);
  const profitLoss =
    cells[6] !== undefined && cells[6] !== ''
      ? parseFiniteNumber(cells[6])
      : Number((currentValue - amountInvested).toFixed(2));
  const gainPercent =
    cells[7] !== undefined && cells[7] !== ''
      ? parseFiniteNumber(cells[7])
      : amountInvested > 0
        ? Number(((profitLoss / amountInvested) * 100).toFixed(2))
        : 0;
  return {
    type: toCellString(cells[0]),
    name,
    amountInvested,
    currentValue,
    date: normalizeIsoDate(cells[4]),
    note: toCellString(cells[5]),
    profitLoss,
    gainPercent,
    aiRecommendation: toCellString(cells[8]),
  };
}

export function serializeBankAccountRow(row: BankAccountSheetRow): (string | number)[] {
  return [
    sanitizeSpreadsheetCell(row.bankName),
    sanitizeSpreadsheetCell(row.accountName),
    sanitizeSpreadsheetCell(row.accountType),
    sanitizeSpreadsheetCell(row.last4Digits),
    row.currentBalance,
    row.openingBalance,
  ];
}

export function parseBankAccountRow(cells: readonly unknown[]): BankAccountSheetRow | null {
  const bankName = toCellString(cells[0]);
  const accountName = toCellString(cells[1]);
  if (!bankName && !accountName) return null;
  return {
    bankName,
    accountName,
    accountType: toCellString(cells[2]),
    last4Digits: toCellString(cells[3]),
    currentBalance: parseFiniteNumber(cells[4]),
    openingBalance: parseFiniteNumber(cells[5]),
  };
}

// ============================================================================
// 7. DYNAMIC SPREADSHEET PROVISIONING
// ============================================================================

export function buildExpenseManagerFormatRequests(params: {
  config: ExpenseManagerSpreadsheetConfig;
  monthlyExpenseTabs: readonly string[];
  sheetIdByTitle: ReadonlyMap<string, number>;
  existingChartIdsByTab?: ReadonlyMap<string, readonly number[]>;
  lastRowByTab?: ReadonlyMap<string, number>;
  frozenLatestExpenseTabs?: number;
}): sheets_v4.Schema$Request[] {
  const title = buildExpenseManagerTitle(params.config.userName, params.config.titleOverride);
  const locale = params.config.locale ?? EXPENSE_MANAGER_DEFAULTS.locale;
  const timeZone = params.config.timeZone ?? EXPENSE_MANAGER_DEFAULTS.timeZone;
  const autoRecalc = params.config.autoRecalc ?? EXPENSE_MANAGER_DEFAULTS.autoRecalc;
  const datePattern = params.config.dateFormatPattern ?? EXPENSE_MANAGER_DEFAULTS.dateFormatPattern;
  const midThreshold =
    params.config.primaryHighlightThreshold ?? EXPENSE_MANAGER_DEFAULTS.primaryHighlightThreshold;
  const highThreshold =
    params.config.highAmountThreshold ?? EXPENSE_MANAGER_DEFAULTS.highAmountThreshold;
  const frozenLatestCount = params.frozenLatestExpenseTabs ?? 2;

  const allTabs = buildExpenseManagerTabList(params.monthlyExpenseTabs);
  const requests: sheets_v4.Schema$Request[] = [
    {
      updateSpreadsheetProperties: {
        properties: { title, locale, timeZone, autoRecalc },
        fields: 'title,locale,timeZone,autoRecalc',
      },
    },
  ];

  // Tab properties (frozen latest expense tabs + Dashboard gridlines hidden)
  for (const tabName of allTabs) {
    const sheetId = params.sheetIdByTitle.get(tabName);
    if (typeof sheetId !== 'number') continue;
    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: {
            frozenRowCount: getTabFrozenRowCount(
              tabName,
              params.monthlyExpenseTabs,
              frozenLatestCount,
            ),
            hideGridlines: isTabGridlinesHidden(tabName),
          },
        },
        fields: 'gridProperties(frozenRowCount,hideGridlines)',
      },
    });
  }

  // Date formatting (yyyy-mm-dd) across every data tab
  for (const tabName of allTabs) {
    const schema = getSchemaForTab(tabName);
    const sheetId = params.sheetIdByTitle.get(tabName);
    if (!schema || typeof sheetId !== 'number') continue;
    const endRowIndex = Math.max(1000, params.lastRowByTab?.get(tabName) ?? 1000);

    schema.forEach((col, colIndex) => {
      if (col.kind === 'date') {
        requests.push({
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: 1,
              endRowIndex,
              startColumnIndex: colIndex,
              endColumnIndex: colIndex + 1,
            },
            cell: {
              userEnteredFormat: {
                numberFormat: { type: 'DATE', pattern: datePattern },
              },
            },
            fields: 'userEnteredFormat.numberFormat',
          },
        });
      }
    });
  }

  // 14 priority conditional formatting rules on every dynamic monthly expense tab
  for (const expenseTab of params.monthlyExpenseTabs) {
    const sheetId = params.sheetIdByTitle.get(expenseTab);
    if (typeof sheetId !== 'number') continue;
    const lastRow = Math.max(1000, params.lastRowByTab?.get(expenseTab) ?? 1000);
    requests.push(
      ...buildExpenseConditionalFormatRequests(sheetId, lastRow, {
        midThreshold,
        highThreshold,
      }),
    );
  }

  // Single > threshold (#FFF2CC, bold) rule on Income, Lending, Investments, Bank Accounts
  for (const spec of buildSingleHighlightRules(midThreshold)) {
    const sheetId = params.sheetIdByTitle.get(spec.tabName);
    if (typeof sheetId !== 'number') continue;
    const lastRow = Math.max(1000, params.lastRowByTab?.get(spec.tabName) ?? 1000);
    requests.push(buildSingleHighlightRequest(sheetId, spec, lastRow));
  }

  // Dashboard charts & scorecards sourced from Calc_Data
  const dashboardSheetId = params.sheetIdByTitle.get(EXPENSE_MANAGER_CORE_TABS.dashboard);
  const calcDataSheetId = params.sheetIdByTitle.get(EXPENSE_MANAGER_CORE_TABS.calcData);
  if (typeof dashboardSheetId === 'number' && typeof calcDataSheetId === 'number') {
    requests.push(
      ...buildDashboardChartRequests(dashboardSheetId, calcDataSheetId, {
        existingChartIds:
          params.existingChartIdsByTab?.get(EXPENSE_MANAGER_CORE_TABS.dashboard) ?? [],
        calcDataRowCount: params.lastRowByTab?.get(EXPENSE_MANAGER_CORE_TABS.calcData),
      }),
    );
  }

  return requests;
}

/**
 * Dynamically creates or updates a user-named Expense Manager Google Sheet following all
 * formatting, formula, conditional formatting, and Dashboard rules with zero static owner names or dates.
 */
export async function applyExpenseManagerTemplate(params: {
  authClient: OAuth2Client;
  config: ExpenseManagerSpreadsheetConfig;
  monthlyExpenseTabs?: readonly string[];
  expenseDates?: readonly string[];
  existingSpreadsheetId?: string | null;
  lastRowByTab?: ReadonlyMap<string, number>;
}): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string; tabs: string[] }> {
  const sheets = googleSheets({ version: 'v4', auth: params.authClient });
  const title = buildExpenseManagerTitle(params.config.userName, params.config.titleOverride);
  const monthlyExpenseTabs =
    params.monthlyExpenseTabs && params.monthlyExpenseTabs.length > 0
      ? [...params.monthlyExpenseTabs]
      : deriveMonthlyExpenseTabs({ expenseDates: params.expenseDates });
  const allTabs = buildExpenseManagerTabList(monthlyExpenseTabs);

  let spreadsheetId = params.existingSpreadsheetId ?? null;
  let spreadsheetUrl = '';
  const sheetIdByTitle = new Map<string, number>();
  const existingChartIdsByTab = new Map<string, number[]>();

  if (spreadsheetId) {
    const meta = await withExponentialBackoff(() =>
      sheets.spreadsheets.get({
        spreadsheetId: spreadsheetId!,
        fields: 'spreadsheetId,spreadsheetUrl,sheets(properties(sheetId,title),charts(chartId))',
      }),
    );
    spreadsheetUrl =
      meta.data.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
    for (const s of meta.data.sheets ?? []) {
      const tabTitle = s.properties?.title;
      const id = s.properties?.sheetId;
      if (tabTitle && typeof id === 'number') {
        sheetIdByTitle.set(tabTitle, id);
        existingChartIdsByTab.set(
          tabTitle,
          (s.charts ?? [])
            .map((c) => c.chartId)
            .filter((val): val is number => typeof val === 'number'),
        );
      }
    }
  } else {
    const created = await withExponentialBackoff(() =>
      sheets.spreadsheets.create({
        requestBody: {
          properties: {
            title,
            locale: params.config.locale ?? EXPENSE_MANAGER_DEFAULTS.locale,
            timeZone: params.config.timeZone ?? EXPENSE_MANAGER_DEFAULTS.timeZone,
            autoRecalc: params.config.autoRecalc ?? EXPENSE_MANAGER_DEFAULTS.autoRecalc,
          },
          sheets: allTabs.map((tabTitle, index) => ({
            properties: {
              title: tabTitle,
              index,
              gridProperties: {
                frozenRowCount: getTabFrozenRowCount(tabTitle, monthlyExpenseTabs),
                hideGridlines: isTabGridlinesHidden(tabTitle),
              },
            },
          })),
        },
        fields: 'spreadsheetId,spreadsheetUrl,sheets(properties(sheetId,title))',
      }),
    );
    if (!created.data.spreadsheetId) {
      throw new Error('Google Sheets did not return a spreadsheetId.');
    }
    spreadsheetId = created.data.spreadsheetId;
    spreadsheetUrl =
      created.data.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
    for (const s of created.data.sheets ?? []) {
      const tabTitle = s.properties?.title;
      const id = s.properties?.sheetId;
      if (tabTitle && typeof id === 'number') {
        sheetIdByTitle.set(tabTitle, id);
      }
    }
  }

  // Ensure every dynamic tab exists
  const missingTabs = allTabs.filter((tab) => !sheetIdByTitle.has(tab));
  if (missingTabs.length > 0) {
    const added = await withExponentialBackoff(() =>
      sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: missingTabs.map((tabTitle) => ({
            addSheet: {
              properties: {
                title: tabTitle,
                gridProperties: {
                  frozenRowCount: getTabFrozenRowCount(tabTitle, monthlyExpenseTabs),
                  hideGridlines: isTabGridlinesHidden(tabTitle),
                },
              },
            },
          })),
        },
      }),
    );
    for (const reply of added.data.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (props?.title && typeof props.sheetId === 'number') {
        sheetIdByTitle.set(props.title, props.sheetId);
      }
    }
  }

  // Write headers + Calc_Data formulas + Dashboard F23
  const headerUpdates: sheets_v4.Schema$ValueRange[] = [];
  for (const tabName of allTabs) {
    const cols = getSchemaForTab(tabName);
    if (!cols) continue;
    headerUpdates.push({
      range: `${formatSheetTitleForRange(tabName)}!A1:${cols[cols.length - 1]?.letter ?? 'F'}1`,
      values: [cols.map((c) => c.header)],
    });
  }
  const formulaUpdates = buildTemplateFormulaValueUpdates(monthlyExpenseTabs);

  await withExponentialBackoff(() =>
    sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: 'USER_ENTERED',
        data: [...headerUpdates, ...formulaUpdates],
      },
    }),
  );

  // Apply dynamic properties, date formats, conditional formatting, and Dashboard charts
  const formatRequests = buildExpenseManagerFormatRequests({
    config: params.config,
    monthlyExpenseTabs,
    sheetIdByTitle,
    existingChartIdsByTab,
    lastRowByTab: params.lastRowByTab,
  });
  await withExponentialBackoff(() =>
    sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: formatRequests },
    }),
  );

  return { spreadsheetId, spreadsheetUrl, title, tabs: allTabs };
}
