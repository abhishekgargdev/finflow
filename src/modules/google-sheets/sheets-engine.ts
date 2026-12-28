import { sheets as googleSheets, type sheets_v4 } from '@googleapis/sheets';
import type { OAuth2Client } from 'google-auth-library';
import { CURRENCIES, DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  GOOGLE_SHEETS_ALL_TABS,
  GOOGLE_SHEETS_CONFIG,
  GOOGLE_SHEETS_SPREADSHEET_TITLE,
  GOOGLE_SHEETS_SUMMARY_TAB,
  GOOGLE_SHEETS_TAB_NAMES,
  type GoogleSheetsSyncModule,
} from '@/constants/google-sheets';
import { sanitizeSpreadsheetCell } from '@/modules/import-export/csv';
import { parseSheetAccountBalances, type SheetAccountBalanceRow } from './balance-reconcile';

export type SheetColumnKind = 'text' | 'date' | 'money' | 'number';

export interface GoogleSheetColumnSpec {
  header: string;
  kind: SheetColumnKind;
}

export interface GoogleSheetModuleDataset {
  module: GoogleSheetsSyncModule;
  tabName: string;
  columns: readonly GoogleSheetColumnSpec[];
  rows: (string | number)[][];
}

export interface BackoffOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

/**
 * Splits a row matrix into fixed-size chunks (default 5,000 rows) for Google Sheets
 * batch writes so large ledgers stay safely within request payload limits.
 */
export function chunkRows<T>(
  rows: readonly T[],
  chunkSize: number = GOOGLE_SHEETS_CONFIG.ROW_CHUNK_SIZE,
): T[][] {
  if (chunkSize <= 0) {
    throw new Error('chunkSize must be a positive integer.');
  }
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += chunkSize) {
    chunks.push(rows.slice(index, index + chunkSize));
  }
  return chunks;
}

/**
 * Converts a 1-based column index (1 -> A, 26 -> Z, 27 -> AA) to A1 notation letters.
 */
export function columnNumberToA1(columnNumber: number): string {
  let num = columnNumber;
  let letters = '';
  while (num > 0) {
    const remainder = (num - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters || 'A';
}

/**
 * Wraps a tab name in single quotes for A1 notation when it contains spaces or punctuation.
 */
export function formatSheetTitleForRange(tabName: string): string {
  const escaped = tabName.replace(/'/g, "''");
  return /[^A-Za-z0-9_]/.test(tabName) ? `'${escaped}'` : escaped;
}

/**
 * Builds the Google Sheets currency number pattern (e.g. `"₹"#,##0.00` or `"$"#,##0.00`).
 */
export function getCurrencySheetPattern(currencyCode: string): string {
  const upper = currencyCode.toUpperCase() as CurrencyCode;
  const info = CURRENCIES[upper] ?? CURRENCIES[DEFAULT_CURRENCY];
  const safeSymbol = info.symbol.replace(/"/g, '');
  return `"${safeSymbol}"#,##0.00`;
}

function extractGoogleErrorMeta(error: unknown): {
  status: number | null;
  reason: string;
  message: string;
} {
  if (!error || typeof error !== 'object') {
    const safeMsg =
      typeof error === 'string'
        ? error
        : typeof error === 'number' || typeof error === 'boolean'
          ? String(error)
          : '';
    return { status: null, reason: '', message: safeMsg };
  }

  const errObj = error as {
    code?: number | string;
    status?: number;
    message?: string;
    response?: {
      status?: number;
      data?: {
        error?:
          | string
          | {
              code?: number;
              message?: string;
              errors?: Array<{ reason?: string; message?: string }>;
            };
        error_description?: string;
      };
    };
  };

  const status =
    typeof errObj.response?.status === 'number'
      ? errObj.response.status
      : typeof errObj.status === 'number'
        ? errObj.status
        : typeof errObj.code === 'number'
          ? errObj.code
          : null;

  const responseErr = errObj.response?.data?.error;
  const reason =
    typeof responseErr === 'string' ? responseErr : (responseErr?.errors?.[0]?.reason ?? '');

  const message =
    errObj.response?.data?.error_description ??
    (typeof responseErr === 'object' ? responseErr?.message : undefined) ??
    errObj.message ??
    '';

  return { status, reason: reason.toLowerCase(), message: message.toLowerCase() };
}

/**
 * Detects revoked, expired, or invalid Google OAuth tokens so the UI can prompt reconnection.
 */
export function isGoogleTokenRevokedError(error: unknown): boolean {
  const { status, reason, message } = extractGoogleErrorMeta(error);
  if (status === 401) return true;
  if (reason === 'invalid_grant' || reason === 'invalid_token' || reason === 'autherror') {
    return true;
  }
  return (
    message.includes('invalid_grant') ||
    message.includes('token has been expired or revoked') ||
    message.includes('invalid credentials') ||
    message.includes('unauthenticated')
  );
}

/**
 * Detects transient Google Sheets API quota / rate-limit / backend errors safe to retry.
 */
export function isRetryableGoogleError(error: unknown): boolean {
  if (isGoogleTokenRevokedError(error)) return false;
  const { status, reason, message } = extractGoogleErrorMeta(error);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  if (
    status === 403 &&
    (reason.includes('ratelimit') ||
      reason.includes('quota') ||
      message.includes('quota') ||
      message.includes('rate limit'))
  ) {
    return true;
  }
  return false;
}

/**
 * Detects 404 Not Found when the user manually deleted the synced spreadsheet from Google Drive.
 */
export function isSpreadsheetNotFoundError(error: unknown): boolean {
  const { status, reason } = extractGoogleErrorMeta(error);
  return status === 404 || reason === 'notfound';
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes a Google API operation with capped exponential backoff and jitter on quota/5xx errors.
 */
export async function withExponentialBackoff<T>(
  operation: () => Promise<T>,
  options: BackoffOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? GOOGLE_SHEETS_CONFIG.MAX_RETRY_ATTEMPTS;
  const baseDelayMs = options.baseDelayMs ?? GOOGLE_SHEETS_CONFIG.BASE_BACKOFF_MS;
  const maxDelayMs = options.maxDelayMs ?? GOOGLE_SHEETS_CONFIG.MAX_BACKOFF_MS;
  const sleep = options.sleepFn ?? defaultSleep;

  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (error) {
      attempt += 1;
      if (attempt >= maxAttempts || !isRetryableGoogleError(error)) {
        throw error;
      }
      const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = Math.floor(Math.random() * Math.min(250, exponential * 0.25));
      await sleep(exponential + jitter);
    }
  }
}

/**
 * Sanitizes a single data-tab cell so user-entered text can never trigger spreadsheet formulas
 * when written with USER_ENTERED mode, while preserving numeric values as raw numbers.
 */
export function sanitizeDataTabCell(
  value: string | number,
  kind: SheetColumnKind,
): string | number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (kind === 'money' || kind === 'number') {
    if (value === '') return '';
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : sanitizeSpreadsheetCell(value);
  }
  return sanitizeSpreadsheetCell(value);
}

/**
 * Builds the Summary tab matrix using live Google Sheets formulas referencing every module tab
 * plus a compact chart-ready Financial Overview range (A15:B19).
 */
export function buildSummaryTabRows(params: {
  currencyCode: string;
  syncedAtIso: string;
  syncedModules: readonly GoogleSheetsSyncModule[];
}): (string | number)[][] {
  const incomeTab = formatSheetTitleForRange(GOOGLE_SHEETS_TAB_NAMES.income);
  const expensesTab = formatSheetTitleForRange(GOOGLE_SHEETS_TAB_NAMES.expenses);
  const accountsTab = formatSheetTitleForRange(GOOGLE_SHEETS_TAB_NAMES.accounts);
  const categoriesTab = formatSheetTitleForRange(GOOGLE_SHEETS_TAB_NAMES.categories);
  const loansTab = formatSheetTitleForRange(GOOGLE_SHEETS_TAB_NAMES.loans);
  const investmentsTab = formatSheetTitleForRange(GOOGLE_SHEETS_TAB_NAMES.investments);
  const groupsTab = formatSheetTitleForRange(GOOGLE_SHEETS_TAB_NAMES.groups);
  const budgetsTab = formatSheetTitleForRange(GOOGLE_SHEETS_TAB_NAMES.budgets);

  return [
    ['FinFlow Financial Summary', '', '', ''],
    ['Last Synced (UTC)', params.syncedAtIso, 'Workspace Currency', params.currencyCode],
    ['Synced Tabs', params.syncedModules.map((m) => GOOGLE_SHEETS_TAB_NAMES[m]).join(', '), '', ''],
    ['Metric', 'Amount / Value', 'Record Count', 'Formula Source'],
    ['Total Income', `=SUM(${incomeTab}!C2:C)`, `=COUNTA(${incomeTab}!A2:A)`, 'Income tab'],
    ['Total Expenses', `=SUM(${expensesTab}!C2:C)`, `=COUNTA(${expensesTab}!A2:A)`, 'Expenses tab'],
    ['Net Savings', '=B5-B6', '', 'Income - Expenses'],
    ['Savings Rate', '=IF(B5>0,(B5-B6)/B5,0)', '', 'Net Savings / Income'],
    [
      'Total Account Balance',
      `=SUM(${accountsTab}!E2:E)`,
      `=COUNTA(${accountsTab}!A2:A)`,
      'Accounts tab',
    ],
    [
      'Investments Cost Basis',
      `=SUM(${investmentsTab}!G2:G)`,
      `=COUNTA(${investmentsTab}!B2:B)`,
      'Investments tab',
    ],
    ['Loans Principal Tracked', `=SUM(${loansTab}!C2:C)`, `=COUNTA(${loansTab}!B2:B)`, 'Loans tab'],
    [
      'Monthly Budgets Total',
      `=SUM(${budgetsTab}!C2:C)`,
      `=COUNTA(${budgetsTab}!A2:A)`,
      'Budgets tab',
    ],
    [
      'Group Expenses Tracked',
      `=SUM(${groupsTab}!D2:D)`,
      `=COUNTA(${groupsTab}!C2:C)`,
      'Group Expenses tab',
    ],
    ['Active Categories', `=COUNTA(${categoriesTab}!A2:A)`, '', 'Categories tab'],
    ['Financial Overview (Chart)', 'Amount', '', ''],
    ['Income', '=B5', '', ''],
    ['Expenses', '=B6', '', ''],
    ['Net Savings', '=B7', '', ''],
    ['Account Balance', '=B9', '', ''],
    ['Investments', '=B10', '', ''],
  ];
}

/**
 * Builds Sheets v4 batchUpdate formatting requests for a data tab:
 * frozen navy bold header row, column currency/number/date formats, and auto-resized widths.
 */
export function buildDataTabFormattingRequests(
  sheetId: number,
  columns: readonly GoogleSheetColumnSpec[],
  totalRows: number,
  currencyPattern: string,
): sheets_v4.Schema$Request[] {
  const rowEnd = Math.max(totalRows, 2);
  const requests: sheets_v4.Schema$Request[] = [
    {
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: {
            frozenRowCount: 1,
          },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: columns.length,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.06, green: 0.09, blue: 0.16 },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
            textFormat: {
              foregroundColor: { red: 0.96, green: 0.98, blue: 1 },
              bold: true,
              fontSize: 10,
            },
          },
        },
        fields:
          'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
      },
    },
  ];

  columns.forEach((col, colIndex) => {
    if (col.kind === 'money') {
      requests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 1,
            endRowIndex: rowEnd,
            startColumnIndex: colIndex,
            endColumnIndex: colIndex + 1,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: { type: 'CURRENCY', pattern: currencyPattern },
              horizontalAlignment: 'RIGHT',
            },
          },
          fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
        },
      });
    } else if (col.kind === 'number') {
      requests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 1,
            endRowIndex: rowEnd,
            startColumnIndex: colIndex,
            endColumnIndex: colIndex + 1,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: { type: 'NUMBER', pattern: '#,##0.##' },
              horizontalAlignment: 'RIGHT',
            },
          },
          fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
        },
      });
    } else if (col.kind === 'date') {
      requests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 1,
            endRowIndex: rowEnd,
            startColumnIndex: colIndex,
            endColumnIndex: colIndex + 1,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: { type: 'DATE', pattern: 'yyyy-mm-dd' },
              horizontalAlignment: 'CENTER',
            },
          },
          fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
        },
      });
    }
  });

  requests.push({
    autoResizeDimensions: {
      dimensions: {
        sheetId,
        dimension: 'COLUMNS',
        startIndex: 0,
        endIndex: columns.length,
      },
    },
  });

  return requests;
}

/**
 * Builds formatting and embedded Column Chart requests for the Summary tab.
 * Removes any previously created charts on the Summary sheet first to keep syncs idempotent.
 */
export function buildSummaryFormattingRequests(
  summarySheetId: number,
  existingChartIds: readonly number[],
  currencyPattern: string,
): sheets_v4.Schema$Request[] {
  const requests: sheets_v4.Schema$Request[] = [];

  for (const chartId of existingChartIds) {
    requests.push({
      deleteEmbeddedObject: { objectId: chartId },
    });
  }

  requests.push(
    {
      updateSheetProperties: {
        properties: {
          sheetId: summarySheetId,
          gridProperties: { frozenRowCount: 4 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },
    // Title banner row 1
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: 4,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.06, green: 0.09, blue: 0.16 },
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              bold: true,
              fontSize: 13,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // KPI table header row 4
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: 3,
          endRowIndex: 4,
          startColumnIndex: 0,
          endColumnIndex: 4,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.12, green: 0.16, blue: 0.27 },
            textFormat: {
              foregroundColor: { red: 0.96, green: 0.98, blue: 1 },
              bold: true,
              fontSize: 10,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Currency rows B5:B7 and B9:B13
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: 4,
          endRowIndex: 7,
          startColumnIndex: 1,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'CURRENCY', pattern: currencyPattern },
            textFormat: { bold: true },
          },
        },
        fields: 'userEnteredFormat(numberFormat,textFormat)',
      },
    },
    // Savings rate percentage row B8
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: 7,
          endRowIndex: 8,
          startColumnIndex: 1,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'PERCENT', pattern: '0.0%' },
            textFormat: { bold: true },
          },
        },
        fields: 'userEnteredFormat(numberFormat,textFormat)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: 8,
          endRowIndex: 13,
          startColumnIndex: 1,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'CURRENCY', pattern: currencyPattern },
          },
        },
        fields: 'userEnteredFormat(numberFormat)',
      },
    },
    // Chart table header row 15 & currency rows B16:B20
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: 14,
          endRowIndex: 15,
          startColumnIndex: 0,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.12, green: 0.16, blue: 0.27 },
            textFormat: {
              foregroundColor: { red: 0.96, green: 0.98, blue: 1 },
              bold: true,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: 15,
          endRowIndex: 20,
          startColumnIndex: 1,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'CURRENCY', pattern: currencyPattern },
          },
        },
        fields: 'userEnteredFormat(numberFormat)',
      },
    },
    {
      autoResizeDimensions: {
        dimensions: {
          sheetId: summarySheetId,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: 4,
        },
      },
    },
    // Embedded Financial Overview Column Chart anchored next to summary table (E4)
    {
      addChart: {
        chart: {
          spec: {
            title: 'FinFlow Financial Overview',
            basicChart: {
              chartType: 'COLUMN',
              legendPosition: 'NO_LEGEND',
              headerCount: 1,
              axis: [
                { position: 'BOTTOM_AXIS', title: 'Metric' },
                { position: 'LEFT_AXIS', title: 'Amount' },
              ],
              domains: [
                {
                  domain: {
                    sourceRange: {
                      sources: [
                        {
                          sheetId: summarySheetId,
                          startRowIndex: 14,
                          endRowIndex: 20,
                          startColumnIndex: 0,
                          endColumnIndex: 1,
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
                          sheetId: summarySheetId,
                          startRowIndex: 14,
                          endRowIndex: 20,
                          startColumnIndex: 1,
                          endColumnIndex: 2,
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
              anchorCell: {
                sheetId: summarySheetId,
                rowIndex: 3,
                columnIndex: 5,
              },
              offsetXPixels: 16,
              offsetYPixels: 8,
              widthPixels: 540,
              heightPixels: 340,
            },
          },
        },
      },
    },
  );

  return requests;
}

export interface SheetsSyncExecutionResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  createdNewSpreadsheet: boolean;
  tabsSynced: string[];
  rowsWritten: number;
  chunksWritten: number;
}

/**
 * Reads existing account balances from the user's connected Google Sheet
 * (`Accounts` or `Bank Accounts` tab) BEFORE clearing/overwriting tabs during sync.
 * Returns an empty array if the spreadsheet does not exist or has no account balance tab.
 */
export async function readSheetAccountBalances(params: {
  authClient: OAuth2Client;
  spreadsheetId: string | null;
  fallbackCurrency: CurrencyCode;
}): Promise<SheetAccountBalanceRow[]> {
  const spreadsheetId = params.spreadsheetId;
  if (!spreadsheetId) return [];
  const sheets = googleSheets({ version: 'v4', auth: params.authClient });

  try {
    const meta = await withExponentialBackoff(() =>
      sheets.spreadsheets.get({
        spreadsheetId,
        fields: 'sheets(properties(title))',
      }),
    );

    const titles = (meta.data.sheets ?? [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => typeof t === 'string' && t.length > 0);

    const accountTab =
      titles.find((t) => t.toLowerCase() === GOOGLE_SHEETS_TAB_NAMES.accounts.toLowerCase()) ??
      titles.find((t) => t.toLowerCase() === 'bank accounts');

    if (!accountTab) return [];

    const range = `${formatSheetTitleForRange(accountTab)}!A1:L500`;
    const res = await withExponentialBackoff(() =>
      sheets.spreadsheets.values.get({
        spreadsheetId,
        range,
        valueRenderOption: 'UNFORMATTED_VALUE',
      }),
    );

    const values = res.data.values ?? [];
    return parseSheetAccountBalances(values, params.fallbackCurrency);
  } catch (error) {
    if (isSpreadsheetNotFoundError(error)) {
      return [];
    }
    if (isGoogleTokenRevokedError(error)) {
      throw error;
    }
    return [];
  }
}

/**
 * Ensures the 'FinFlow Data' spreadsheet and all 9 standard tabs exist, clears selected tabs,
 * batch-writes rows in 5,000-row chunks with retry/backoff, and applies formatting + Summary chart.
 */
export async function syncDatasetsToGoogleSheets(params: {
  authClient: OAuth2Client;
  existingSpreadsheetId: string | null;
  currencyCode: string;
  datasets: readonly GoogleSheetModuleDataset[];
  syncedAtIso: string;
}): Promise<SheetsSyncExecutionResult> {
  const sheets = googleSheets({ version: 'v4', auth: params.authClient });
  let spreadsheetId = params.existingSpreadsheetId;
  let spreadsheetUrl = spreadsheetId
    ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}`
    : '';
  let createdNewSpreadsheet = false;

  const sheetIdByTitle = new Map<string, number>();
  let summaryChartIds: number[] = [];

  if (spreadsheetId) {
    try {
      const meta = await withExponentialBackoff(() =>
        sheets.spreadsheets.get({
          spreadsheetId: spreadsheetId!,
          fields: 'spreadsheetId,spreadsheetUrl,sheets(properties(sheetId,title),charts(chartId))',
        }),
      );
      spreadsheetUrl =
        meta.data.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;
      for (const sheet of meta.data.sheets ?? []) {
        const title = sheet.properties?.title;
        const id = sheet.properties?.sheetId;
        if (title && typeof id === 'number') {
          sheetIdByTitle.set(title, id);
          if (title === GOOGLE_SHEETS_SUMMARY_TAB) {
            summaryChartIds = (sheet.charts ?? [])
              .map((c) => c.chartId)
              .filter((idVal): idVal is number => typeof idVal === 'number');
          }
        }
      }
    } catch (error) {
      if (isSpreadsheetNotFoundError(error)) {
        spreadsheetId = null;
      } else {
        throw error;
      }
    }
  }

  // First sync (or spreadsheet deleted by user): create 'FinFlow Data' with all 9 tabs
  if (!spreadsheetId) {
    const created = await withExponentialBackoff(() =>
      sheets.spreadsheets.create({
        requestBody: {
          properties: {
            title: GOOGLE_SHEETS_SPREADSHEET_TITLE,
          },
          sheets: GOOGLE_SHEETS_ALL_TABS.map((title, index) => ({
            properties: {
              title,
              index,
              gridProperties: {
                frozenRowCount: 1,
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
    createdNewSpreadsheet = true;

    for (const sheet of created.data.sheets ?? []) {
      const title = sheet.properties?.title;
      const id = sheet.properties?.sheetId;
      if (title && typeof id === 'number') {
        sheetIdByTitle.set(title, id);
      }
    }
  } else {
    // Ensure all 9 required tabs exist (recreate if user deleted or renamed a tab)
    const missingTabs = GOOGLE_SHEETS_ALL_TABS.filter((tab) => !sheetIdByTitle.has(tab));
    if (missingTabs.length > 0) {
      const addRes = await withExponentialBackoff(() =>
        sheets.spreadsheets.batchUpdate({
          spreadsheetId: spreadsheetId!,
          requestBody: {
            requests: missingTabs.map((title) => ({
              addSheet: {
                properties: {
                  title,
                  gridProperties: { frozenRowCount: 1 },
                },
              },
            })),
          },
        }),
      );
      for (const reply of addRes.data.replies ?? []) {
        const props = reply.addSheet?.properties;
        if (props?.title && typeof props.sheetId === 'number') {
          sheetIdByTitle.set(props.title, props.sheetId);
        }
      }
    }
  }

  let totalRowsWritten = 0;
  let totalChunksWritten = 0;
  const tabsSynced: string[] = [];
  const formattingRequests: sheets_v4.Schema$Request[] = [];
  const currencyPattern = getCurrencySheetPattern(params.currencyCode);

  // Sync each selected module tab: clear -> write header + data in 5,000-row chunks
  for (const dataset of params.datasets) {
    const safeTabRange = formatSheetTitleForRange(dataset.tabName);
    const lastColLetter = columnNumberToA1(dataset.columns.length);

    await withExponentialBackoff(() =>
      sheets.spreadsheets.values.clear({
        spreadsheetId,
        range: `${safeTabRange}!A:${lastColLetter}`,
      }),
    );

    const headerRow: (string | number)[] = dataset.columns.map((c) => c.header);
    const sanitizedDataRows = dataset.rows.map((row) =>
      dataset.columns.map((col, idx) => sanitizeDataTabCell(row[idx] ?? '', col.kind)),
    );
    const fullMatrix = [headerRow, ...sanitizedDataRows];
    const chunks = chunkRows(fullMatrix, GOOGLE_SHEETS_CONFIG.ROW_CHUNK_SIZE);

    let currentStartRow = 1;
    for (const chunk of chunks) {
      const endRow = currentStartRow + chunk.length - 1;
      await withExponentialBackoff(() =>
        sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `${safeTabRange}!A${currentStartRow}:${lastColLetter}${endRow}`,
          valueInputOption: 'USER_ENTERED',
          requestBody: {
            majorDimension: 'ROWS',
            values: chunk,
          },
        }),
      );
      currentStartRow = endRow + 1;
      totalChunksWritten += 1;
    }

    totalRowsWritten += dataset.rows.length;
    tabsSynced.push(dataset.tabName);

    const sheetId = sheetIdByTitle.get(dataset.tabName);
    if (typeof sheetId === 'number') {
      formattingRequests.push(
        ...buildDataTabFormattingRequests(
          sheetId,
          dataset.columns,
          fullMatrix.length,
          currencyPattern,
        ),
      );
    }
  }

  // Always refresh the Summary tab with live formulas & embedded Financial Overview chart
  const summaryRows = buildSummaryTabRows({
    currencyCode: params.currencyCode,
    syncedAtIso: params.syncedAtIso,
    syncedModules: params.datasets.map((d) => d.module),
  });
  const summaryRangePrefix = formatSheetTitleForRange(GOOGLE_SHEETS_SUMMARY_TAB);

  await withExponentialBackoff(() =>
    sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: `${summaryRangePrefix}!A:Z`,
    }),
  );

  await withExponentialBackoff(() =>
    sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${summaryRangePrefix}!A1:D${summaryRows.length}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        majorDimension: 'ROWS',
        values: summaryRows,
      },
    }),
  );
  totalChunksWritten += 1;
  tabsSynced.unshift(GOOGLE_SHEETS_SUMMARY_TAB);

  const summarySheetId = sheetIdByTitle.get(GOOGLE_SHEETS_SUMMARY_TAB);
  if (typeof summarySheetId === 'number') {
    formattingRequests.push(
      ...buildSummaryFormattingRequests(summarySheetId, summaryChartIds, currencyPattern),
    );
  }

  if (formattingRequests.length > 0) {
    await withExponentialBackoff(() =>
      sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: formattingRequests,
        },
      }),
    );
  }

  return {
    spreadsheetId,
    spreadsheetUrl,
    createdNewSpreadsheet,
    tabsSynced,
    rowsWritten: totalRowsWritten,
    chunksWritten: totalChunksWritten,
  };
}
