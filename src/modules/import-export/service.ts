import mongoose, { type ClientSession, type Model } from 'mongoose';
import type { z } from 'zod';
import { ACCOUNT_TYPES, type AccountType } from '@/constants/accounts';
import { GOAL_STATUSES, type GoalStatus } from '@/constants/advisor';
import {
  BILL_AMOUNT_MODES,
  BILL_FREQUENCIES,
  BILL_PAYMENT_STATUSES,
  BILL_STATUSES,
  BILL_TYPES,
  type BillAmountMode,
  type BillFrequency,
  type BillPaymentStatus,
  type BillStatus,
  type BillType,
} from '@/constants/bills';
import { CACHE_KEYS } from '@/constants/cache';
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
import { PAYMENT_METHODS, type PaymentMethod } from '@/constants/expenses';
import { IMPORT_LIMITS, type ImportEntityType, type TemplateType } from '@/constants/import-export';
import {
  INCOME_STATUSES,
  RECURRENCE_FREQUENCIES,
  type IncomeStatus,
  type RecurrenceFrequency,
} from '@/constants/income';
import { INSIGHTS_DATA_SOURCES } from '@/constants/insights';
import {
  ASSET_TYPES,
  COMPOUNDING_FREQUENCIES,
  INVESTMENT_TRANSACTION_TYPES,
  SIP_FREQUENCIES,
  type AssetType,
  type CompoundingFrequency,
  type InvestmentTransactionType,
  type SipFrequency,
} from '@/constants/investments';
import {
  LOAN_EMI_FREQUENCIES,
  LOAN_INTEREST_TYPES,
  LOAN_PAYMENT_TYPES,
  LOAN_STATUSES,
  type LoanEmiFrequency,
  type LoanInterestType,
  type LoanPaymentType,
  type LoanStatus,
} from '@/constants/loans';
import {
  LIABILITY_TYPES,
  PHYSICAL_ASSET_TYPES,
  SNAPSHOT_SOURCES,
  VALUATION_SOURCES,
  type LiabilityType,
  type PhysicalAssetType,
  type SnapshotSource,
  type ValuationSource,
} from '@/constants/networth';
import { ROUTES } from '@/constants/routes';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { fromMinor } from '@/lib/money';
import { connectToDatabase, sanitizeMongoInput, withTransaction } from '@/lib/mongoose';
import { bumpCacheVersion, cacheDelete } from '@/lib/redis';
import { AccountModel, BalanceAdjustmentModel, TransferModel } from '@/modules/accounts/model';
import { auditService } from '@/modules/activity/service';
import { GoalModel } from '@/modules/advisor/model';
import { BillModel, BillPaymentModel } from '@/modules/bills/model';
import { CategoryModel, TagModel } from '@/modules/categories/model';
import { normalizeMerchantKey } from '@/modules/expenses/calculations';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { GroupExpenseModel, GroupModel, GroupSettlementModel } from '@/modules/groups/model';
import { computeNextRecurrenceDate } from '@/modules/income/calculations';
import { IncomeModel } from '@/modules/income/model';
import { advanceSipDate } from '@/modules/investments/calculations';
import {
  HoldingModel,
  InvestmentTransactionModel,
  WatchlistModel,
} from '@/modules/investments/model';
import { calculateEmiMinor } from '@/modules/loans/calculations';
import { LoanModel, LoanPaymentModel } from '@/modules/loans/model';
import { AssetModel, LiabilityModel, NetWorthSnapshotModel } from '@/modules/networth/model';
import { NotificationService } from '@/modules/notifications/service';
import { createCsvReadableStream } from './csv';
import {
  generateErrorReportBuffer,
  generateExportWorkbookBuffer,
  generateTemplateWorkbookBuffer,
  parseUploadedSpreadsheet,
  type ExportSheetData,
} from './excel';
import { jsonValueToString, parseUploadedJson } from './json';
import {
  buildDuplicateKey,
  normalizeAccountType,
  normalizeAssetType,
  normalizeCategoryType,
  normalizeIncomeStatus,
  normalizeLoanDirection,
  normalizeLoanInterestType,
  normalizeLoanStatus,
  normalizeLookupKey,
  normalizePaymentMethod,
  parseFlexibleDate,
  parseMoneyToMinor,
  validateImportRows,
} from './mapper';
import type { ImportJobDocument, ImportRecordCollection, ImportedRecordRef } from './model';
import { importJobRepository } from './repository';
import type {
  CommitImportInput,
  CommitImportResponseDTO,
  ErrorReportRequestInput,
  ExportQueryInput,
  ImportJobDTO,
  JsonBackupEnvelope,
  ListImportJobsQuery,
  ParseImportResponseDTO,
  RestoreBackupRequestInput,
  RestoreBackupResponseDTO,
  UnknownResolution,
  ValidateImportInput,
  ValidateImportResponseDTO,
  normalizedAccountRowSchema,
  normalizedBudgetRowSchema,
  normalizedCategoryRowSchema,
  normalizedExpenseRowSchema,
  normalizedIncomeRowSchema,
  normalizedInvestmentRowSchema,
  normalizedLoanRowSchema,
} from './schema';

type NormalizedIncomeRow = z.infer<typeof normalizedIncomeRowSchema>;
type NormalizedExpenseRow = z.infer<typeof normalizedExpenseRowSchema>;
type NormalizedAccountRow = z.infer<typeof normalizedAccountRowSchema>;
type NormalizedCategoryRow = z.infer<typeof normalizedCategoryRowSchema>;
type NormalizedBudgetRow = z.infer<typeof normalizedBudgetRowSchema>;
type NormalizedLoanRow = z.infer<typeof normalizedLoanRowSchema>;
type NormalizedInvestmentRow = z.infer<typeof normalizedInvestmentRowSchema>;

function safeInt(raw: unknown, fallback = 0): number {
  const num = Number(raw);
  return Number.isFinite(num) ? Math.trunc(num) : fallback;
}

function safeNumber(raw: unknown, fallback = 0): number {
  const num = Number(raw);
  return Number.isFinite(num) ? num : fallback;
}

function safeDate(raw: unknown, fallback: Date = new Date()): Date {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  const text = jsonValueToString(raw);
  if (text) {
    const parsedIso = parseFlexibleDate(text);
    if (parsedIso) {
      const d = new Date(`${parsedIso}T00:00:00.000Z`);
      if (!Number.isNaN(d.getTime())) return d;
    }
    const direct = new Date(text);
    if (!Number.isNaN(direct.getTime())) return direct;
  }
  return fallback;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function buildRecurrenceRulePayload(
  rawRule: unknown,
  fallbackStart: Date,
): {
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: Date;
  endDate: Date | null;
  nextRunAt: Date | null;
} | null {
  if (!isPlainObject(rawRule)) return null;
  const frequency = pickEnum<RecurrenceFrequency>(
    rawRule.frequency,
    RECURRENCE_FREQUENCIES,
    'monthly',
  );
  const interval = Math.min(365, Math.max(1, safeInt(rawRule.interval, 1)));
  const startDate = rawRule.startDate ? safeDate(rawRule.startDate, fallbackStart) : fallbackStart;
  const endDate = rawRule.endDate ? safeDate(rawRule.endDate) : null;
  let nextRunAt: Date | null = rawRule.nextRunAt
    ? safeDate(rawRule.nextRunAt)
    : computeNextRecurrenceDate(startDate, frequency, interval);
  if (endDate && nextRunAt && nextRunAt.getTime() > endDate.getTime()) {
    nextRunAt = null;
  }
  return {
    frequency,
    interval,
    startDate,
    endDate,
    nextRunAt,
  };
}

function isDuplicateKeyError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const rec = error as { code?: unknown; message?: unknown };
  return rec.code === 11000 || (typeof rec.message === 'string' && rec.message.includes('E11000'));
}

/**
 * Bulk-upserts unique tags extracted from imported income/expense rows so tag
 * autocomplete, filters, and tag management screens are populated automatically.
 */
async function upsertImportedTags(
  userId: string,
  tags: Iterable<string>,
  session?: ClientSession,
): Promise<void> {
  const unique = new Map<string, string>();
  for (const raw of tags) {
    const clean = raw.trim().slice(0, 32);
    if (!clean) continue;
    const norm = normalizeLookupKey(clean);
    if (!unique.has(norm)) {
      unique.set(norm, clean);
    }
  }
  if (unique.size === 0) return;

  const ops = Array.from(unique.entries()).map(([normalizedName, name]) => ({
    updateOne: {
      filter: { userId, normalizedName, deletedAt: null },
      update: {
        $setOnInsert: {
          userId,
          name,
          normalizedName,
          color: 'sky' as const,
          deletedAt: null,
        },
      },
      upsert: true,
    },
  }));

  try {
    await TagModel.bulkWrite(ops, { ordered: false, session });
  } catch (err) {
    if (!isDuplicateKeyError(err)) {
      logger.warn('Failed to upsert imported tags (non-fatal)', { error: err });
    }
  }
}

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function isTransactionUnsupportedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('Transaction numbers are only allowed on a replica set') ||
    message.includes('Transaction is not supported')
  );
}

async function runAtomic<T>(work: (session?: ClientSession) => Promise<T>): Promise<T> {
  try {
    return await withTransaction((session) => work(session));
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      logger.warn('MongoDB standalone instance detected; executing import operation sequentially');
      return work(undefined);
    }
    throw error;
  }
}

function getMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function invalidateAllUserFinancialCaches(
  userId: string,
  dates: readonly Date[] = [],
  accountIds: readonly string[] = [],
): Promise<void> {
  const monthKeys = new Set<string>([getMonthKey(new Date())]);
  for (const d of dates) {
    if (!Number.isNaN(d.getTime())) {
      monthKeys.add(getMonthKey(d));
    }
  }

  const keys: string[] = [
    CACHE_KEYS.DASHBOARD_SUMMARY(userId),
    CACHE_KEYS.ACCOUNT_BALANCES(userId),
    CACHE_KEYS.TAGS_LIST(userId),
    CACHE_KEYS.GROUPS_LIST(userId),
    CACHE_KEYS.LOANS_SUMMARY(userId),
    CACHE_KEYS.LOANS_PEOPLE(userId),
    CACHE_KEYS.INVESTMENTS_PORTFOLIO(userId),
    CACHE_KEYS.AI_INSIGHTS_LIST(userId),
    CACHE_KEYS.BILLS_SUMMARY(userId),
  ];

  for (const accountId of new Set(accountIds)) {
    if (accountId) {
      keys.push(CACHE_KEYS.ACCOUNT_DETAIL(userId, accountId));
    }
  }

  for (const mk of monthKeys) {
    keys.push(
      CACHE_KEYS.INCOME_SUMMARY(userId, mk),
      CACHE_KEYS.EXPENSE_SUMMARY(userId, mk),
      CACHE_KEYS.BUDGETS_OVERVIEW(userId, mk),
      CACHE_KEYS.CATEGORY_TREE(userId, mk),
    );
  }

  await Promise.all([
    cacheDelete(...keys),
    bumpCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId)),
    ...INSIGHTS_DATA_SOURCES.map((source) =>
      bumpCacheVersion(CACHE_KEYS.INSIGHTS_SOURCE_VERSION(userId, source)),
    ),
  ]);
}

function toImportJobDTO(doc: ImportJobDocument): ImportJobDTO {
  return {
    id: String(doc._id),
    fileName: doc.fileName,
    fileType: doc.fileType,
    targetType: doc.targetType,
    status: doc.status,
    counts: {
      total: doc.counts.total,
      imported: doc.counts.imported,
      overwritten: doc.counts.overwritten ?? 0,
      skipped: doc.counts.skipped,
      failed: doc.counts.failed,
    },
    recordCount: doc.importedRecords?.length ?? 0,
    createdAccountsCount: doc.createdAccountIds?.length ?? 0,
    createdCategoriesCount: doc.createdCategoryIds?.length ?? 0,
    canUndo:
      doc.status !== 'undone' &&
      ((doc.importedRecords?.length ?? 0) > 0 ||
        (doc.createdAccountIds?.length ?? 0) > 0 ||
        (doc.createdCategoryIds?.length ?? 0) > 0),
    undoneAt: doc.undoneAt ? new Date(doc.undoneAt).toISOString() : null,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

function isoDateOnly(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function sanitizeFileSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) || 'export';
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export interface ExportResultPayload {
  filename: string;
  contentType: string;
  body: Buffer | ReadableStream<Uint8Array>;
}

class ImportExportService {
  /**
   * Builds a user-tailored .xlsx template workbook with dropdown validations
   * populated directly from the user's accounts and categories.
   */
  async generateTemplate(
    userId: string,
    type: TemplateType,
    defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<{ buffer: Buffer; filename: string }> {
    await connectToDatabase();

    const [accounts, categories] = await Promise.all([
      AccountModel.find({ userId, deletedAt: null, isArchived: false })
        .select('name')
        .sort({ sortOrder: 1, name: 1 })
        .lean()
        .exec(),
      CategoryModel.find({ userId, deletedAt: null, isArchived: false })
        .select('name type')
        .sort({ sortOrder: 1, name: 1 })
        .lean()
        .exec(),
    ]);

    const buffer = await generateTemplateWorkbookBuffer(type, {
      accounts: accounts.map((a) => a.name),
      incomeCategories: categories.filter((c) => c.type === 'income').map((c) => c.name),
      expenseCategories: categories.filter((c) => c.type === 'expense').map((c) => c.name),
      defaultCurrency,
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return {
      buffer,
      filename: `finflow-template-${sanitizeFileSegment(type)}-${stamp}.xlsx`,
    };
  }

  /**
   * Parses an uploaded .xlsx, .csv, or .json file buffer on the server and returns
   * auto-detected column mappings and raw rows.
   */
  async parseFile(
    buffer: Buffer,
    fileName: string,
    targetType: ImportEntityType,
    sheetName?: string,
    defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<ParseImportResponseDTO> {
    if (fileName.trim().toLowerCase().endsWith('.json')) {
      return parseUploadedJson(buffer, fileName, targetType, sheetName, defaultCurrency);
    }
    return parseUploadedSpreadsheet(buffer, fileName, targetType, sheetName);
  }

  /**
   * Validates mapped rows with Zod, checks existing workspace accounts & categories,
   * and flags duplicates against persisted records.
   */
  async validateImport(
    userId: string,
    input: ValidateImportInput,
    defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<ValidateImportResponseDTO> {
    await connectToDatabase();
    const { accounts, categories, knownAccountsByKey, knownCategoriesByKey, existingDuplicateIds } =
      await this.loadWorkspaceLookupsAndDuplicates(userId, input.targetType);

    const result = validateImportRows(
      input.targetType,
      input.rows,
      input.mapping,
      input.skippedRowNumbers,
      {
        defaultCurrency,
        knownAccountsByKey,
        knownCategoriesByKey,
        existingDuplicateIds,
      },
    );

    return {
      targetType: input.targetType,
      summary: result.summary,
      rows: result.rows,
      unknownAccounts: result.unknownAccounts,
      unknownCategories: result.unknownCategories,
      existingAccounts: accounts.map((a) => ({
        id: String(a._id),
        name: a.name,
        type: a.type,
        currency: a.currency,
      })),
      existingCategories: categories.map((c) => ({
        id: String(c._id),
        name: c.name,
        type: c.type,
      })),
    };
  }

  /**
   * Commits validated import rows in batches inside an atomic MongoDB transaction,
   * creating/mapping unknown accounts & categories, updating account balances,
   * recording an undoable ImportJob, and invalidating Redis caches.
   */
  async commitImport(
    userId: string,
    rawInput: CommitImportInput,
    defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<CommitImportResponseDTO> {
    await connectToDatabase();
    const input = sanitizeMongoInput(rawInput);

    const { knownAccountsByKey, knownCategoriesByKey, existingDuplicateIds } =
      await this.loadWorkspaceLookupsAndDuplicates(userId, input.targetType);

    const validation = validateImportRows(
      input.targetType,
      input.rows,
      input.mapping,
      input.skippedRowNumbers,
      {
        defaultCurrency,
        knownAccountsByKey,
        knownCategoriesByKey,
        existingDuplicateIds,
      },
    );

    const accountResMap = new Map<string, UnknownResolution>();
    for (const res of input.accountResolutions) {
      accountResMap.set(normalizeLookupKey(res.name), res);
    }

    const categoryResMap = new Map<string, UnknownResolution>();
    for (const res of input.categoryResolutions) {
      categoryResMap.set(normalizeLookupKey(res.name), res);
    }

    const failedRows: CommitImportResponseDTO['failedRows'] = [];
    const importedRecords: ImportedRecordRef[] = [];
    const createdAccountIds: string[] = [];
    const createdCategoryIds: string[] = [];
    const affectedDates: Date[] = [];
    const affectedAccountIds = new Set<string>();
    const importedTags = new Set<string>();

    let importedCount = 0;
    let overwrittenCount = 0;
    let skippedCount = validation.summary.skippedCount;
    let failedCount = 0;

    // Collect pre-validation error rows first
    const actionableRows = validation.rows.filter((row) => {
      if (row.status === 'skipped') return false;
      if (row.status === 'error' || !row.normalized) {
        failedCount += 1;
        failedRows.push({
          rowNumber: row.rowNumber,
          cells: row.cells,
          errors: row.issues
            .filter((i) => i.severity === 'error')
            .map((i) => ({ column: i.column, message: i.message })),
        });
        return false;
      }
      return true;
    });

    const batches = chunkArray(actionableRows, IMPORT_LIMITS.COMMIT_BATCH_SIZE);

    const jobDoc = await runAtomic(async (session) => {
      // Mutable lookup maps inside transaction so newly created accounts/categories are reused
      const accountIdByKey = new Map<string, string>();
      for (const [k, acc] of knownAccountsByKey.entries()) {
        accountIdByKey.set(k, acc.id);
      }

      const categoryIdByKey = new Map<string, string>();
      for (const [k, cat] of knownCategoriesByKey.entries()) {
        categoryIdByKey.set(k, cat.id);
      }

      // Pre-create any unknown accounts marked with action === 'create'
      for (const res of input.accountResolutions) {
        const key = normalizeLookupKey(res.name);
        if (res.action === 'map' && res.targetId) {
          const exists = await AccountModel.findOne({
            _id: res.targetId,
            userId,
            deletedAt: null,
          })
            .session(session ?? null)
            .lean()
            .exec();
          if (exists) {
            accountIdByKey.set(key, String(exists._id));
          }
        } else if (res.action === 'create' && !accountIdByKey.has(key)) {
          try {
            const [created] = await AccountModel.create(
              [
                {
                  userId,
                  name: res.name.trim().slice(0, 60),
                  type: 'bank',
                  currency: defaultCurrency,
                  openingBalance: 0,
                  currentBalance: 0,
                  color: 'sky',
                  icon: 'landmark',
                  isDefault: false,
                  isArchived: false,
                },
              ],
              { session },
            );
            const createdId = String(created._id);
            accountIdByKey.set(key, createdId);
            createdAccountIds.push(createdId);
          } catch (error) {
            if (isDuplicateKeyError(error)) {
              const existing = await AccountModel.findOne({
                userId,
                name: res.name.trim(),
                deletedAt: null,
              })
                .session(session ?? null)
                .lean()
                .exec();
              if (existing) accountIdByKey.set(key, String(existing._id));
            } else {
              throw error;
            }
          }
        }
      }

      // Pre-create any unknown categories marked with action === 'create'
      const catTypeForImport: 'income' | 'expense' =
        input.targetType === 'income' ? 'income' : 'expense';
      for (const res of input.categoryResolutions) {
        const normName = normalizeLookupKey(res.name);
        const compKey = `${catTypeForImport}:${normName}`;
        if (res.action === 'map' && res.targetId) {
          const exists = await CategoryModel.findOne({
            _id: res.targetId,
            userId,
            deletedAt: null,
          })
            .session(session ?? null)
            .lean()
            .exec();
          if (exists) {
            categoryIdByKey.set(compKey, String(exists._id));
          }
        } else if (res.action === 'create' && !categoryIdByKey.has(compKey)) {
          try {
            const [created] = await CategoryModel.create(
              [
                {
                  userId,
                  name: res.name.trim().slice(0, 48),
                  normalizedName: normName,
                  type: catTypeForImport,
                  icon: 'folder',
                  color: catTypeForImport === 'income' ? 'emerald' : 'sky',
                  isDefault: false,
                  isArchived: false,
                },
              ],
              { session },
            );
            const createdId = String(created._id);
            categoryIdByKey.set(compKey, createdId);
            createdCategoryIds.push(createdId);
          } catch (error) {
            if (isDuplicateKeyError(error)) {
              const existing = await CategoryModel.findOne({
                userId,
                type: catTypeForImport,
                normalizedName: normName,
                deletedAt: null,
              })
                .session(session ?? null)
                .lean()
                .exec();
              if (existing) categoryIdByKey.set(compKey, String(existing._id));
            } else {
              throw error;
            }
          }
        }
      }

      const createdAccountIdSet = new Set<string>(createdAccountIds);
      const createdCategoryIdSet = new Set<string>(createdCategoryIds);

      const ensureAccountId = async (rawName: string): Promise<string | null> => {
        const clean = rawName.trim();
        if (!clean) return null;
        const key = normalizeLookupKey(clean);
        const existing = accountIdByKey.get(key);
        if (existing) return existing;
        const res = accountResMap.get(key);
        if (res?.action === 'skip') return null;
        try {
          const [created] = await AccountModel.create(
            [
              {
                userId,
                name: clean.slice(0, 60),
                type: 'bank',
                currency: defaultCurrency,
                openingBalance: 0,
                currentBalance: 0,
                color: 'sky',
                icon: 'landmark',
                isDefault: false,
                isArchived: false,
              },
            ],
            { session },
          );
          const id = String(created._id);
          accountIdByKey.set(key, id);
          createdAccountIds.push(id);
          createdAccountIdSet.add(id);
          return id;
        } catch (error) {
          if (isDuplicateKeyError(error)) {
            const doc = await AccountModel.findOne({ userId, name: clean, deletedAt: null })
              .session(session ?? null)
              .lean()
              .exec();
            if (doc) {
              const id = String(doc._id);
              accountIdByKey.set(key, id);
              return id;
            }
          }
          return null;
        }
      };

      const ensureCategoryId = async (
        rawName: string,
        type: 'income' | 'expense',
        parentId: string | null = null,
      ): Promise<string | null> => {
        const clean = rawName.trim();
        if (!clean) return null;
        const normName = normalizeLookupKey(clean);
        const compKey = `${type}:${normName}`;
        const existing = categoryIdByKey.get(compKey);
        if (existing) return existing;
        const res = categoryResMap.get(normName);
        if (res?.action === 'skip') return null;
        try {
          const [created] = await CategoryModel.create(
            [
              {
                userId,
                name: clean.slice(0, 48),
                normalizedName: normName,
                type,
                icon: 'folder',
                color: type === 'income' ? 'emerald' : 'sky',
                parentId,
                isDefault: false,
                isArchived: false,
              },
            ],
            { session },
          );
          const id = String(created._id);
          categoryIdByKey.set(compKey, id);
          createdCategoryIds.push(id);
          createdCategoryIdSet.add(id);
          return id;
        } catch (error) {
          if (isDuplicateKeyError(error)) {
            const doc = await CategoryModel.findOne({
              userId,
              type,
              normalizedName: normName,
              deletedAt: null,
            })
              .session(session ?? null)
              .lean()
              .exec();
            if (doc) {
              const id = String(doc._id);
              categoryIdByKey.set(compKey, id);
              return id;
            }
          }
          return null;
        }
      };

      const syncBudgetForCategory = async (
        categoryId: string,
        budgetMinor: number,
      ): Promise<void> => {
        if (budgetMinor <= 0) return;
        const existingBudget = await BudgetModel.findOne({
          userId,
          categoryId,
          period: 'monthly',
          deletedAt: null,
        })
          .session(session ?? null)
          .lean()
          .exec();
        if (existingBudget) {
          await BudgetModel.updateOne(
            { _id: existingBudget._id, userId },
            { $set: { amount: budgetMinor } },
            { session },
          ).exec();
          return;
        }
        const [createdBudget] = await BudgetModel.create(
          [
            {
              userId,
              categoryId,
              period: 'monthly',
              amount: budgetMinor,
              alertThreshold: 80,
              thresholdAlertSentMonth: null,
              exceededAlertSentMonth: null,
            },
          ],
          { session },
        );
        importedRecords.push({
          collection: 'budgets',
          recordId: String(createdBudget._id),
          accountId: null,
          balanceDeltaMinor: 0,
        });
      };

      const balanceDeltas = new Map<string, number>();
      let nextAccountSortOrder =
        input.targetType === 'accounts'
          ? (await AccountModel.countDocuments({ userId, deletedAt: null })
              .session(session ?? null)
              .exec()) + 1
          : 1;
      let nextCategorySortOrder =
        input.targetType === 'categories'
          ? (await CategoryModel.countDocuments({ userId, deletedAt: null })
              .session(session ?? null)
              .exec()) + 1
          : 1;

      for (const batch of batches) {
        for (const row of batch) {
          const norm = row.normalized!;

          // Duplicate strategy handling
          if (row.isDuplicate && input.duplicateStrategy === 'skip') {
            skippedCount += 1;
            continue;
          }

          try {
            if (input.targetType === 'income') {
              const accKey = normalizeLookupKey(String(norm.accountName));
              const accRes = accountResMap.get(accKey);
              const catRes = categoryResMap.get(normalizeLookupKey(String(norm.categoryName)));

              if (accRes?.action === 'skip' || catRes?.action === 'skip') {
                skippedCount += 1;
                continue;
              }

              const accountId = await ensureAccountId(String(norm.accountName));
              const categoryId = await ensureCategoryId(String(norm.categoryName), 'income');
              if (!accountId || !categoryId) {
                failedCount += 1;
                failedRows.push({
                  rowNumber: row.rowNumber,
                  cells: row.cells,
                  errors: [
                    ...(!accountId
                      ? [
                          {
                            column: 'Account',
                            message: `Unresolved account "${String(norm.accountName)}"`,
                          },
                        ]
                      : []),
                    ...(!categoryId
                      ? [
                          {
                            column: 'Category',
                            message: `Unresolved category "${String(norm.categoryName)}"`,
                          },
                        ]
                      : []),
                  ],
                });
                continue;
              }

              const inc = norm as unknown as NormalizedIncomeRow;
              const dateObj = safeDate(`${String(inc.date)}T00:00:00.000Z`);
              affectedDates.push(dateObj);
              const amountMinor = Math.abs(safeInt(inc.amountMinor));
              const status: IncomeStatus = pickEnum<IncomeStatus>(
                inc.status,
                INCOME_STATUSES,
                'received',
              );
              const appliedDelta = status === 'received' ? amountMinor : 0;

              if (
                row.isDuplicate &&
                input.duplicateStrategy === 'overwrite' &&
                row.duplicateMatchId
              ) {
                const existing = await IncomeModel.findOne({
                  _id: row.duplicateMatchId,
                  userId,
                  deletedAt: null,
                })
                  .session(session ?? null)
                  .lean()
                  .exec();

                if (existing) {
                  const prevDelta = existing.status === 'received' ? existing.amount : 0;
                  if (prevDelta > 0) {
                    balanceDeltas.set(
                      existing.accountId,
                      (balanceDeltas.get(existing.accountId) ?? 0) - prevDelta,
                    );
                    affectedAccountIds.add(existing.accountId);
                  }
                  await IncomeModel.updateOne(
                    { _id: existing._id, userId },
                    {
                      $set: {
                        accountId,
                        categoryId,
                        amount: amountMinor,
                        currency: inc.currency,
                        date: dateObj,
                        title: inc.title,
                        status,
                        tags: inc.tags,
                        notes: inc.notes,
                        isRecurring: Boolean(inc.isRecurring),
                        recurrenceRule: inc.isRecurring
                          ? buildRecurrenceRulePayload(
                              {
                                frequency: inc.recurrenceFrequency ?? 'monthly',
                                interval: 1,
                                startDate: dateObj,
                              },
                              dateObj,
                            )
                          : null,
                      },
                    },
                    { session },
                  ).exec();
                  affectedAccountIds.add(accountId);
                  if (appliedDelta > 0) {
                    balanceDeltas.set(
                      accountId,
                      (balanceDeltas.get(accountId) ?? 0) + appliedDelta,
                    );
                  }
                  for (const tag of inc.tags ?? []) importedTags.add(tag);
                  overwrittenCount += 1;
                  continue;
                }
              }

              const [created] = await IncomeModel.create(
                [
                  {
                    userId,
                    accountId,
                    categoryId,
                    amount: amountMinor,
                    currency: inc.currency,
                    date: dateObj,
                    title: inc.title,
                    status,
                    tags: inc.tags,
                    notes: inc.notes,
                    attachments: [],
                    isRecurring: Boolean(inc.isRecurring),
                    recurrenceRule: inc.isRecurring
                      ? buildRecurrenceRulePayload(
                          {
                            frequency: inc.recurrenceFrequency ?? 'monthly',
                            interval: 1,
                            startDate: dateObj,
                          },
                          dateObj,
                        )
                      : null,
                  },
                ],
                { session },
              );

              affectedAccountIds.add(accountId);
              if (appliedDelta !== 0) {
                balanceDeltas.set(accountId, (balanceDeltas.get(accountId) ?? 0) + appliedDelta);
              }
              for (const tag of inc.tags ?? []) importedTags.add(tag);
              importedRecords.push({
                collection: 'incomes',
                recordId: String(created._id),
                accountId,
                balanceDeltaMinor: appliedDelta,
              });
              importedCount += 1;
            } else if (input.targetType === 'expenses') {
              const accKey = normalizeLookupKey(String(norm.accountName));
              const accRes = accountResMap.get(accKey);
              const catRes = categoryResMap.get(normalizeLookupKey(String(norm.categoryName)));

              if (accRes?.action === 'skip' || catRes?.action === 'skip') {
                skippedCount += 1;
                continue;
              }

              const accountId = await ensureAccountId(String(norm.accountName));
              const categoryId = await ensureCategoryId(String(norm.categoryName), 'expense');
              if (!accountId || !categoryId) {
                failedCount += 1;
                failedRows.push({
                  rowNumber: row.rowNumber,
                  cells: row.cells,
                  errors: [
                    ...(!accountId
                      ? [
                          {
                            column: 'Account',
                            message: `Unresolved account "${String(norm.accountName)}"`,
                          },
                        ]
                      : []),
                    ...(!categoryId
                      ? [
                          {
                            column: 'Category',
                            message: `Unresolved category "${String(norm.categoryName)}"`,
                          },
                        ]
                      : []),
                  ],
                });
                continue;
              }

              const dateObj = safeDate(`${String(norm.date)}T00:00:00.000Z`);
              affectedDates.push(dateObj);
              const amountMinor = Math.abs(safeInt(norm.amountMinor));
              const appliedDelta = -amountMinor;
              const merchant = String(norm.merchant);

              const exp = norm as unknown as NormalizedExpenseRow;
              const subCategoryId = exp.subCategoryName
                ? await ensureCategoryId(exp.subCategoryName, 'expense', categoryId)
                : null;
              const expenseRecurrence = exp.isRecurring
                ? buildRecurrenceRulePayload(
                    {
                      frequency: exp.recurrenceFrequency ?? 'monthly',
                      interval: 1,
                      startDate: dateObj,
                    },
                    dateObj,
                  )
                : null;

              if (
                row.isDuplicate &&
                input.duplicateStrategy === 'overwrite' &&
                row.duplicateMatchId
              ) {
                const existing = await ExpenseModel.findOne({
                  _id: row.duplicateMatchId,
                  userId,
                  deletedAt: null,
                })
                  .session(session ?? null)
                  .lean()
                  .exec();

                if (existing) {
                  balanceDeltas.set(
                    existing.accountId,
                    (balanceDeltas.get(existing.accountId) ?? 0) + existing.amount,
                  );
                  affectedAccountIds.add(existing.accountId);
                  await ExpenseModel.updateOne(
                    { _id: existing._id, userId },
                    {
                      $set: {
                        accountId,
                        categoryId,
                        subCategoryId,
                        amount: amountMinor,
                        currency: norm.currency,
                        date: dateObj,
                        merchant,
                        normalizedMerchant: normalizeMerchantKey(merchant),
                        paymentMethod: norm.paymentMethod,
                        tags: norm.tags,
                        notes: norm.notes,
                        isRecurring: Boolean(exp.isRecurring),
                        recurrenceRule: expenseRecurrence,
                      },
                    },
                    { session },
                  ).exec();
                  affectedAccountIds.add(accountId);
                  balanceDeltas.set(accountId, (balanceDeltas.get(accountId) ?? 0) + appliedDelta);
                  for (const tag of exp.tags ?? []) importedTags.add(tag);
                  overwrittenCount += 1;
                  continue;
                }
              }

              const [created] = await ExpenseModel.create(
                [
                  {
                    userId,
                    accountId,
                    categoryId,
                    subCategoryId,
                    amount: amountMinor,
                    currency: exp.currency,
                    date: dateObj,
                    merchant,
                    normalizedMerchant: normalizeMerchantKey(merchant),
                    paymentMethod: exp.paymentMethod,
                    tags: exp.tags,
                    notes: exp.notes,
                    attachments: [],
                    isRecurring: Boolean(exp.isRecurring),
                    recurrenceRule: expenseRecurrence,
                    isSplit: false,
                    groupExpenseId: null,
                  },
                ],
                { session },
              );

              affectedAccountIds.add(accountId);
              balanceDeltas.set(accountId, (balanceDeltas.get(accountId) ?? 0) + appliedDelta);
              for (const tag of exp.tags ?? []) importedTags.add(tag);
              importedRecords.push({
                collection: 'expenses',
                recordId: String(created._id),
                accountId,
                balanceDeltaMinor: appliedDelta,
              });
              importedCount += 1;
            } else if (input.targetType === 'accounts') {
              const acc = norm as unknown as NormalizedAccountRow;
              const isCard = acc.type === 'credit_card';
              const nextBalanceMinor = safeInt(acc.openingBalanceMinor);
              if (
                row.isDuplicate &&
                input.duplicateStrategy === 'overwrite' &&
                row.duplicateMatchId
              ) {
                const existingAcc = await AccountModel.findOne({
                  _id: row.duplicateMatchId,
                  userId,
                  deletedAt: null,
                })
                  .session(session ?? null)
                  .lean()
                  .exec();

                await AccountModel.updateOne(
                  { _id: row.duplicateMatchId, userId, deletedAt: null },
                  {
                    $set: {
                      name: acc.name,
                      type: acc.type,
                      currency: acc.currency,
                      openingBalance: nextBalanceMinor,
                      currentBalance: nextBalanceMinor,
                      minimumBalance: isCard
                        ? null
                        : acc.minimumBalanceMinor !== null
                          ? safeInt(acc.minimumBalanceMinor)
                          : null,
                      bankName: acc.bankName,
                      last4: acc.last4,
                      creditLimit:
                        isCard && acc.creditLimitMinor !== null
                          ? safeInt(acc.creditLimitMinor)
                          : null,
                      billingDay: isCard ? acc.billingDay : null,
                      dueDay: isCard ? acc.dueDay : null,
                      isArchived: Boolean(acc.isArchived),
                    },
                  },
                  { session },
                ).exec();
                affectedAccountIds.add(String(row.duplicateMatchId));
                if (existingAcc && existingAcc.currentBalance !== nextBalanceMinor) {
                  const [adjDoc] = await BalanceAdjustmentModel.create(
                    [
                      {
                        userId,
                        accountId: String(existingAcc._id),
                        previousBalanceMinor: existingAcc.currentBalance,
                        newBalanceMinor: nextBalanceMinor,
                        deltaMinor: nextBalanceMinor - existingAcc.currentBalance,
                        reason: `Import overwrite: ${input.fileName}`.slice(0, 240),
                        performedAt: new Date(),
                      },
                    ],
                    { session },
                  );
                  importedRecords.push({
                    collection: 'balance_adjustments',
                    recordId: String(adjDoc._id),
                    accountId: null,
                    balanceDeltaMinor: 0,
                  });
                }
                overwrittenCount += 1;
                continue;
              }

              const [created] = await AccountModel.create(
                [
                  {
                    userId,
                    name: acc.name,
                    type: acc.type,
                    currency: acc.currency,
                    openingBalance: nextBalanceMinor,
                    currentBalance: nextBalanceMinor,
                    minimumBalance: isCard
                      ? null
                      : acc.minimumBalanceMinor !== null
                        ? safeInt(acc.minimumBalanceMinor)
                        : null,
                    bankName: acc.bankName,
                    last4: acc.last4,
                    creditLimit:
                      isCard && acc.creditLimitMinor !== null
                        ? safeInt(acc.creditLimitMinor)
                        : null,
                    billingDay: isCard ? acc.billingDay : null,
                    dueDay: isCard ? acc.dueDay : null,
                    color: isCard ? 'rose' : acc.type === 'cash' ? 'teal' : 'sky',
                    icon: isCard
                      ? 'credit-card'
                      : acc.type === 'cash'
                        ? 'wallet'
                        : acc.type === 'savings'
                          ? 'piggy-bank'
                          : 'landmark',
                    sortOrder: nextAccountSortOrder++,
                    isDefault: false,
                    isArchived: Boolean(acc.isArchived),
                  },
                ],
                { session },
              );
              const createdAccId = String(created._id);
              accountIdByKey.set(normalizeLookupKey(acc.name), createdAccId);
              affectedAccountIds.add(createdAccId);
              importedRecords.push({
                collection: 'accounts',
                recordId: createdAccId,
                accountId: null,
                balanceDeltaMinor: 0,
              });
              importedCount += 1;
            } else if (input.targetType === 'categories') {
              const cat = norm as unknown as NormalizedCategoryRow;
              const normName = normalizeLookupKey(cat.name);
              const parentId =
                cat.parentCategoryName && normalizeLookupKey(cat.parentCategoryName) !== normName
                  ? await ensureCategoryId(cat.parentCategoryName, cat.type)
                  : null;
              const budgetMinor = cat.budgetMinor !== null ? safeInt(cat.budgetMinor) : null;
              if (
                row.isDuplicate &&
                input.duplicateStrategy === 'overwrite' &&
                row.duplicateMatchId
              ) {
                await CategoryModel.updateOne(
                  { _id: row.duplicateMatchId, userId, deletedAt: null },
                  {
                    $set: {
                      name: cat.name,
                      normalizedName: normName,
                      budget: budgetMinor,
                      icon: cat.icon,
                      color: cat.color,
                      parentId,
                      isArchived: Boolean(cat.isArchived),
                    },
                  },
                  { session },
                ).exec();
                categoryIdByKey.set(`${cat.type}:${normName}`, String(row.duplicateMatchId));
                if (cat.type === 'expense' && budgetMinor !== null && budgetMinor > 0) {
                  await syncBudgetForCategory(String(row.duplicateMatchId), budgetMinor);
                }
                overwrittenCount += 1;
                continue;
              }

              if (row.isDuplicate && input.duplicateStrategy === 'import_anyway') {
                skippedCount += 1;
                continue;
              }

              // If an earlier row in this same file referenced this category as a parent,
              // ensureCategoryId auto-created a stub with default icon/color/budget.
              // Hydrate that stub instead of hitting E11000 and dropping the explicit row fields.
              const autoCreatedStubId = categoryIdByKey.get(`${cat.type}:${normName}`);
              if (autoCreatedStubId && createdCategoryIdSet.has(autoCreatedStubId)) {
                await CategoryModel.updateOne(
                  { _id: autoCreatedStubId, userId, deletedAt: null },
                  {
                    $set: {
                      name: cat.name,
                      normalizedName: normName,
                      budget: budgetMinor,
                      icon: cat.icon,
                      color: cat.color,
                      parentId: parentId === autoCreatedStubId ? null : parentId,
                      isArchived: Boolean(cat.isArchived),
                    },
                  },
                  { session },
                ).exec();
                if (cat.type === 'expense' && budgetMinor !== null && budgetMinor > 0) {
                  await syncBudgetForCategory(autoCreatedStubId, budgetMinor);
                }
                createdCategoryIdSet.delete(autoCreatedStubId);
                importedCount += 1;
                continue;
              }

              try {
                const [created] = await CategoryModel.create(
                  [
                    {
                      userId,
                      name: cat.name,
                      normalizedName: normName,
                      type: cat.type,
                      budget: budgetMinor,
                      icon: cat.icon,
                      color: cat.color,
                      parentId,
                      sortOrder: nextCategorySortOrder++,
                      isDefault: false,
                      isArchived: Boolean(cat.isArchived),
                    },
                  ],
                  { session },
                );
                const createdCatId = String(created._id);
                categoryIdByKey.set(`${cat.type}:${normName}`, createdCatId);
                if (cat.type === 'expense' && budgetMinor !== null && budgetMinor > 0) {
                  await syncBudgetForCategory(createdCatId, budgetMinor);
                }
                importedRecords.push({
                  collection: 'categories',
                  recordId: createdCatId,
                  accountId: null,
                  balanceDeltaMinor: 0,
                });
                importedCount += 1;
              } catch (catErr) {
                if (isDuplicateKeyError(catErr)) {
                  skippedCount += 1;
                } else {
                  throw catErr;
                }
              }
            } else if (input.targetType === 'budgets') {
              const bud = norm as unknown as NormalizedBudgetRow;
              let resolvedCatId: string | null = null;
              if (bud.categoryName) {
                const catRes = categoryResMap.get(normalizeLookupKey(bud.categoryName));
                if (catRes?.action === 'skip') {
                  skippedCount += 1;
                  continue;
                }
                resolvedCatId = await ensureCategoryId(bud.categoryName, 'expense');
              }

              const budgetAmountMinor = Math.abs(safeInt(bud.amountMinor));
              const existing = await BudgetModel.findOne({
                userId,
                categoryId: resolvedCatId,
                period: 'monthly',
                deletedAt: null,
              })
                .session(session ?? null)
                .lean()
                .exec();

              if (existing) {
                if (input.duplicateStrategy === 'skip') {
                  skippedCount += 1;
                  continue;
                }
                await BudgetModel.updateOne(
                  { _id: existing._id, userId },
                  {
                    $set: {
                      amount: budgetAmountMinor,
                      alertThreshold: Math.min(99, Math.max(50, safeInt(bud.alertThreshold, 80))),
                    },
                  },
                  { session },
                ).exec();
                if (resolvedCatId) {
                  await CategoryModel.updateOne(
                    { _id: resolvedCatId, userId, deletedAt: null },
                    { $set: { budget: budgetAmountMinor } },
                    { session },
                  ).exec();
                }
                overwrittenCount += 1;
                continue;
              }

              const [created] = await BudgetModel.create(
                [
                  {
                    userId,
                    categoryId: resolvedCatId,
                    period: 'monthly',
                    amount: budgetAmountMinor,
                    alertThreshold: Math.min(99, Math.max(50, safeInt(bud.alertThreshold, 80))),
                    thresholdAlertSentMonth: null,
                    exceededAlertSentMonth: null,
                  },
                ],
                { session },
              );
              if (resolvedCatId) {
                await CategoryModel.updateOne(
                  { _id: resolvedCatId, userId, deletedAt: null },
                  { $set: { budget: budgetAmountMinor } },
                  { session },
                ).exec();
              }
              importedRecords.push({
                collection: 'budgets',
                recordId: String(created._id),
                accountId: null,
                balanceDeltaMinor: 0,
              });
              importedCount += 1;
            } else if (input.targetType === 'loans') {
              const counterpartyName = String(norm.counterpartyName);
              const startDate = safeDate(`${jsonValueToString(norm.startDate)}T00:00:00.000Z`);
              const dueDate = norm.dueDate
                ? safeDate(`${jsonValueToString(norm.dueDate)}T00:00:00.000Z`)
                : null;
              affectedDates.push(startDate);

              const loanRow = norm as unknown as NormalizedLoanRow;
              const principalMinor = Math.abs(safeInt(loanRow.principalMinor));
              const interestRate =
                loanRow.interestType === 'none' ? 0 : safeNumber(loanRow.interestRate);
              const emiFrequency = loanRow.emiFrequency ?? 'monthly';
              const emiPayload =
                loanRow.totalInstallments !== null && loanRow.totalInstallments > 0
                  ? {
                      amount:
                        loanRow.emiAmountMinor !== null && loanRow.emiAmountMinor > 0
                          ? Math.abs(safeInt(loanRow.emiAmountMinor))
                          : calculateEmiMinor({
                              principalMinor,
                              annualRatePercent: interestRate,
                              totalInstallments: safeInt(loanRow.totalInstallments, 1),
                              frequency: emiFrequency,
                            }),
                      frequency: emiFrequency,
                      totalInstallments: safeInt(loanRow.totalInstallments, 1),
                    }
                  : null;

              if (
                row.isDuplicate &&
                input.duplicateStrategy === 'overwrite' &&
                row.duplicateMatchId
              ) {
                await LoanModel.updateOne(
                  { _id: row.duplicateMatchId, userId, deletedAt: null },
                  {
                    $set: {
                      direction: loanRow.direction,
                      counterparty: {
                        name: counterpartyName,
                        normalizedName: normalizeLookupKey(counterpartyName),
                        email: loanRow.counterpartyEmail,
                        phone: loanRow.counterpartyPhone,
                      },
                      principal: principalMinor,
                      currency: loanRow.currency,
                      interestType: loanRow.interestType,
                      interestRate,
                      startDate,
                      dueDate,
                      status: loanRow.status,
                      emi: emiPayload,
                      notifyCounterpartyOnOverdue: Boolean(loanRow.notifyCounterpartyOnOverdue),
                      notes: loanRow.notes,
                    },
                  },
                  { session },
                ).exec();
                overwrittenCount += 1;
                continue;
              }

              const [created] = await LoanModel.create(
                [
                  {
                    userId,
                    direction: loanRow.direction,
                    counterparty: {
                      name: counterpartyName,
                      normalizedName: normalizeLookupKey(counterpartyName),
                      email: loanRow.counterpartyEmail,
                      phone: loanRow.counterpartyPhone,
                    },
                    principal: principalMinor,
                    currency: loanRow.currency,
                    interestType: loanRow.interestType,
                    interestRate,
                    startDate,
                    dueDate,
                    status: loanRow.status,
                    emi: emiPayload,
                    notes: loanRow.notes,
                    attachments: [],
                    notifyCounterpartyOnOverdue: Boolean(loanRow.notifyCounterpartyOnOverdue),
                    lastOverdueNotifiedAt: null,
                  },
                ],
                { session },
              );
              importedRecords.push({
                collection: 'loans',
                recordId: String(created._id),
                accountId: null,
                balanceDeltaMinor: 0,
              });
              importedCount += 1;
            } else if (input.targetType === 'investments') {
              let linkedAccountId: string | null = null;
              if (norm.accountName) {
                const accountNameStr = jsonValueToString(norm.accountName);
                const accKey = normalizeLookupKey(accountNameStr);
                const accRes = accountResMap.get(accKey);
                if (accRes?.action === 'skip') {
                  skippedCount += 1;
                  continue;
                }
                linkedAccountId = await ensureAccountId(accountNameStr);
              }

              const inv = norm as unknown as NormalizedInvestmentRow;
              const qty = safeNumber(inv.quantity);
              const avgBuyPriceMinor = Math.abs(safeInt(inv.avgBuyPriceMinor));
              const initialTxDate = inv.startDate
                ? safeDate(`${inv.startDate}T00:00:00.000Z`)
                : new Date();
              if (linkedAccountId) {
                affectedAccountIds.add(linkedAccountId);
              }
              affectedDates.push(initialTxDate);
              const fixedReturnPayload =
                inv.annualRatePercent !== null
                  ? {
                      annualRatePercent: safeNumber(inv.annualRatePercent),
                      startDate: initialTxDate,
                      maturityDate: inv.maturityDate
                        ? safeDate(`${inv.maturityDate}T00:00:00.000Z`)
                        : null,
                      compoundingFrequency: inv.compoundingFrequency ?? 'quarterly',
                      monthlyInstallmentMinor:
                        inv.monthlyInstallmentMinor !== null
                          ? Math.abs(safeInt(inv.monthlyInstallmentMinor))
                          : null,
                    }
                  : null;
              const sipFrequency = inv.sipFrequency ?? 'monthly';
              const sipDayOfMonth = inv.sipDayOfMonth ?? 5;
              const sipSeedDate = new Date();
              sipSeedDate.setUTCDate(Math.min(28, Math.max(1, sipDayOfMonth)));
              const sipPayload =
                inv.sipAmountMinor !== null && inv.sipAmountMinor > 0
                  ? {
                      amountMinor: Math.abs(safeInt(inv.sipAmountMinor)),
                      frequency: sipFrequency,
                      dayOfMonth: sipDayOfMonth,
                      nextRunAt: advanceSipDate(sipSeedDate, sipFrequency, sipDayOfMonth),
                      active: Boolean(inv.sipActive),
                      autoPostAccountId: linkedAccountId,
                    }
                  : null;

              if (
                row.isDuplicate &&
                input.duplicateStrategy === 'overwrite' &&
                row.duplicateMatchId
              ) {
                await HoldingModel.updateOne(
                  { _id: row.duplicateMatchId, userId, deletedAt: null },
                  {
                    $set: {
                      assetType: inv.assetType,
                      symbol: inv.symbol,
                      name: inv.name,
                      exchange: inv.exchange,
                      quantity: qty,
                      avgBuyPrice: avgBuyPriceMinor,
                      currency: inv.currency,
                      accountId: linkedAccountId,
                      notes: inv.notes,
                      fixedReturn: fixedReturnPayload,
                      sip: sipPayload,
                      lossAlertThresholdPercent: inv.lossAlertThresholdPercent,
                      autoPostIncome: Boolean(inv.autoPostIncome),
                    },
                  },
                  { session },
                ).exec();
                const existingTxCount = await InvestmentTransactionModel.countDocuments({
                  userId,
                  holdingId: String(row.duplicateMatchId),
                  deletedAt: null,
                })
                  .session(session ?? null)
                  .exec();
                if (existingTxCount === 0 && qty > 0 && avgBuyPriceMinor > 0) {
                  const [txDoc] = await InvestmentTransactionModel.create(
                    [
                      {
                        userId,
                        holdingId: String(row.duplicateMatchId),
                        type: 'buy',
                        quantity: qty,
                        price: avgBuyPriceMinor,
                        fees: 0,
                        date: initialTxDate,
                        accountId: linkedAccountId,
                        notes: 'Initial position (imported)',
                        linkedIncomeId: null,
                        deletedAt: null,
                      },
                    ],
                    { session },
                  );
                  importedRecords.push({
                    collection: 'investment_transactions',
                    recordId: String(txDoc._id),
                    accountId: null,
                    balanceDeltaMinor: 0,
                  });
                } else if (existingTxCount === 1 && qty > 0 && avgBuyPriceMinor > 0) {
                  // Keep auto-seeded single import/restore position aligned with overwritten holding
                  await InvestmentTransactionModel.updateOne(
                    {
                      userId,
                      holdingId: String(row.duplicateMatchId),
                      type: 'buy',
                      notes: {
                        $in: ['Initial position (imported)', 'Initial position (restored)'],
                      },
                      deletedAt: null,
                    },
                    {
                      $set: {
                        quantity: qty,
                        price: avgBuyPriceMinor,
                        date: initialTxDate,
                        accountId: linkedAccountId,
                      },
                    },
                    { session },
                  ).exec();
                }
                overwrittenCount += 1;
                continue;
              }

              const [created] = await HoldingModel.create(
                [
                  {
                    userId,
                    assetType: inv.assetType,
                    symbol: inv.symbol,
                    name: inv.name,
                    exchange: inv.exchange,
                    quantity: qty,
                    avgBuyPrice: avgBuyPriceMinor,
                    currency: inv.currency,
                    accountId: linkedAccountId,
                    notes: inv.notes,
                    fixedReturn: fixedReturnPayload,
                    sip: sipPayload,
                    lossAlertThresholdPercent: inv.lossAlertThresholdPercent,
                    autoPostIncome: Boolean(inv.autoPostIncome),
                    lastLossAlertAt: null,
                    lastSipRemindedAt: null,
                  },
                ],
                { session },
              );
              const holdingId = String(created._id);
              importedRecords.push({
                collection: 'investment_holdings',
                recordId: holdingId,
                accountId: null,
                balanceDeltaMinor: 0,
              });
              if (qty > 0 && avgBuyPriceMinor > 0) {
                const [txDoc] = await InvestmentTransactionModel.create(
                  [
                    {
                      userId,
                      holdingId,
                      type: 'buy',
                      quantity: qty,
                      price: avgBuyPriceMinor,
                      fees: 0,
                      date: initialTxDate,
                      accountId: linkedAccountId,
                      notes: 'Initial position (imported)',
                      linkedIncomeId: null,
                      deletedAt: null,
                    },
                  ],
                  { session },
                );
                importedRecords.push({
                  collection: 'investment_transactions',
                  recordId: String(txDoc._id),
                  accountId: null,
                  balanceDeltaMinor: 0,
                });
              }
              importedCount += 1;
            }
          } catch (rowError) {
            if (isDuplicateKeyError(rowError)) {
              skippedCount += 1;
            } else {
              failedCount += 1;
              failedRows.push({
                rowNumber: row.rowNumber,
                cells: row.cells,
                errors: [
                  {
                    column: 'Row',
                    message:
                      rowError instanceof Error ? rowError.message : 'Unexpected database error',
                  },
                ],
              });
            }
          }
        }
      }

      // Apply aggregated account balance deltas in a single bulkWrite inside the transaction
      const balanceBulkOps = Array.from(balanceDeltas.entries())
        .filter(([, delta]) => delta !== 0)
        .map(([accountId, delta]) => ({
          updateOne: {
            filter: { _id: accountId, userId, deletedAt: null },
            update: { $inc: { currentBalance: delta } },
          },
        }));
      if (balanceBulkOps.length > 0) {
        await AccountModel.bulkWrite(balanceBulkOps, { session });
      }

      // Populate tags collection so imported tags appear in autocomplete & filters
      if (importedTags.size > 0) {
        await upsertImportedTags(userId, importedTags, session);
      }

      const jobStatus =
        importedCount + overwrittenCount === 0 && failedCount > 0
          ? 'failed'
          : failedCount > 0
            ? 'partial'
            : 'completed';

      return importJobRepository.create(
        userId,
        {
          fileName: input.fileName,
          fileType: input.fileType,
          targetType: input.targetType,
          status: jobStatus,
          counts: {
            total: input.rows.length,
            imported: importedCount,
            overwritten: overwrittenCount,
            skipped: skippedCount,
            failed: failedCount,
          },
          importedRecords,
          createdAccountIds,
          createdCategoryIds,
          undoneAt: null,
        },
        session,
      );
    });

    await invalidateAllUserFinancialCaches(userId, affectedDates, Array.from(affectedAccountIds));

    await NotificationService.notify(userId, {
      type: 'import_done',
      severity: failedCount > 0 ? 'warning' : 'success',
      title: `Import complete: ${input.fileName}`,
      body: `Imported ${importedCount + overwrittenCount} ${input.targetType} row${importedCount + overwrittenCount === 1 ? '' : 's'}${skippedCount > 0 ? ` · ${skippedCount} skipped` : ''}${failedCount > 0 ? ` · ${failedCount} failed` : ''}.`,
      link: ROUTES.IMPORT_EXPORT,
      dedupeKey: `import-done:${String(jobDoc._id)}`,
      metadata: {
        jobId: String(jobDoc._id),
        imported: importedCount + overwrittenCount,
        failed: failedCount,
      },
    }).catch(() => undefined);

    await auditService.record({
      userId,
      entity: 'import_export',
      entityId: String(jobDoc._id),
      entityLabel: `Imported ${input.fileName}`,
      action: 'import',
      after: {
        targetType: input.targetType,
        imported: importedCount,
        overwritten: overwrittenCount,
        skipped: skippedCount,
        failed: failedCount,
      },
    });

    return {
      jobId: String(jobDoc._id),
      status: jobDoc.status,
      counts: {
        total: input.rows.length,
        imported: importedCount,
        overwritten: overwrittenCount,
        skipped: skippedCount,
        failed: failedCount,
        createdAccounts: createdAccountIds.length,
        createdCategories: createdCategoryIds.length,
      },
      failedRows,
      batchCount: batches.length,
    };
  }

  /**
   * Returns paginated import job history scoped to the authenticated user.
   */
  async listJobs(userId: string, query: ListImportJobsQuery) {
    const result = await importJobRepository.listJobs(userId, query);
    return {
      items: result.items.map(toImportJobDTO),
      pagination: result.pagination,
    };
  }

  /**
   * Soft-deletes all records created by an import job and reverses any account balance
   * changes atomically inside a MongoDB transaction.
   */
  async undoJob(userId: string, jobId: string): Promise<ImportJobDTO> {
    if (!mongoose.Types.ObjectId.isValid(jobId)) {
      throw new ValidationError('Invalid import job ID');
    }

    await connectToDatabase();
    const job = await importJobRepository.findById(userId, jobId);
    if (!job) {
      throw new NotFoundError('Import job not found');
    }
    if (job.status === 'undone') {
      throw new ConflictError('This import job has already been undone');
    }

    const updatedJob = await runAtomic(async (session) => {
      const now = new Date();
      const idsByCollection = new Map<ImportRecordCollection, string[]>();
      const balanceReversals = new Map<string, number>();

      for (const ref of job.importedRecords ?? []) {
        const list = idsByCollection.get(ref.collection) ?? [];
        list.push(ref.recordId);
        idsByCollection.set(ref.collection, list);

        if (ref.accountId && ref.balanceDeltaMinor !== 0) {
          balanceReversals.set(
            ref.accountId,
            (balanceReversals.get(ref.accountId) ?? 0) - ref.balanceDeltaMinor,
          );
        }
      }

      const modelMap: Record<ImportRecordCollection, Model<unknown>> = {
        accounts: AccountModel as Model<unknown>,
        transfers: TransferModel as Model<unknown>,
        balance_adjustments: BalanceAdjustmentModel as Model<unknown>,
        categories: CategoryModel as Model<unknown>,
        tags: TagModel as Model<unknown>,
        incomes: IncomeModel as Model<unknown>,
        expenses: ExpenseModel as Model<unknown>,
        budgets: BudgetModel as Model<unknown>,
        bills: BillModel as Model<unknown>,
        bill_payments: BillPaymentModel as Model<unknown>,
        loans: LoanModel as unknown as Model<unknown>,
        loan_payments: LoanPaymentModel as unknown as Model<unknown>,
        investment_holdings: HoldingModel as unknown as Model<unknown>,
        investment_transactions: InvestmentTransactionModel as unknown as Model<unknown>,
        investment_watchlists: WatchlistModel as unknown as Model<unknown>,
        assets: AssetModel as unknown as Model<unknown>,
        liabilities: LiabilityModel as unknown as Model<unknown>,
        net_worth_snapshots: NetWorthSnapshotModel as unknown as Model<unknown>,
        financial_goals: GoalModel as Model<unknown>,
      };

      for (const [collection, ids] of idsByCollection.entries()) {
        if (ids.length === 0) continue;
        const targetModel = modelMap[collection];
        await targetModel
          .updateMany(
            { _id: { $in: ids }, userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          )
          .exec();
      }

      if ((job.createdAccountIds?.length ?? 0) > 0) {
        await AccountModel.updateMany(
          { _id: { $in: job.createdAccountIds }, userId, deletedAt: null },
          { $set: { deletedAt: now } },
          { session },
        ).exec();
      }

      if ((job.createdCategoryIds?.length ?? 0) > 0) {
        await CategoryModel.updateMany(
          { _id: { $in: job.createdCategoryIds }, userId, deletedAt: null },
          { $set: { deletedAt: now } },
          { session },
        ).exec();
      }

      for (const [accountId, reversalDelta] of balanceReversals.entries()) {
        if (reversalDelta === 0) continue;
        await AccountModel.updateOne(
          { _id: accountId, userId, deletedAt: null },
          { $inc: { currentBalance: reversalDelta } },
          { session },
        ).exec();
      }

      const marked = await importJobRepository.markUndone(userId, jobId, session);
      if (!marked) {
        throw new ConflictError('Import job was already undone');
      }
      return marked;
    });

    const undoneAccountIds = new Set<string>(job.createdAccountIds ?? []);
    for (const ref of job.importedRecords ?? []) {
      if (ref.collection === 'accounts') {
        undoneAccountIds.add(ref.recordId);
      } else if (ref.accountId) {
        undoneAccountIds.add(ref.accountId);
      }
    }
    await invalidateAllUserFinancialCaches(userId, [], Array.from(undoneAccountIds));
    return toImportJobDTO(updatedJob);
  }

  /**
   * Generates a styled .xlsx error report for failed rows.
   */
  async generateErrorReport(
    input: ErrorReportRequestInput,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const buffer = await generateErrorReportBuffer(input.targetType, input.headers, input.rows);
    const base = sanitizeFileSegment(input.fileName.replace(/\.(xlsx|csv|json)$/i, ''));
    return {
      buffer,
      filename: `${base}-error-report.xlsx`,
    };
  }

  /**
   * Exports user-scoped financial data as styled .xlsx (single or multi-sheet full backup),
   * streamed RFC-4180 .csv with formula-injection protection, or versioned full-data .json backup.
   */
  async buildExport(
    userId: string,
    query: ExportQueryInput,
    userEmail: string,
    defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<ExportResultPayload> {
    await connectToDatabase();
    const stamp = new Date().toISOString().slice(0, 10);

    await auditService.record({
      userId,
      entity: 'import_export',
      entityId: `export:${query.type}:${query.format}:${stamp}`,
      entityLabel: `Exported ${query.type} (${query.format.toUpperCase()})`,
      action: 'export',
      after: {
        type: query.type,
        format: query.format,
        from: query.from ?? null,
        to: query.to ?? null,
      },
    });

    // Full-data JSON backup (all modules or explicit backup)
    if (query.type === 'backup' || (query.format === 'json' && query.type === 'all')) {
      const backup = await this.buildFullJsonBackup(userId, defaultCurrency);
      const jsonBuffer = Buffer.from(JSON.stringify(backup, null, 2), 'utf-8');
      return {
        filename: `finflow-full-backup-${stamp}.json`,
        contentType: 'application/json; charset=utf-8',
        body: jsonBuffer,
      };
    }

    const [accounts, categories] = await Promise.all([
      AccountModel.find({ userId, deletedAt: null }).lean().exec(),
      CategoryModel.find({ userId, deletedAt: null }).lean().exec(),
    ]);
    const accountNameById = new Map(accounts.map((a) => [String(a._id), a.name]));
    const categoryNameById = new Map(categories.map((c) => [String(c._id), c.name]));

    const buildSheetForEntity = async (entity: string): Promise<ExportSheetData> => {
      const dateFilter: Record<string, Date> = {};
      if (query.from) dateFilter.$gte = new Date(`${query.from}T00:00:00.000Z`);
      if (query.to) dateFilter.$lte = new Date(`${query.to}T23:59:59.999Z`);
      const hasDateFilter = Object.keys(dateFilter).length > 0;

      switch (entity) {
        case 'income': {
          const filter: Record<string, unknown> = { userId, deletedAt: null };
          if (hasDateFilter) filter.date = dateFilter;
          if (query.accountId) filter.accountId = query.accountId;
          if (query.categoryId) filter.categoryId = query.categoryId;

          const docs = await IncomeModel.find(filter)
            .sort({ date: -1 })
            .batchSize(500)
            .lean()
            .exec();
          let totalMajor = 0;
          const rows = docs.map((d) => {
            const major = fromMinor(d.amount, d.currency);
            totalMajor += major;
            return {
              date: isoDateOnly(d.date),
              title: d.title,
              amount: major,
              currency: d.currency,
              account: accountNameById.get(d.accountId) ?? d.accountId,
              category: categoryNameById.get(d.categoryId) ?? d.categoryId,
              status: d.status,
              tags: (d.tags ?? []).join(', '),
              notes: d.notes ?? '',
              isRecurring: d.isRecurring ? 'true' : 'false',
              recurrenceFrequency: d.recurrenceRule?.frequency ?? '',
            };
          });
          return {
            name: 'Income',
            summaryTotalMajor: Number(totalMajor.toFixed(2)),
            columns: [
              { key: 'date', header: 'Date', type: 'date' },
              { key: 'title', header: 'Source / Title', type: 'text' },
              { key: 'amount', header: 'Amount', type: 'money', sumInTotals: true },
              { key: 'currency', header: 'Currency', type: 'text' },
              { key: 'account', header: 'Account', type: 'text' },
              { key: 'category', header: 'Category', type: 'text' },
              { key: 'status', header: 'Status', type: 'text' },
              { key: 'tags', header: 'Tags', type: 'text' },
              { key: 'notes', header: 'Notes', type: 'text' },
              { key: 'isRecurring', header: 'Recurring', type: 'text' },
              { key: 'recurrenceFrequency', header: 'Frequency', type: 'text' },
            ],
            rows,
          };
        }

        case 'expenses': {
          const filter: Record<string, unknown> = { userId, deletedAt: null };
          if (hasDateFilter) filter.date = dateFilter;
          if (query.accountId) filter.accountId = query.accountId;
          if (query.categoryId) filter.categoryId = query.categoryId;

          const docs = await ExpenseModel.find(filter)
            .sort({ date: -1 })
            .batchSize(500)
            .lean()
            .exec();
          let totalMajor = 0;
          const rows = docs.map((d) => {
            const major = fromMinor(d.amount, d.currency);
            totalMajor += major;
            return {
              date: isoDateOnly(d.date),
              merchant: d.merchant,
              amount: major,
              currency: d.currency,
              account: accountNameById.get(d.accountId) ?? d.accountId,
              category: categoryNameById.get(d.categoryId) ?? d.categoryId,
              paymentMethod: d.paymentMethod,
              tags: (d.tags ?? []).join(', '),
              notes: d.notes ?? '',
              subCategory: d.subCategoryId
                ? (categoryNameById.get(d.subCategoryId) ?? d.subCategoryId)
                : '',
              isRecurring: d.isRecurring ? 'true' : 'false',
              recurrenceFrequency: d.recurrenceRule?.frequency ?? '',
            };
          });
          return {
            name: 'Expenses',
            summaryTotalMajor: Number(totalMajor.toFixed(2)),
            columns: [
              { key: 'date', header: 'Date', type: 'date' },
              { key: 'merchant', header: 'Merchant', type: 'text' },
              { key: 'amount', header: 'Amount', type: 'money', sumInTotals: true },
              { key: 'currency', header: 'Currency', type: 'text' },
              { key: 'account', header: 'Account', type: 'text' },
              { key: 'category', header: 'Category', type: 'text' },
              { key: 'paymentMethod', header: 'Payment Method', type: 'text' },
              { key: 'tags', header: 'Tags', type: 'text' },
              { key: 'notes', header: 'Notes', type: 'text' },
              { key: 'subCategory', header: 'Sub-Category', type: 'text' },
              { key: 'isRecurring', header: 'Recurring', type: 'text' },
              { key: 'recurrenceFrequency', header: 'Frequency', type: 'text' },
            ],
            rows,
          };
        }

        case 'accounts': {
          let totalMajor = 0;
          const rows = accounts.map((a) => {
            const curMajor = fromMinor(a.currentBalance, a.currency);
            totalMajor += curMajor;
            return {
              name: a.name,
              type: a.type,
              currency: a.currency,
              openingBalance: fromMinor(a.openingBalance, a.currency),
              currentBalance: curMajor,
              minimumBalance:
                a.minimumBalance !== null && a.minimumBalance !== undefined
                  ? fromMinor(a.minimumBalance, a.currency)
                  : '',
              bankName: a.bankName ?? '',
              last4: a.last4 ?? '',
              creditLimit:
                a.creditLimit !== null && a.creditLimit !== undefined
                  ? fromMinor(a.creditLimit, a.currency)
                  : '',
              billingDay: a.billingDay ?? '',
              dueDay: a.dueDay ?? '',
              isArchived: a.isArchived ? 'true' : 'false',
            };
          });
          return {
            name: 'Accounts',
            summaryTotalMajor: Number(totalMajor.toFixed(2)),
            columns: [
              { key: 'name', header: 'Account Name', type: 'text' },
              { key: 'type', header: 'Account Type', type: 'text' },
              { key: 'currency', header: 'Currency', type: 'text' },
              {
                key: 'openingBalance',
                header: 'Opening Balance',
                type: 'money',
                sumInTotals: true,
              },
              {
                key: 'currentBalance',
                header: 'Current Balance',
                type: 'money',
                sumInTotals: true,
              },
              { key: 'minimumBalance', header: 'Minimum Balance', type: 'money' },
              { key: 'bankName', header: 'Bank / Institution', type: 'text' },
              { key: 'last4', header: 'Last 4 Digits', type: 'text' },
              { key: 'creditLimit', header: 'Credit Limit', type: 'money' },
              { key: 'billingDay', header: 'Billing Day', type: 'number' },
              { key: 'dueDay', header: 'Due Day', type: 'number' },
              { key: 'isArchived', header: 'Archived', type: 'text' },
            ],
            rows,
          };
        }

        case 'categories': {
          const rows = categories.map((c) => ({
            name: c.name,
            type: c.type,
            budget:
              c.budget !== null && c.budget !== undefined
                ? fromMinor(c.budget, defaultCurrency)
                : '',
            icon: c.icon,
            color: c.color,
            parentCategory: c.parentId ? (categoryNameById.get(c.parentId) ?? '') : '',
            isArchived: c.isArchived ? 'true' : 'false',
          }));
          return {
            name: 'Categories',
            columns: [
              { key: 'name', header: 'Category Name', type: 'text' },
              { key: 'type', header: 'Type', type: 'text' },
              { key: 'budget', header: 'Monthly Budget', type: 'money', sumInTotals: true },
              { key: 'icon', header: 'Icon', type: 'text' },
              { key: 'color', header: 'Color', type: 'text' },
              { key: 'parentCategory', header: 'Parent Category', type: 'text' },
              { key: 'isArchived', header: 'Archived', type: 'text' },
            ],
            rows,
          };
        }

        case 'budgets': {
          const docs = await BudgetModel.find({ userId, deletedAt: null }).lean().exec();
          let totalMajor = 0;
          const rows = docs.map((b) => {
            const major = fromMinor(b.amount, defaultCurrency);
            totalMajor += major;
            return {
              category: b.categoryId
                ? (categoryNameById.get(b.categoryId) ?? b.categoryId)
                : 'Overall',
              period: b.period,
              amount: major,
              alertThreshold: b.alertThreshold,
            };
          });
          return {
            name: 'Budgets',
            summaryTotalMajor: Number(totalMajor.toFixed(2)),
            columns: [
              { key: 'category', header: 'Category', type: 'text' },
              { key: 'period', header: 'Period', type: 'text' },
              { key: 'amount', header: 'Monthly Limit', type: 'money', sumInTotals: true },
              { key: 'alertThreshold', header: 'Alert Threshold (%)', type: 'number' },
            ],
            rows,
          };
        }

        case 'loans': {
          const filter: Record<string, unknown> = { userId, deletedAt: null };
          if (hasDateFilter) filter.startDate = dateFilter;
          const [docs, paymentsAgg] = await Promise.all([
            LoanModel.find(filter).sort({ startDate: -1 }).lean().exec(),
            LoanPaymentModel.aggregate<{ _id: string; paid: number }>([
              { $match: { userId, deletedAt: null } },
              { $group: { _id: '$loanId', paid: { $sum: '$amount' } } },
            ]).exec(),
          ]);
          const paidByLoanId = new Map<string, number>(
            paymentsAgg.map((row) => [String(row._id), Math.trunc(row.paid ?? 0)]),
          );
          let totalMajor = 0;
          const rows = docs.map((l) => {
            const major = fromMinor(l.principal, l.currency);
            const paidMinor = paidByLoanId.get(String(l._id)) ?? 0;
            const outstandingMinor = Math.max(0, l.principal - paidMinor);
            totalMajor += major;
            return {
              direction: l.direction,
              counterpartyName: l.counterparty.name,
              principal: major,
              currency: l.currency,
              interestType: l.interestType,
              interestRate: l.interestRate,
              startDate: isoDateOnly(l.startDate),
              dueDate: isoDateOnly(l.dueDate),
              status: l.status,
              counterpartyEmail: l.counterparty.email ?? '',
              counterpartyPhone: l.counterparty.phone ?? '',
              notes: l.notes ?? '',
              paidAmount: fromMinor(paidMinor, l.currency),
              outstanding: fromMinor(outstandingMinor, l.currency),
              emiAmount: l.emi ? fromMinor(l.emi.amount, l.currency) : '',
              emiFrequency: l.emi?.frequency ?? '',
              totalInstallments: l.emi?.totalInstallments ?? '',
              notifyCounterpartyOnOverdue: l.notifyCounterpartyOnOverdue ? 'true' : 'false',
            };
          });
          return {
            name: 'Loans',
            summaryTotalMajor: Number(totalMajor.toFixed(2)),
            columns: [
              { key: 'direction', header: 'Direction', type: 'text' },
              { key: 'counterpartyName', header: 'Counterparty Name', type: 'text' },
              { key: 'principal', header: 'Principal', type: 'money', sumInTotals: true },
              { key: 'currency', header: 'Currency', type: 'text' },
              { key: 'interestType', header: 'Interest Type', type: 'text' },
              { key: 'interestRate', header: 'Interest Rate (%)', type: 'number' },
              { key: 'startDate', header: 'Start Date', type: 'date' },
              { key: 'dueDate', header: 'Due Date', type: 'date' },
              { key: 'status', header: 'Status', type: 'text' },
              { key: 'counterpartyEmail', header: 'Email', type: 'text' },
              { key: 'counterpartyPhone', header: 'Phone', type: 'text' },
              { key: 'notes', header: 'Notes', type: 'text' },
              { key: 'paidAmount', header: 'Paid Amount', type: 'money' },
              { key: 'outstanding', header: 'Outstanding', type: 'money' },
              { key: 'emiAmount', header: 'EMI Amount', type: 'money' },
              { key: 'emiFrequency', header: 'EMI Frequency', type: 'text' },
              { key: 'totalInstallments', header: 'Total Installments', type: 'number' },
              { key: 'notifyCounterpartyOnOverdue', header: 'Notify on Overdue', type: 'text' },
            ],
            rows,
          };
        }

        case 'investments': {
          const docs = await HoldingModel.find({ userId, deletedAt: null })
            .sort({ symbol: 1 })
            .lean()
            .exec();
          let totalInvested = 0;
          const rows = docs.map((h) => {
            const avgMajor = fromMinor(h.avgBuyPrice, h.currency);
            const investedMajor = Number((avgMajor * h.quantity).toFixed(2));
            totalInvested += investedMajor;
            return {
              assetType: h.assetType,
              symbol: h.symbol,
              name: h.name,
              exchange: h.exchange,
              quantity: h.quantity,
              avgBuyPrice: avgMajor,
              investedValue: investedMajor,
              currency: h.currency,
              account: h.accountId ? (accountNameById.get(h.accountId) ?? h.accountId) : '',
              notes: h.notes ?? '',
              annualRatePercent: h.fixedReturn?.annualRatePercent ?? '',
              startDate: isoDateOnly(h.fixedReturn?.startDate),
              maturityDate: isoDateOnly(h.fixedReturn?.maturityDate),
              compoundingFrequency: h.fixedReturn?.compoundingFrequency ?? '',
              monthlyInstallment:
                h.fixedReturn?.monthlyInstallmentMinor !== null &&
                h.fixedReturn?.monthlyInstallmentMinor !== undefined
                  ? fromMinor(h.fixedReturn.monthlyInstallmentMinor, h.currency)
                  : '',
              sipAmount: h.sip ? fromMinor(h.sip.amountMinor, h.currency) : '',
              sipFrequency: h.sip?.frequency ?? '',
              sipDayOfMonth: h.sip?.dayOfMonth ?? '',
              sipActive: h.sip ? (h.sip.active ? 'true' : 'false') : '',
              lossAlertThresholdPercent: h.lossAlertThresholdPercent ?? '',
              autoPostIncome: h.autoPostIncome ? 'true' : 'false',
            };
          });
          return {
            name: 'Investments',
            summaryTotalMajor: Number(totalInvested.toFixed(2)),
            columns: [
              { key: 'assetType', header: 'Asset Type', type: 'text' },
              { key: 'symbol', header: 'Symbol / Ticker', type: 'text' },
              { key: 'name', header: 'Holding Name', type: 'text' },
              { key: 'exchange', header: 'Exchange', type: 'text' },
              { key: 'quantity', header: 'Quantity', type: 'number' },
              { key: 'avgBuyPrice', header: 'Avg Buy Price', type: 'money' },
              { key: 'investedValue', header: 'Invested Value', type: 'money', sumInTotals: true },
              { key: 'currency', header: 'Currency', type: 'text' },
              { key: 'account', header: 'Account', type: 'text' },
              { key: 'notes', header: 'Notes', type: 'text' },
              { key: 'annualRatePercent', header: 'Annual Rate (%)', type: 'number' },
              { key: 'startDate', header: 'Start Date', type: 'date' },
              { key: 'maturityDate', header: 'Maturity Date', type: 'date' },
              { key: 'compoundingFrequency', header: 'Compounding', type: 'text' },
              { key: 'monthlyInstallment', header: 'Monthly Installment', type: 'money' },
              { key: 'sipAmount', header: 'SIP Amount', type: 'money' },
              { key: 'sipFrequency', header: 'SIP Frequency', type: 'text' },
              { key: 'sipDayOfMonth', header: 'SIP Day', type: 'number' },
              { key: 'sipActive', header: 'SIP Active', type: 'text' },
              { key: 'lossAlertThresholdPercent', header: 'Loss Alert (%)', type: 'number' },
              { key: 'autoPostIncome', header: 'Auto-Post Income', type: 'text' },
            ],
            rows,
          };
        }

        case 'groups': {
          const groups = await GroupModel.find({
            deletedAt: null,
            $or: [{ createdBy: userId }, { 'members.userId': userId }],
          })
            .lean()
            .exec();
          const groupIds = groups.map((g) => String(g._id));
          const groupNameById = new Map(groups.map((g) => [String(g._id), g.name]));
          const memberNameByGroupAndId = new Map<string, string>();
          for (const g of groups) {
            const gid = String(g._id);
            for (const m of g.members ?? []) {
              memberNameByGroupAndId.set(`${gid}:${m.memberId}`, m.name);
            }
          }
          const filter: Record<string, unknown> = {
            groupId: { $in: groupIds },
            deletedAt: null,
          };
          if (hasDateFilter) filter.date = dateFilter;

          const expenses =
            groupIds.length > 0
              ? await GroupExpenseModel.find(filter).sort({ date: -1 }).lean().exec()
              : [];

          let totalMajor = 0;
          const rows = expenses.map((e) => {
            const major = fromMinor(e.amount, e.currency);
            totalMajor += major;
            const paidBy = (e.paidBy ?? [])
              .map(
                (p) =>
                  `${memberNameByGroupAndId.get(`${e.groupId}:${p.memberId}`) ?? p.memberId}: ${fromMinor(p.amount, e.currency)}`,
              )
              .join('; ');
            const splitsSummary = (e.splits ?? [])
              .map(
                (s) =>
                  `${memberNameByGroupAndId.get(`${e.groupId}:${s.memberId}`) ?? s.memberId}: ${fromMinor(s.amount, e.currency)}`,
              )
              .join('; ');
            return {
              date: isoDateOnly(e.date),
              group: groupNameById.get(e.groupId) ?? e.groupId,
              title: e.title,
              amount: major,
              currency: e.currency,
              splitType: e.splitType,
              category: e.category,
              notes: e.notes ?? '',
              paidBy,
              splitsSummary,
            };
          });
          return {
            name: 'Groups',
            summaryTotalMajor: Number(totalMajor.toFixed(2)),
            columns: [
              { key: 'date', header: 'Date', type: 'date' },
              { key: 'group', header: 'Group', type: 'text' },
              { key: 'title', header: 'Expense Title', type: 'text' },
              { key: 'amount', header: 'Amount', type: 'money', sumInTotals: true },
              { key: 'currency', header: 'Currency', type: 'text' },
              { key: 'splitType', header: 'Split Type', type: 'text' },
              { key: 'category', header: 'Category', type: 'text' },
              { key: 'notes', header: 'Notes', type: 'text' },
              { key: 'paidBy', header: 'Paid By', type: 'text' },
              { key: 'splitsSummary', header: 'Splits Summary', type: 'text' },
            ],
            rows,
          };
        }

        default:
          throw new ValidationError(`Unsupported export type "${entity}"`);
      }
    };

    const entitiesToExport =
      query.type === 'all'
        ? [
            'income',
            'expenses',
            'accounts',
            'categories',
            'budgets',
            'loans',
            'investments',
            'groups',
          ]
        : [query.type];

    // Single-module portable JSON export (major units, honors all query filters)
    if (query.format === 'json') {
      const targetModule = entitiesToExport[0];
      const sheet = await buildSheetForEntity(targetModule);
      const payload = {
        schemaVersion: IMPORT_LIMITS.BACKUP_SCHEMA_VERSION,
        app: 'FinFlow',
        module: targetModule,
        unitMode: 'major',
        exportedAt: new Date().toISOString(),
        currency: defaultCurrency,
        count: sheet.rows.length,
        filters: {
          from: query.from ?? null,
          to: query.to ?? null,
          accountId: query.accountId ?? null,
          categoryId: query.categoryId ?? null,
        },
        data: sheet.rows,
      };
      return {
        filename: `finflow-${sanitizeFileSegment(targetModule)}-${stamp}.json`,
        contentType: 'application/json; charset=utf-8',
        body: Buffer.from(JSON.stringify(payload, null, 2), 'utf-8'),
      };
    }

    // CSV streaming for single-module export
    if (query.format === 'csv') {
      if (query.type === 'all') {
        throw new ValidationError('Multi-sheet "all" export requires Excel (.xlsx) or JSON format');
      }
      const sheet = await buildSheetForEntity(entitiesToExport[0]);
      const numericIndices = new Set<number>();
      sheet.columns.forEach((col, idx) => {
        if (col.type === 'money' || col.type === 'number') {
          numericIndices.add(idx);
        }
      });

      const headers = sheet.columns.map((c) => c.header);
      const matrix = sheet.rows.map((row) => sheet.columns.map((c) => row[c.key] ?? ''));
      const stream = createCsvReadableStream(headers, matrix, numericIndices);

      return {
        filename: `finflow-${sanitizeFileSegment(query.type)}-${stamp}.csv`,
        contentType: 'text/csv; charset=utf-8',
        body: stream,
      };
    }

    // Styled Excel (.xlsx) single- or multi-sheet workbook
    const sheets = await Promise.all(entitiesToExport.map((e) => buildSheetForEntity(e)));
    const filtersParts: string[] = [];
    if (query.from) filtersParts.push(`From ${query.from}`);
    if (query.to) filtersParts.push(`To ${query.to}`);
    if (query.accountId)
      filtersParts.push(`Account ${accountNameById.get(query.accountId) ?? query.accountId}`);
    if (query.categoryId)
      filtersParts.push(`Category ${categoryNameById.get(query.categoryId) ?? query.categoryId}`);

    const buffer = await generateExportWorkbookBuffer(sheets, {
      exportedBy: userEmail,
      currency: defaultCurrency,
      filtersLabel: filtersParts.join(' · ') || 'All records',
    });

    const namePrefix =
      query.type === 'all' ? 'finflow-full-backup' : `finflow-${sanitizeFileSegment(query.type)}`;
    return {
      filename: `${namePrefix}-${stamp}.xlsx`,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      body: buffer,
    };
  }

  /**
   * Builds a versioned full-data JSON backup scoped strictly to the authenticated user.
   */
  async buildFullJsonBackup(
    userId: string,
    defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<JsonBackupEnvelope> {
    await connectToDatabase();

    const [
      accounts,
      transfers,
      balanceAdjustments,
      categories,
      tags,
      income,
      expenses,
      budgets,
      bills,
      billPayments,
      loans,
      loanPayments,
      holdings,
      investmentTransactions,
      watchlist,
      assets,
      liabilities,
      netWorthSnapshots,
      goals,
    ] = await Promise.all([
      AccountModel.find({ userId, deletedAt: null }).lean().exec(),
      TransferModel.find({ userId, deletedAt: null }).lean().exec(),
      BalanceAdjustmentModel.find({ userId, deletedAt: null }).lean().exec(),
      CategoryModel.find({ userId, deletedAt: null }).lean().exec(),
      TagModel.find({ userId, deletedAt: null }).lean().exec(),
      IncomeModel.find({ userId, deletedAt: null }).lean().exec(),
      ExpenseModel.find({ userId, deletedAt: null }).lean().exec(),
      BudgetModel.find({ userId, deletedAt: null }).lean().exec(),
      BillModel.find({ userId, deletedAt: null }).lean().exec(),
      BillPaymentModel.find({ userId, deletedAt: null }).lean().exec(),
      LoanModel.find({ userId, deletedAt: null }).lean().exec(),
      LoanPaymentModel.find({ userId, deletedAt: null }).lean().exec(),
      HoldingModel.find({ userId, deletedAt: null }).lean().exec(),
      InvestmentTransactionModel.find({ userId, deletedAt: null }).lean().exec(),
      WatchlistModel.find({ userId, deletedAt: null }).lean().exec(),
      AssetModel.find({ userId, deletedAt: null }).lean().exec(),
      LiabilityModel.find({ userId, deletedAt: null }).lean().exec(),
      NetWorthSnapshotModel.find({ userId, deletedAt: null }).lean().exec(),
      GoalModel.find({ userId, deletedAt: null }).lean().exec(),
    ]);

    // Also include group count in metadata without exposing other users' private records
    const userGroupCount = await GroupModel.countDocuments({
      deletedAt: null,
      $or: [{ createdBy: userId }, { 'members.userId': userId }],
    }).exec();
    const userGroupSettlementsCount = await GroupSettlementModel.countDocuments({
      deletedAt: null,
      recordedBy: userId,
    }).exec();

    const serialize = <T extends { _id: unknown }>(docs: readonly T[]) =>
      docs.map((doc) => {
        const record = { ...doc } as Record<string, unknown>;
        record.id = String(doc._id);
        delete record._id;
        delete record.__v;
        delete record.userId;
        return record;
      });

    return {
      schemaVersion: IMPORT_LIMITS.BACKUP_SCHEMA_VERSION,
      app: 'FinFlow',
      unitMode: 'minor',
      exportedAt: new Date().toISOString(),
      currency: defaultCurrency,
      counts: {
        accounts: accounts.length,
        transfers: transfers.length,
        balanceAdjustments: balanceAdjustments.length,
        categories: categories.length,
        tags: tags.length,
        income: income.length,
        expenses: expenses.length,
        budgets: budgets.length,
        bills: bills.length,
        billPayments: billPayments.length,
        loans: loans.length,
        loanPayments: loanPayments.length,
        holdings: holdings.length,
        investmentTransactions: investmentTransactions.length,
        watchlist: watchlist.length,
        assets: assets.length,
        liabilities: liabilities.length,
        netWorthSnapshots: netWorthSnapshots.length,
        goals: goals.length,
        groups: userGroupCount,
        groupSettlements: userGroupSettlementsCount,
      },
      data: {
        accounts: serialize(accounts),
        transfers: serialize(transfers),
        balanceAdjustments: serialize(balanceAdjustments),
        categories: serialize(categories),
        tags: serialize(tags),
        income: serialize(income),
        expenses: serialize(expenses),
        budgets: serialize(budgets),
        bills: serialize(bills),
        billPayments: serialize(billPayments),
        loans: serialize(loans),
        loanPayments: serialize(loanPayments),
        holdings: serialize(holdings),
        investmentTransactions: serialize(investmentTransactions),
        watchlist: serialize(watchlist),
        assets: serialize(assets),
        liabilities: serialize(liabilities),
        netWorthSnapshots: serialize(netWorthSnapshots),
        goals: serialize(goals),
      },
    };
  }

  /**
   * Restores a versioned FinFlow JSON backup inside a MongoDB transaction, remapping
   * foreign keys (accountId, categoryId, loanId, holdingId) to freshly created IDs
   * strictly owned by the authenticated user and logging an undoable ImportJob.
   */
  async restoreJsonBackup(
    userId: string,
    rawInput: RestoreBackupRequestInput,
    defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<RestoreBackupResponseDTO> {
    await connectToDatabase();
    const input = sanitizeMongoInput(rawInput);
    const { backup, mode, fileName } = input;
    const unitMode: 'minor' | 'major' =
      input.unitMode ?? backup.unitMode ?? (backup.module ? 'major' : 'minor');

    const toMinorSafe = (raw: unknown, currency: CurrencyCode, allowNegative = false): number => {
      if (raw === null || raw === undefined || raw === '') return 0;
      if (unitMode === 'minor' && typeof raw === 'number' && Number.isFinite(raw)) {
        const val = Math.trunc(raw);
        return allowNegative ? val : Math.abs(val);
      }
      const parsed = parseMoneyToMinor(jsonValueToString(raw), currency);
      if (parsed === null) return 0;
      return allowNegative ? parsed : Math.abs(parsed);
    };

    const counts: RestoreBackupResponseDTO['counts'] = {
      accounts: 0,
      transfers: 0,
      balanceAdjustments: 0,
      categories: 0,
      tags: 0,
      income: 0,
      expenses: 0,
      budgets: 0,
      bills: 0,
      billPayments: 0,
      loans: 0,
      loanPayments: 0,
      holdings: 0,
      investmentTransactions: 0,
      watchlist: 0,
      assets: 0,
      liabilities: 0,
      netWorthSnapshots: 0,
      goals: 0,
      skipped: 0,
    };
    const warnings: string[] = [];
    const addWarning = (msg: string) => {
      if (warnings.length < 25) warnings.push(msg);
    };

    const importedRecords: ImportedRecordRef[] = [];
    const affectedDates: Date[] = [];
    const affectedAccountIds = new Set<string>();

    const jobDoc = await runAtomic(async (session) => {
      const now = new Date();

      if (mode === 'replace') {
        await Promise.all([
          AccountModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          TransferModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          BalanceAdjustmentModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          CategoryModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          TagModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          IncomeModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          ExpenseModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          BudgetModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          BillModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          BillPaymentModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          LoanModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          LoanPaymentModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          HoldingModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          InvestmentTransactionModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          WatchlistModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          AssetModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          LiabilityModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          NetWorthSnapshotModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
          GoalModel.updateMany(
            { userId, deletedAt: null },
            { $set: { deletedAt: now } },
            { session },
          ),
        ]);
      }

      const existingAccounts =
        mode === 'merge'
          ? await AccountModel.find({ userId, deletedAt: null })
              .session(session ?? null)
              .lean()
              .exec()
          : [];
      const existingCategories =
        mode === 'merge'
          ? await CategoryModel.find({ userId, deletedAt: null })
              .session(session ?? null)
              .lean()
              .exec()
          : [];

      const existingAccByKey = new Map(
        existingAccounts.map((a) => [`${normalizeLookupKey(a.name)}|${a.type}`, String(a._id)]),
      );
      const existingAccByName = new Map(
        existingAccounts.map((a) => [normalizeLookupKey(a.name), String(a._id)]),
      );
      const existingAccIdSet = new Set(existingAccounts.map((a) => String(a._id)));
      const existingCatByKey = new Map(
        existingCategories.map((c) => [`${c.type}:${c.normalizedName}`, String(c._id)]),
      );
      const existingCatIdSet = new Set(existingCategories.map((c) => String(c._id)));

      const accountIdMap = new Map<string, string>();
      const categoryIdMap = new Map<string, string>();
      const incomeIdMap = new Map<string, string>();
      const expenseIdMap = new Map<string, string>();
      const billIdMap = new Map<string, string>();
      const billCurrencyById = new Map<string, CurrencyCode>();
      const loanIdMap = new Map<string, string>();
      const loanCurrencyById = new Map<string, CurrencyCode>();
      const holdingIdMap = new Map<string, string>();
      const holdingCurrencyById = new Map<string, CurrencyCode>();

      const resolveBillId = async (raw: Record<string, unknown>): Promise<string | null> => {
        const ref = jsonValueToString(raw.billId);
        if (ref && billIdMap.has(ref)) return billIdMap.get(ref)!;
        const nameHint = jsonValueToString(raw._billName ?? raw.billName ?? raw.bill);
        if (nameHint) {
          const found = await BillModel.findOne({
            userId,
            normalizedName: normalizeLookupKey(nameHint),
            deletedAt: null,
          })
            .select('_id')
            .session(session ?? null)
            .lean()
            .exec();
          if (found) return String(found._id);
        }
        return null;
      };

      const resolveLoanId = async (raw: Record<string, unknown>): Promise<string | null> => {
        const ref = jsonValueToString(raw.loanId ?? raw.linkedLoanId);
        if (ref && loanIdMap.has(ref)) return loanIdMap.get(ref)!;
        const cpName = jsonValueToString(raw._loanCounterpartyName ?? raw.counterpartyName);
        if (cpName) {
          const query: Record<string, unknown> = {
            userId,
            'counterparty.normalizedName': normalizeLookupKey(cpName),
            deletedAt: null,
          };
          if (raw._loanDirection) {
            query.direction = normalizeLoanDirection(jsonValueToString(raw._loanDirection));
          }
          if (raw._loanStartDate) {
            const sd = safeDate(raw._loanStartDate);
            query.startDate = sd;
          }
          const found = await LoanModel.findOne(query)
            .select('_id')
            .session(session ?? null)
            .lean()
            .exec();
          if (found) return String(found._id);
          // Fallback match by counterparty name only when unique/most recent
          const fallback = await LoanModel.findOne({
            userId,
            'counterparty.normalizedName': normalizeLookupKey(cpName),
            deletedAt: null,
          })
            .sort({ createdAt: -1 })
            .select('_id')
            .session(session ?? null)
            .lean()
            .exec();
          if (fallback) return String(fallback._id);
        }
        return null;
      };

      const resolveHoldingId = async (raw: Record<string, unknown>): Promise<string | null> => {
        const ref = jsonValueToString(raw.holdingId);
        if (ref && holdingIdMap.has(ref)) return holdingIdMap.get(ref)!;
        const symbol = jsonValueToString(raw._holdingSymbol ?? raw.symbol).toUpperCase();
        if (symbol) {
          const query: Record<string, unknown> = { userId, symbol, deletedAt: null };
          if (raw._holdingAssetType) {
            query.assetType = normalizeAssetType(jsonValueToString(raw._holdingAssetType));
          }
          const found = await HoldingModel.findOne(query)
            .select('_id')
            .session(session ?? null)
            .lean()
            .exec();
          if (found) return String(found._id);
        }
        return null;
      };

      const resolveOrCreateAccount = async (rawIdOrName: unknown): Promise<string | null> => {
        const ref = jsonValueToString(rawIdOrName);
        if (ref) {
          if (accountIdMap.has(ref)) return accountIdMap.get(ref)!;
          if (existingAccIdSet.has(ref)) return ref;
          const byName = existingAccByName.get(normalizeLookupKey(ref));
          if (byName) return byName;
          // Auto-create named account (e.g. from portable single-module JSON export)
          if (!/^[a-f0-9]{24}$/i.test(ref)) {
            const nameClean = ref.slice(0, 60);
            try {
              const [created] = await AccountModel.create(
                [
                  {
                    userId,
                    name: nameClean,
                    type: 'bank',
                    currency: defaultCurrency,
                    openingBalance: 0,
                    currentBalance: 0,
                    color: 'sky',
                    icon: 'landmark',
                    isDefault: false,
                    isArchived: false,
                  },
                ],
                { session },
              );
              const id = String(created._id);
              existingAccByName.set(normalizeLookupKey(nameClean), id);
              existingAccByKey.set(`${normalizeLookupKey(nameClean)}|bank`, id);
              importedRecords.push({
                collection: 'accounts',
                recordId: id,
                accountId: null,
                balanceDeltaMinor: 0,
              });
              counts.accounts += 1;
              return id;
            } catch {
              return null;
            }
          }
        }
        return null;
      };

      const resolveOrCreateCategory = async (
        rawIdOrName: unknown,
        type: 'income' | 'expense',
      ): Promise<string | null> => {
        const ref = jsonValueToString(rawIdOrName);
        if (ref) {
          if (categoryIdMap.has(ref)) return categoryIdMap.get(ref)!;
          if (existingCatIdSet.has(ref)) return ref;
          const normName = normalizeLookupKey(ref);
          const compKey = `${type}:${normName}`;
          if (existingCatByKey.has(compKey)) return existingCatByKey.get(compKey)!;
          if (!/^[a-f0-9]{24}$/i.test(ref)) {
            const nameClean = ref.slice(0, 48);
            try {
              const [created] = await CategoryModel.create(
                [
                  {
                    userId,
                    name: nameClean,
                    normalizedName: normName,
                    type,
                    icon: 'folder',
                    color: type === 'income' ? 'emerald' : 'sky',
                    isDefault: false,
                    isArchived: false,
                  },
                ],
                { session },
              );
              const id = String(created._id);
              existingCatByKey.set(compKey, id);
              importedRecords.push({
                collection: 'categories',
                recordId: id,
                accountId: null,
                balanceDeltaMinor: 0,
              });
              counts.categories += 1;
              return id;
            } catch (err) {
              if (isDuplicateKeyError(err)) {
                const doc = await CategoryModel.findOne({
                  userId,
                  type,
                  normalizedName: normName,
                  deletedAt: null,
                })
                  .session(session ?? null)
                  .lean()
                  .exec();
                if (doc) {
                  const id = String(doc._id);
                  existingCatByKey.set(compKey, id);
                  return id;
                }
              }
              return null;
            }
          }
        }
        return null;
      };

      // 1. Accounts
      for (const raw of backup.data.accounts) {
        try {
          const oldId = jsonValueToString(raw.id);
          const name = jsonValueToString(raw.name);
          const accountType = pickEnum<AccountType>(
            normalizeAccountType(jsonValueToString(raw.type || 'bank')),
            ACCOUNT_TYPES,
            'bank',
          );
          if (!name) {
            counts.skipped += 1;
            continue;
          }
          const mergeKey = `${normalizeLookupKey(name)}|${accountType}`;
          if (mode === 'merge' && existingAccByKey.has(mergeKey)) {
            if (oldId) accountIdMap.set(oldId, existingAccByKey.get(mergeKey)!);
            counts.skipped += 1;
            continue;
          }
          const accountCurrency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const openingBal = toMinorSafe(raw.openingBalance, accountCurrency, true);
          const currentBal =
            raw.currentBalance !== undefined && raw.currentBalance !== null
              ? toMinorSafe(raw.currentBalance, accountCurrency, true)
              : openingBal;
          const creditLim =
            raw.creditLimit !== null && raw.creditLimit !== undefined && raw.creditLimit !== ''
              ? toMinorSafe(raw.creditLimit, accountCurrency, false)
              : null;
          const last4Clean = jsonValueToString(raw.last4).replace(/\D/g, '').slice(-4);
          const isCard = accountType === 'credit_card';
          const minBal =
            !isCard &&
            raw.minimumBalance !== null &&
            raw.minimumBalance !== undefined &&
            raw.minimumBalance !== ''
              ? toMinorSafe(raw.minimumBalance, accountCurrency, false)
              : null;
          const [created] = await AccountModel.create(
            [
              {
                userId,
                name: name.slice(0, 60),
                type: accountType,
                bankName: jsonValueToString(raw.bankName) || null,
                last4: last4Clean.length === 4 ? last4Clean : null,
                currency: accountCurrency,
                openingBalance: openingBal,
                currentBalance: currentBal,
                minimumBalance: minBal,
                color: pickEnum<CategoryTone>(raw.color, CATEGORY_COLOR_KEYS, 'sky'),
                icon: pickEnum<CategoryIconKey>(raw.icon, CATEGORY_ICON_KEYS, 'landmark'),
                isDefault: Boolean(raw.isDefault),
                isArchived: Boolean(raw.isArchived),
                sortOrder: raw.sortOrder ? Math.max(0, safeInt(raw.sortOrder, 0)) : counts.accounts,
                creditLimit: isCard ? creditLim : null,
                billingDay:
                  isCard && raw.billingDay
                    ? Math.min(31, Math.max(1, safeInt(raw.billingDay, 1)))
                    : null,
                dueDay:
                  isCard && raw.dueDay ? Math.min(31, Math.max(1, safeInt(raw.dueDay, 1))) : null,
              },
            ],
            { session },
          );
          const newId = String(created._id);
          if (oldId) accountIdMap.set(oldId, newId);
          existingAccByKey.set(mergeKey, newId);
          existingAccByName.set(normalizeLookupKey(name), newId);
          affectedAccountIds.add(newId);
          importedRecords.push({
            collection: 'accounts',
            recordId: newId,
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.accounts += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped account: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      // 2. Categories (two-pass parent link resolution for sub-category hierarchy)
      const pendingCategoryParents: Array<{
        childId: string;
        type: 'income' | 'expense';
        parentRef: unknown;
      }> = [];
      for (const raw of backup.data.categories) {
        try {
          const oldId = jsonValueToString(raw.id);
          const name = jsonValueToString(raw.name);
          const type =
            normalizeCategoryType(jsonValueToString(raw.type)) === 'income' ? 'income' : 'expense';
          if (!name) {
            counts.skipped += 1;
            continue;
          }
          const normName = normalizeLookupKey(name);
          const mergeKey = `${type}:${normName}`;
          if (existingCatByKey.has(mergeKey)) {
            if (oldId) categoryIdMap.set(oldId, existingCatByKey.get(mergeKey)!);
            counts.skipped += 1;
            continue;
          }
          const budgetMinor =
            raw.budget !== null && raw.budget !== undefined && raw.budget !== ''
              ? toMinorSafe(raw.budget, defaultCurrency, false)
              : null;
          const [created] = await CategoryModel.create(
            [
              {
                userId,
                name: name.slice(0, 48),
                normalizedName: normName,
                type,
                icon: pickEnum<CategoryIconKey>(raw.icon, CATEGORY_ICON_KEYS, 'folder'),
                color: pickEnum<CategoryTone>(raw.color, CATEGORY_COLOR_KEYS, 'sky'),
                parentId: null,
                budget: budgetMinor,
                isDefault: Boolean(raw.isDefault),
                isArchived: Boolean(raw.isArchived),
                sortOrder: raw.sortOrder
                  ? Math.max(0, safeInt(raw.sortOrder, 0))
                  : counts.categories,
              },
            ],
            { session },
          );
          const newId = String(created._id);
          if (oldId) categoryIdMap.set(oldId, newId);
          existingCatByKey.set(mergeKey, newId);
          const parentRef = raw.parentId ?? raw.parentCategory;
          if (parentRef) {
            pendingCategoryParents.push({ childId: newId, type, parentRef });
          }
          importedRecords.push({
            collection: 'categories',
            recordId: newId,
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.categories += 1;
        } catch (err) {
          if (!isDuplicateKeyError(err)) {
            addWarning(
              `Skipped category: ${err instanceof Error ? err.message : 'invalid record'}`,
            );
          }
          counts.skipped += 1;
        }
      }

      for (const link of pendingCategoryParents) {
        const parentId = await resolveOrCreateCategory(link.parentRef, link.type);
        if (parentId && parentId !== link.childId) {
          await CategoryModel.updateOne(
            { _id: link.childId, userId },
            { $set: { parentId } },
            { session },
          ).exec();
        }
      }

      // 2a. Sync monthly BudgetModel rows for restored expense categories that specify a budget
      // (unless the backup already includes an explicit budget entry for that category)
      const explicitBudgetCatKeys = new Set<string>();
      for (const rawBud of backup.data.budgets ?? []) {
        const catRef = jsonValueToString(rawBud.categoryId ?? rawBud.category);
        if (catRef) {
          explicitBudgetCatKeys.add(normalizeLookupKey(catRef));
        }
      }
      for (const rawCat of backup.data.categories) {
        const catType =
          normalizeCategoryType(jsonValueToString(rawCat.type)) === 'income' ? 'income' : 'expense';
        if (catType !== 'expense') continue;
        const budgetMinor =
          rawCat.budget !== null && rawCat.budget !== undefined && rawCat.budget !== ''
            ? toMinorSafe(rawCat.budget, defaultCurrency, false)
            : 0;
        if (budgetMinor <= 0) continue;
        const oldCatId = jsonValueToString(rawCat.id);
        const catNameNorm = normalizeLookupKey(jsonValueToString(rawCat.name));
        if (
          (oldCatId && explicitBudgetCatKeys.has(normalizeLookupKey(oldCatId))) ||
          (catNameNorm && explicitBudgetCatKeys.has(catNameNorm))
        ) {
          continue;
        }
        const resolvedCatId =
          (oldCatId && categoryIdMap.get(oldCatId)) ||
          (catNameNorm && existingCatByKey.get(`expense:${catNameNorm}`)) ||
          null;
        if (!resolvedCatId) continue;
        const existsBudget = await BudgetModel.findOne({
          userId,
          categoryId: resolvedCatId,
          period: 'monthly',
          deletedAt: null,
        })
          .session(session ?? null)
          .lean()
          .exec();
        if (!existsBudget) {
          const [createdBud] = await BudgetModel.create(
            [
              {
                userId,
                categoryId: resolvedCatId,
                period: 'monthly',
                amount: budgetMinor,
                alertThreshold: 80,
                thresholdAlertSentMonth: null,
                exceededAlertSentMonth: null,
              },
            ],
            { session },
          );
          importedRecords.push({
            collection: 'budgets',
            recordId: String(createdBud._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.budgets += 1;
        }
      }

      // 2b. Tags
      for (const raw of backup.data.tags ?? []) {
        try {
          const name = jsonValueToString(raw.name).slice(0, 32);
          if (!name) {
            counts.skipped += 1;
            continue;
          }
          const normalizedName = normalizeLookupKey(name);
          const existing = await TagModel.findOne({ userId, normalizedName, deletedAt: null })
            .session(session ?? null)
            .lean()
            .exec();
          if (existing) {
            counts.skipped += 1;
            continue;
          }
          const [created] = await TagModel.create(
            [
              {
                userId,
                name,
                normalizedName,
                color: pickEnum<CategoryTone>(raw.color, CATEGORY_COLOR_KEYS, 'sky'),
              },
            ],
            { session },
          );
          importedRecords.push({
            collection: 'tags',
            recordId: String(created._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.tags += 1;
        } catch (err) {
          if (!isDuplicateKeyError(err)) {
            addWarning(`Skipped tag: ${err instanceof Error ? err.message : 'invalid record'}`);
          }
          counts.skipped += 1;
        }
      }

      const ensureFallbackAccount = async (): Promise<string | null> => {
        const first =
          Array.from(accountIdMap.values())[0] ?? Array.from(existingAccByName.values())[0];
        if (first) return first;
        return resolveOrCreateAccount('Imported Account');
      };

      const ensureFallbackCategory = async (type: 'income' | 'expense'): Promise<string | null> => {
        const existing = Array.from(existingCatByKey.entries()).find(([k]) =>
          k.startsWith(`${type}:`),
        )?.[1];
        if (existing) return existing;
        return resolveOrCreateCategory(type === 'income' ? 'Other Income' : 'General', type);
      };

      const shouldApplyBalanceDeltas =
        input.applyBalanceDeltas !== undefined
          ? input.applyBalanceDeltas
          : backup.data.accounts.length === 0;
      const restoreBalanceDeltas = new Map<string, number>();
      const restoreImportedTags = new Set<string>();

      // 2c. Transfers (between accounts)
      for (const raw of backup.data.transfers ?? []) {
        try {
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const amountMinor = toMinorSafe(raw.amountMinor ?? raw.amount, currency, false);
          if (amountMinor <= 0) {
            counts.skipped += 1;
            continue;
          }
          const fromAccountId = await resolveOrCreateAccount(raw.fromAccountId ?? raw.fromAccount);
          const toAccountId = await resolveOrCreateAccount(raw.toAccountId ?? raw.toAccount);
          if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
            counts.skipped += 1;
            continue;
          }
          const feeMinor = toMinorSafe(raw.feeMinor ?? raw.fee, currency, false);
          const [created] = await TransferModel.create(
            [
              {
                userId,
                fromAccountId,
                toAccountId,
                amountMinor,
                feeMinor,
                currency,
                note: jsonValueToString(raw.note ?? raw.notes).slice(0, 240),
                occurredAt: safeDate(raw.occurredAt ?? raw.date),
              },
            ],
            { session },
          );
          if (shouldApplyBalanceDeltas) {
            restoreBalanceDeltas.set(
              fromAccountId,
              (restoreBalanceDeltas.get(fromAccountId) ?? 0) - (amountMinor + feeMinor),
            );
            restoreBalanceDeltas.set(
              toAccountId,
              (restoreBalanceDeltas.get(toAccountId) ?? 0) + amountMinor,
            );
            importedRecords.push(
              {
                collection: 'transfers',
                recordId: String(created._id),
                accountId: fromAccountId,
                balanceDeltaMinor: -(amountMinor + feeMinor),
              },
              {
                collection: 'transfers',
                recordId: String(created._id),
                accountId: toAccountId,
                balanceDeltaMinor: amountMinor,
              },
            );
          } else {
            importedRecords.push({
              collection: 'transfers',
              recordId: String(created._id),
              accountId: null,
              balanceDeltaMinor: 0,
            });
          }
          affectedAccountIds.add(fromAccountId);
          affectedAccountIds.add(toAccountId);
          affectedDates.push(safeDate(raw.occurredAt ?? raw.date));
          counts.transfers += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped transfer: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      // 2d. Balance Adjustments
      for (const raw of backup.data.balanceAdjustments ?? []) {
        try {
          const accountId = await resolveOrCreateAccount(raw.accountId ?? raw.account);
          if (!accountId) {
            counts.skipped += 1;
            continue;
          }
          const prev = toMinorSafe(raw.previousBalanceMinor, defaultCurrency, true);
          const next = toMinorSafe(raw.newBalanceMinor, defaultCurrency, true);
          const delta =
            raw.deltaMinor !== undefined
              ? toMinorSafe(raw.deltaMinor, defaultCurrency, true)
              : next - prev;
          const [created] = await BalanceAdjustmentModel.create(
            [
              {
                userId,
                accountId,
                previousBalanceMinor: prev,
                newBalanceMinor: next,
                deltaMinor: delta,
                reason: (jsonValueToString(raw.reason) || 'Restored Balance Adjustment').slice(
                  0,
                  240,
                ),
                performedAt: safeDate(raw.performedAt ?? raw.date),
              },
            ],
            { session },
          );
          affectedAccountIds.add(accountId);
          importedRecords.push({
            collection: 'balance_adjustments',
            recordId: String(created._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.balanceAdjustments += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(
            `Skipped balance adjustment: ${err instanceof Error ? err.message : 'invalid record'}`,
          );
        }
      }

      // 3. Income
      for (const raw of backup.data.income) {
        try {
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const amount = toMinorSafe(raw.amount, currency, false);
          if (amount <= 0) {
            counts.skipped += 1;
            continue;
          }
          const accountId =
            (await resolveOrCreateAccount(raw.accountId ?? raw.account)) ??
            (await ensureFallbackAccount());
          const categoryId =
            (await resolveOrCreateCategory(raw.categoryId ?? raw.category, 'income')) ??
            (await ensureFallbackCategory('income'));
          if (!accountId || !categoryId) {
            counts.skipped += 1;
            continue;
          }
          const tags = Array.isArray(raw.tags)
            ? raw.tags.map(jsonValueToString).filter(Boolean).slice(0, 10)
            : typeof raw.tags === 'string'
              ? raw.tags
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .slice(0, 10)
              : [];
          const incomeStatus = pickEnum<IncomeStatus>(
            normalizeIncomeStatus(jsonValueToString(raw.status)),
            INCOME_STATUSES,
            'received',
          );
          const oldId = jsonValueToString(raw.id);
          const incomeDate = safeDate(raw.date);
          affectedDates.push(incomeDate);
          affectedAccountIds.add(accountId);
          const incomeIsRecurring = Boolean(raw.isRecurring) || Boolean(raw.recurrenceRule);
          const incomeRecurrence = incomeIsRecurring
            ? buildRecurrenceRulePayload(
                raw.recurrenceRule ?? { frequency: raw.recurrenceFrequency ?? 'monthly' },
                incomeDate,
              )
            : null;
          const [created] = await IncomeModel.create(
            [
              {
                userId,
                accountId,
                categoryId,
                amount,
                currency,
                date: incomeDate,
                title: (jsonValueToString(raw.title ?? raw.source) || 'Restored Income').slice(
                  0,
                  120,
                ),
                notes: jsonValueToString(raw.notes).slice(0, 1000),
                tags,
                status: incomeStatus,
                attachments: [],
                isRecurring: incomeIsRecurring,
                recurrenceRule: incomeRecurrence,
              },
            ],
            { session },
          );
          const newIncomeId = String(created._id);
          if (oldId) incomeIdMap.set(oldId, newIncomeId);
          const incomeDelta = shouldApplyBalanceDeltas && incomeStatus === 'received' ? amount : 0;
          if (incomeDelta !== 0) {
            restoreBalanceDeltas.set(
              accountId,
              (restoreBalanceDeltas.get(accountId) ?? 0) + incomeDelta,
            );
          }
          for (const tag of tags) restoreImportedTags.add(tag);
          importedRecords.push({
            collection: 'incomes',
            recordId: newIncomeId,
            accountId: incomeDelta !== 0 ? accountId : null,
            balanceDeltaMinor: incomeDelta,
          });
          counts.income += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(
            `Skipped income row: ${err instanceof Error ? err.message : 'invalid record'}`,
          );
        }
      }

      // 4. Expenses
      for (const raw of backup.data.expenses) {
        try {
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const amount = toMinorSafe(raw.amount, currency, false);
          if (amount <= 0) {
            counts.skipped += 1;
            continue;
          }
          const accountId =
            (await resolveOrCreateAccount(raw.accountId ?? raw.account)) ??
            (await ensureFallbackAccount());
          const categoryId =
            (await resolveOrCreateCategory(raw.categoryId ?? raw.category, 'expense')) ??
            (await ensureFallbackCategory('expense'));
          if (!accountId || !categoryId) {
            counts.skipped += 1;
            continue;
          }
          const merchant = (
            jsonValueToString(raw.merchant ?? raw.title ?? raw.source) || 'Restored Expense'
          ).slice(0, 120);
          const tags = Array.isArray(raw.tags)
            ? raw.tags.map(jsonValueToString).filter(Boolean).slice(0, 10)
            : typeof raw.tags === 'string'
              ? raw.tags
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .slice(0, 10)
              : [];
          const oldId = jsonValueToString(raw.id);
          const expenseDate = safeDate(raw.date);
          affectedDates.push(expenseDate);
          affectedAccountIds.add(accountId);
          const subCategoryId =
            raw.subCategoryId || raw.subCategory
              ? await resolveOrCreateCategory(raw.subCategoryId ?? raw.subCategory, 'expense')
              : null;
          const expenseIsRecurring = Boolean(raw.isRecurring) || Boolean(raw.recurrenceRule);
          const expenseRecurrence = expenseIsRecurring
            ? buildRecurrenceRulePayload(
                raw.recurrenceRule ?? { frequency: raw.recurrenceFrequency ?? 'monthly' },
                expenseDate,
              )
            : null;
          const [created] = await ExpenseModel.create(
            [
              {
                userId,
                accountId,
                categoryId,
                subCategoryId,
                amount,
                currency,
                date: expenseDate,
                merchant,
                normalizedMerchant: normalizeMerchantKey(merchant),
                notes: jsonValueToString(raw.notes).slice(0, 1000),
                tags,
                paymentMethod: pickEnum<PaymentMethod>(
                  normalizePaymentMethod(jsonValueToString(raw.paymentMethod)),
                  PAYMENT_METHODS,
                  'upi',
                ),
                isRecurring: expenseIsRecurring,
                recurrenceRule: expenseRecurrence,
                isSplit: Boolean(raw.isSplit),
                attachments: [],
                groupExpenseId: null,
              },
            ],
            { session },
          );
          const newExpenseId = String(created._id);
          if (oldId) expenseIdMap.set(oldId, newExpenseId);
          const expenseDelta = shouldApplyBalanceDeltas ? -amount : 0;
          if (expenseDelta !== 0) {
            restoreBalanceDeltas.set(
              accountId,
              (restoreBalanceDeltas.get(accountId) ?? 0) + expenseDelta,
            );
          }
          for (const tag of tags) restoreImportedTags.add(tag);
          importedRecords.push({
            collection: 'expenses',
            recordId: newExpenseId,
            accountId: expenseDelta !== 0 ? accountId : null,
            balanceDeltaMinor: expenseDelta,
          });
          counts.expenses += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(
            `Skipped expense row: ${err instanceof Error ? err.message : 'invalid record'}`,
          );
        }
      }

      // 5. Budgets
      for (const raw of backup.data.budgets) {
        try {
          const catRef = raw.categoryId ?? raw.category;
          const catStr = jsonValueToString(catRef);
          const mappedCatId =
            !catStr || normalizeLookupKey(catStr) === 'overall'
              ? null
              : await resolveOrCreateCategory(catRef, 'expense');
          const amount = toMinorSafe(raw.amount, defaultCurrency, false);
          if (amount <= 0) {
            counts.skipped += 1;
            continue;
          }
          const exists = await BudgetModel.findOne({
            userId,
            categoryId: mappedCatId,
            period: 'monthly',
            deletedAt: null,
          })
            .session(session ?? null)
            .lean()
            .exec();
          if (exists) {
            counts.skipped += 1;
            continue;
          }
          const [created] = await BudgetModel.create(
            [
              {
                userId,
                categoryId: mappedCatId,
                period: 'monthly',
                amount,
                alertThreshold: Math.min(99, Math.max(50, safeInt(raw.alertThreshold, 80))),
              },
            ],
            { session },
          );
          if (mappedCatId) {
            await CategoryModel.updateOne(
              { _id: mappedCatId, userId, deletedAt: null },
              { $set: { budget: amount } },
              { session },
            ).exec();
          }
          importedRecords.push({
            collection: 'budgets',
            recordId: String(created._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.budgets += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped budget: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      // 5b. Bills & Bill Payments
      for (const raw of backup.data.bills ?? []) {
        try {
          const oldId = jsonValueToString(raw.id);
          const name = jsonValueToString(raw.name).slice(0, 120);
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const amount = toMinorSafe(raw.amount, currency, false);
          if (!name || amount <= 0) {
            counts.skipped += 1;
            continue;
          }
          const linkedAccountId =
            raw.accountId || raw.account
              ? await resolveOrCreateAccount(raw.accountId ?? raw.account)
              : null;
          const linkedCategoryId =
            raw.categoryId || raw.category
              ? await resolveOrCreateCategory(raw.categoryId ?? raw.category, 'expense')
              : null;
          const reminderDaysBefore = Array.isArray(raw.reminderDaysBefore)
            ? raw.reminderDaysBefore
                .map((d) => safeInt(d, -1))
                .filter((d) => d >= 0 && d <= 60)
                .slice(0, 6)
            : [3, 1];
          const priceHistory = Array.isArray(raw.priceHistory)
            ? raw.priceHistory
                .filter(isPlainObject)
                .map((p) => ({
                  previousAmount: Math.max(1, toMinorSafe(p.previousAmount, currency, false)),
                  newAmount: Math.max(1, toMinorSafe(p.newAmount, currency, false)),
                  changedAt: safeDate(p.changedAt),
                  note: jsonValueToString(p.note).slice(0, 240),
                }))
                .filter((p) => p.previousAmount > 0 && p.newAmount > 0)
            : [];
          const dueDateOverrides = Array.isArray(raw.dueDateOverrides)
            ? raw.dueDateOverrides
                .filter(isPlainObject)
                .map((o) => ({
                  originalDueDateKey: jsonValueToString(o.originalDueDateKey).slice(0, 16),
                  rescheduledDate: safeDate(o.rescheduledDate),
                  updatedAt: safeDate(o.updatedAt),
                  note: jsonValueToString(o.note).slice(0, 240),
                }))
                .filter((o) => o.originalDueDateKey.length > 0)
            : [];
          const [created] = await BillModel.create(
            [
              {
                userId,
                name,
                normalizedName: normalizeLookupKey(name),
                type: pickEnum<BillType>(raw.type, BILL_TYPES, 'utility'),
                amount,
                amountType: pickEnum<BillAmountMode>(raw.amountType, BILL_AMOUNT_MODES, 'fixed'),
                currency,
                frequency: pickEnum<BillFrequency>(raw.frequency, BILL_FREQUENCIES, 'monthly'),
                customIntervalDays: raw.customIntervalDays
                  ? Math.min(365, Math.max(1, safeInt(raw.customIntervalDays, 30)))
                  : null,
                dueDay: raw.dueDay ? Math.min(31, Math.max(1, safeInt(raw.dueDay, 1))) : null,
                dueDate: raw.dueDate ? safeDate(raw.dueDate) : null,
                reminderDaysBefore,
                accountId: linkedAccountId,
                categoryId: linkedCategoryId,
                autoPay: Boolean(raw.autoPay),
                status: pickEnum<BillStatus>(raw.status, BILL_STATUSES, 'active'),
                startDate: safeDate(raw.startDate),
                endDate: raw.endDate ? safeDate(raw.endDate) : null,
                provider: jsonValueToString(raw.provider).slice(0, 100),
                notes: jsonValueToString(raw.notes).slice(0, 1000),
                url: jsonValueToString(raw.url).slice(0, 500),
                priceHistory,
                dueDateOverrides,
              },
            ],
            { session },
          );
          const newId = String(created._id);
          if (oldId) billIdMap.set(oldId, newId);
          billCurrencyById.set(newId, currency);
          importedRecords.push({
            collection: 'bills',
            recordId: newId,
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.bills += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped bill: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      for (const raw of backup.data.billPayments ?? []) {
        try {
          const billId = await resolveBillId(raw);
          const parentBillCurrency = billId ? billCurrencyById.get(billId) : undefined;
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            parentBillCurrency ?? defaultCurrency,
          );
          const amount = toMinorSafe(raw.amount, currency, false);
          const dueDate = safeDate(raw.dueDate);
          const dueDateKey = jsonValueToString(raw.dueDateKey) || isoDateOnly(dueDate);
          if (!billId || amount <= 0 || !dueDateKey) {
            counts.skipped += 1;
            continue;
          }
          const exists = await BillPaymentModel.findOne({
            userId,
            billId,
            dueDateKey,
            deletedAt: null,
          })
            .session(session ?? null)
            .lean()
            .exec();
          if (exists) {
            counts.skipped += 1;
            continue;
          }
          const rawExpenseId = jsonValueToString(raw.expenseId);
          const remappedExpenseId = rawExpenseId ? (expenseIdMap.get(rawExpenseId) ?? null) : null;
          const [created] = await BillPaymentModel.create(
            [
              {
                userId,
                billId,
                dueDate,
                dueDateKey,
                paidDate: raw.paidDate ? safeDate(raw.paidDate) : null,
                amount,
                currency,
                expenseId: remappedExpenseId,
                status: pickEnum<BillPaymentStatus>(raw.status, BILL_PAYMENT_STATUSES, 'upcoming'),
                snoozedUntil: raw.snoozedUntil ? safeDate(raw.snoozedUntil) : null,
                notes: jsonValueToString(raw.notes).slice(0, 500),
              },
            ],
            { session },
          );
          importedRecords.push({
            collection: 'bill_payments',
            recordId: String(created._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.billPayments += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(
            `Skipped bill payment: ${err instanceof Error ? err.message : 'invalid record'}`,
          );
        }
      }

      // 6. Loans & Loan Payments
      for (const raw of backup.data.loans) {
        try {
          const oldId = jsonValueToString(raw.id);
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const principal = toMinorSafe(raw.principal, currency, false);
          const cp = (raw.counterparty ?? {}) as Record<string, unknown>;
          const cpName = jsonValueToString(cp.name ?? raw.counterpartyName);
          if (principal <= 0 || !cpName) {
            counts.skipped += 1;
            continue;
          }
          const dir =
            normalizeLoanDirection(jsonValueToString(raw.direction)) === 'borrowed'
              ? 'borrowed'
              : 'lent';
          const interestType = pickEnum<LoanInterestType>(
            normalizeLoanInterestType(jsonValueToString(raw.interestType)),
            LOAN_INTEREST_TYPES,
            'none',
          );
          const interestRate =
            interestType === 'none'
              ? 0
              : Math.min(200, Math.max(0, safeNumber(raw.interestRate, 0)));
          const emiSource = isPlainObject(raw.emi)
            ? raw.emi
            : raw.totalInstallments || raw.emiAmount
              ? {
                  amount: raw.emiAmount,
                  frequency: raw.emiFrequency,
                  totalInstallments: raw.totalInstallments,
                }
              : null;
          const emiObj = emiSource
            ? (() => {
                const frequency = pickEnum<LoanEmiFrequency>(
                  emiSource.frequency,
                  LOAN_EMI_FREQUENCIES,
                  'monthly',
                );
                const totalInstallments = Math.max(1, safeInt(emiSource.totalInstallments, 1));
                const explicitAmt = Math.max(0, toMinorSafe(emiSource.amount, currency, false));
                return {
                  amount:
                    explicitAmt > 0
                      ? explicitAmt
                      : calculateEmiMinor({
                          principalMinor: principal,
                          annualRatePercent: interestRate,
                          totalInstallments,
                          frequency,
                        }),
                  frequency,
                  totalInstallments,
                };
              })()
            : null;
          const [created] = await LoanModel.create(
            [
              {
                userId,
                direction: dir,
                counterparty: {
                  name: cpName,
                  normalizedName: normalizeLookupKey(cpName),
                  phone: jsonValueToString(cp.phone ?? raw.counterpartyPhone) || null,
                  email: jsonValueToString(cp.email ?? raw.counterpartyEmail) || null,
                },
                principal,
                currency,
                interestType,
                interestRate,
                startDate: safeDate(raw.startDate),
                dueDate: raw.dueDate ? safeDate(raw.dueDate) : null,
                status: pickEnum<LoanStatus>(
                  normalizeLoanStatus(jsonValueToString(raw.status)),
                  LOAN_STATUSES,
                  'active',
                ),
                emi: emiObj,
                notifyCounterpartyOnOverdue: Boolean(raw.notifyCounterpartyOnOverdue),
                lastOverdueNotifiedAt: raw.lastOverdueNotifiedAt
                  ? safeDate(raw.lastOverdueNotifiedAt)
                  : null,
                notes: jsonValueToString(raw.notes),
              },
            ],
            { session },
          );
          const newId = String(created._id);
          if (oldId) loanIdMap.set(oldId, newId);
          loanCurrencyById.set(newId, currency);
          importedRecords.push({
            collection: 'loans',
            recordId: newId,
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.loans += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped loan: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      for (const raw of backup.data.loanPayments) {
        try {
          const loanId = await resolveLoanId(raw);
          let parentLoanCurrency = loanId ? loanCurrencyById.get(loanId) : undefined;
          if (loanId && !parentLoanCurrency) {
            const parentLoan = await LoanModel.findOne({ _id: loanId, userId })
              .select('currency')
              .session(session ?? null)
              .lean()
              .exec();
            if (parentLoan?.currency) {
              parentLoanCurrency = parentLoan.currency;
              loanCurrencyById.set(loanId, parentLoan.currency);
            }
          }
          const paymentCurrency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            parentLoanCurrency ?? defaultCurrency,
          );
          const amount = toMinorSafe(raw.amount, paymentCurrency, false);
          if (!loanId || amount <= 0) {
            counts.skipped += 1;
            continue;
          }
          const linkedAccountId =
            raw.accountId || raw.account
              ? await resolveOrCreateAccount(raw.accountId ?? raw.account)
              : null;
          const rawLinkedKind = jsonValueToString(raw.linkedTransactionKind);
          const rawLinkedTxId = jsonValueToString(raw.linkedTransactionId);
          const remappedLinkedTxId =
            rawLinkedKind === 'income' && rawLinkedTxId
              ? (incomeIdMap.get(rawLinkedTxId) ?? null)
              : rawLinkedKind === 'expense' && rawLinkedTxId
                ? (expenseIdMap.get(rawLinkedTxId) ?? null)
                : null;
          const [created] = await LoanPaymentModel.create(
            [
              {
                userId,
                loanId,
                amount,
                date: safeDate(raw.date),
                accountId: linkedAccountId,
                type: pickEnum<LoanPaymentType>(raw.type, LOAN_PAYMENT_TYPES, 'full'),
                notes: jsonValueToString(raw.notes),
                linkedTransactionKind: remappedLinkedTxId
                  ? (rawLinkedKind as 'income' | 'expense')
                  : null,
                linkedTransactionId: remappedLinkedTxId,
              },
            ],
            { session },
          );
          importedRecords.push({
            collection: 'loan_payments',
            recordId: String(created._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.loanPayments += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(
            `Skipped loan payment: ${err instanceof Error ? err.message : 'invalid record'}`,
          );
        }
      }

      // 7. Investments, Investment Transactions & Watchlist
      const txHoldingRefs = new Set<string>();
      const txHoldingSymbols = new Set<string>();
      for (const txRaw of backup.data.investmentTransactions ?? []) {
        const ref = jsonValueToString(txRaw.holdingId);
        if (ref) txHoldingRefs.add(ref);
        const sym = jsonValueToString(txRaw._holdingSymbol ?? txRaw.symbol).toUpperCase();
        if (sym) txHoldingSymbols.add(sym);
      }

      for (const raw of backup.data.holdings) {
        try {
          const oldId = jsonValueToString(raw.id);
          const symbol = jsonValueToString(raw.symbol).toUpperCase();
          const name = jsonValueToString(raw.name);
          if (!symbol || !name) {
            counts.skipped += 1;
            continue;
          }
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const avgBuyPrice = toMinorSafe(raw.avgBuyPrice, currency, false);
          const linkedAccId =
            raw.accountId || raw.account
              ? await resolveOrCreateAccount(raw.accountId ?? raw.account)
              : null;
          const fixedReturnSource = isPlainObject(raw.fixedReturn)
            ? raw.fixedReturn
            : raw.annualRatePercent !== undefined && raw.annualRatePercent !== ''
              ? {
                  annualRatePercent: raw.annualRatePercent,
                  startDate: raw.startDate,
                  maturityDate: raw.maturityDate,
                  compoundingFrequency: raw.compoundingFrequency,
                  monthlyInstallmentMinor: raw.monthlyInstallment,
                }
              : null;
          const fixedReturnObj = fixedReturnSource
            ? {
                annualRatePercent: Math.min(
                  50,
                  Math.max(0, safeNumber(fixedReturnSource.annualRatePercent, 0)),
                ),
                startDate: safeDate(fixedReturnSource.startDate),
                maturityDate: fixedReturnSource.maturityDate
                  ? safeDate(fixedReturnSource.maturityDate)
                  : null,
                compoundingFrequency: pickEnum<CompoundingFrequency>(
                  fixedReturnSource.compoundingFrequency,
                  COMPOUNDING_FREQUENCIES,
                  'quarterly',
                ),
                monthlyInstallmentMinor:
                  fixedReturnSource.monthlyInstallmentMinor !== null &&
                  fixedReturnSource.monthlyInstallmentMinor !== undefined &&
                  fixedReturnSource.monthlyInstallmentMinor !== ''
                    ? toMinorSafe(fixedReturnSource.monthlyInstallmentMinor, currency, false)
                    : null,
              }
            : null;
          const sipSource = isPlainObject(raw.sip)
            ? raw.sip
            : raw.sipAmount !== undefined && raw.sipAmount !== ''
              ? {
                  amountMinor: raw.sipAmount,
                  frequency: raw.sipFrequency,
                  dayOfMonth: raw.sipDayOfMonth,
                  active: raw.sipActive,
                  autoPostAccount: raw.account,
                }
              : null;
          const sipAutoPostAcc =
            sipSource && (sipSource.autoPostAccountId || sipSource.autoPostAccount)
              ? await resolveOrCreateAccount(
                  sipSource.autoPostAccountId ?? sipSource.autoPostAccount,
                )
              : null;
          const sipAmtMinor = sipSource ? toMinorSafe(sipSource.amountMinor, currency, false) : 0;
          const sipFreq = sipSource
            ? pickEnum<SipFrequency>(sipSource.frequency, SIP_FREQUENCIES, 'monthly')
            : 'monthly';
          const sipDay = sipSource
            ? Math.min(28, Math.max(1, safeInt(sipSource.dayOfMonth, 5)))
            : 5;
          const sipSeedDate = new Date();
          sipSeedDate.setUTCDate(sipDay);
          const sipObj =
            sipSource && sipAmtMinor > 0
              ? {
                  amountMinor: sipAmtMinor,
                  frequency: sipFreq,
                  dayOfMonth: sipDay,
                  nextRunAt: sipSource.nextRunAt
                    ? safeDate(sipSource.nextRunAt)
                    : advanceSipDate(sipSeedDate, sipFreq, sipDay),
                  active: sipSource.active !== false && sipSource.active !== 'false',
                  autoPostAccountId: sipAutoPostAcc,
                }
              : null;
          const [created] = await HoldingModel.create(
            [
              {
                userId,
                assetType: pickEnum<AssetType>(
                  normalizeAssetType(jsonValueToString(raw.assetType)),
                  ASSET_TYPES,
                  'stock',
                ),
                symbol,
                name,
                exchange: jsonValueToString(raw.exchange).toUpperCase(),
                quantity: Math.max(0, safeNumber(raw.quantity, 0)),
                avgBuyPrice,
                currency,
                accountId: linkedAccId,
                notes: jsonValueToString(raw.notes),
                fixedReturn: fixedReturnObj,
                sip: sipObj,
                lossAlertThresholdPercent:
                  raw.lossAlertThresholdPercent !== null &&
                  raw.lossAlertThresholdPercent !== undefined &&
                  raw.lossAlertThresholdPercent !== ''
                    ? Math.min(100, Math.max(0, safeNumber(raw.lossAlertThresholdPercent, 0)))
                    : null,
                autoPostIncome: Boolean(raw.autoPostIncome),
              },
            ],
            { session },
          );
          const newId = String(created._id);
          if (oldId) holdingIdMap.set(oldId, newId);
          holdingCurrencyById.set(newId, currency);
          importedRecords.push({
            collection: 'investment_holdings',
            recordId: newId,
            accountId: null,
            balanceDeltaMinor: 0,
          });
          const hasBackupTx = (oldId && txHoldingRefs.has(oldId)) || txHoldingSymbols.has(symbol);
          const restoredQty = Math.max(0, safeNumber(raw.quantity, 0));
          if (!hasBackupTx && restoredQty > 0 && avgBuyPrice > 0) {
            const [initTx] = await InvestmentTransactionModel.create(
              [
                {
                  userId,
                  holdingId: newId,
                  type: 'buy',
                  quantity: restoredQty,
                  price: avgBuyPrice,
                  fees: 0,
                  date: fixedReturnObj?.startDate ?? safeDate(raw.createdAt),
                  accountId: linkedAccId,
                  notes: 'Initial position (restored)',
                  linkedIncomeId: null,
                  deletedAt: null,
                },
              ],
              { session },
            );
            importedRecords.push({
              collection: 'investment_transactions',
              recordId: String(initTx._id),
              accountId: null,
              balanceDeltaMinor: 0,
            });
            counts.investmentTransactions += 1;
          }
          counts.holdings += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped holding: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      for (const raw of backup.data.investmentTransactions) {
        try {
          const holdingId = await resolveHoldingId(raw);
          let parentHoldingCurrency = holdingId ? holdingCurrencyById.get(holdingId) : undefined;
          if (holdingId && !parentHoldingCurrency) {
            const parentHolding = await HoldingModel.findOne({ _id: holdingId, userId })
              .select('currency')
              .session(session ?? null)
              .lean()
              .exec();
            if (parentHolding?.currency) {
              parentHoldingCurrency = parentHolding.currency;
              holdingCurrencyById.set(holdingId, parentHolding.currency);
            }
          }
          const txCurrency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            parentHoldingCurrency ?? defaultCurrency,
          );
          const price = toMinorSafe(raw.price, txCurrency, false);
          if (!holdingId || price <= 0) {
            counts.skipped += 1;
            continue;
          }
          const linkedAccountId =
            raw.accountId || raw.account
              ? await resolveOrCreateAccount(raw.accountId ?? raw.account)
              : null;
          const rawLinkedIncomeId = jsonValueToString(raw.linkedIncomeId);
          const remappedLinkedIncomeId = rawLinkedIncomeId
            ? (incomeIdMap.get(rawLinkedIncomeId) ?? null)
            : null;
          const [created] = await InvestmentTransactionModel.create(
            [
              {
                userId,
                holdingId,
                type: pickEnum<InvestmentTransactionType>(
                  raw.type,
                  INVESTMENT_TRANSACTION_TYPES,
                  'buy',
                ),
                quantity: Math.max(0, safeNumber(raw.quantity, 0)),
                price,
                fees: toMinorSafe(raw.fees, txCurrency, false),
                date: safeDate(raw.date),
                accountId: linkedAccountId,
                notes: jsonValueToString(raw.notes),
                linkedIncomeId: remappedLinkedIncomeId,
              },
            ],
            { session },
          );
          importedRecords.push({
            collection: 'investment_transactions',
            recordId: String(created._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.investmentTransactions += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(
            `Skipped investment txn: ${err instanceof Error ? err.message : 'invalid record'}`,
          );
        }
      }

      // 7b. Investment Watchlist
      if ((backup.data.watchlist?.length ?? 0) > 0) {
        try {
          const rawWatch = backup.data.watchlist[0];
          const rawSymbols = Array.isArray(rawWatch.symbols) ? rawWatch.symbols : [];
          const symbols = rawSymbols
            .filter(isPlainObject)
            .map((s) => ({
              symbol: jsonValueToString(s.symbol).toUpperCase(),
              name: jsonValueToString(s.name).slice(0, 140),
              assetType: pickEnum<AssetType>(
                normalizeAssetType(jsonValueToString(s.assetType)),
                ASSET_TYPES,
                'stock',
              ),
              exchange: (jsonValueToString(s.exchange) || 'NSE').toUpperCase(),
              currency: pickEnum<CurrencyCode>(
                jsonValueToString(s.currency).toUpperCase(),
                SUPPORTED_CURRENCY_CODES,
                defaultCurrency,
              ),
              addedAt: safeDate(s.addedAt),
            }))
            .filter((s) => s.symbol && s.name);

          if (symbols.length > 0) {
            let finalSymbols = symbols;
            if (mode === 'merge') {
              const existingWatch = await WatchlistModel.findOne({ userId, deletedAt: null })
                .session(session ?? null)
                .lean()
                .exec();
              const merged = new Map<string, (typeof symbols)[number]>();
              for (const s of existingWatch?.symbols ?? []) {
                merged.set(
                  `${s.assetType}:${s.symbol.toUpperCase()}:${s.exchange.toUpperCase()}`,
                  s,
                );
              }
              for (const s of symbols) {
                const key = `${s.assetType}:${s.symbol}:${s.exchange}`;
                if (!merged.has(key)) merged.set(key, s);
              }
              finalSymbols = Array.from(merged.values()).slice(0, 50);
            }
            const doc = await WatchlistModel.findOneAndUpdate(
              { userId },
              { $set: { userId, symbols: finalSymbols, deletedAt: null } },
              { upsert: true, returnDocument: 'after', session },
            ).exec();
            importedRecords.push({
              collection: 'investment_watchlists',
              recordId: String(doc._id),
              accountId: null,
              balanceDeltaMinor: 0,
            });
            counts.watchlist += 1;
          }
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped watchlist: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      // 7c. Net Worth: Assets, Liabilities & Snapshots
      for (const raw of backup.data.assets ?? []) {
        try {
          const name = jsonValueToString(raw.name).slice(0, 120);
          if (!name) {
            counts.skipped += 1;
            continue;
          }
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const valuationHistory = Array.isArray(raw.valuationHistory)
            ? raw.valuationHistory.filter(isPlainObject).map((v) => ({
                valueMinor: toMinorSafe(v.valueMinor, currency, false),
                valuedAt: safeDate(v.valuedAt),
                source: pickEnum<ValuationSource>(v.source, VALUATION_SOURCES, 'manual'),
                notes: jsonValueToString(v.notes).slice(0, 300),
              }))
            : [];
          const assetPurchaseDate = safeDate(raw.purchaseDate);
          const [created] = await AssetModel.create(
            [
              {
                userId,
                name,
                type: pickEnum<PhysicalAssetType>(raw.type, PHYSICAL_ASSET_TYPES, 'other'),
                currency,
                purchaseDate: assetPurchaseDate,
                purchaseValue: toMinorSafe(raw.purchaseValue, currency, false),
                currentValue: toMinorSafe(raw.currentValue, currency, false),
                depreciationRate:
                  raw.depreciationRate !== null &&
                  raw.depreciationRate !== undefined &&
                  raw.depreciationRate !== ''
                    ? Math.min(100, Math.max(0, safeNumber(raw.depreciationRate, 0)))
                    : null,
                appreciationRate:
                  raw.appreciationRate !== null &&
                  raw.appreciationRate !== undefined &&
                  raw.appreciationRate !== ''
                    ? Math.min(100, Math.max(0, safeNumber(raw.appreciationRate, 0)))
                    : null,
                notes: jsonValueToString(raw.notes).slice(0, 1000),
                documents: [],
                valuationHistory,
                lastValuedAt: raw.lastValuedAt ? safeDate(raw.lastValuedAt) : assetPurchaseDate,
                aiValuationReminderEnabled: raw.aiValuationReminderEnabled !== false,
                lastValuationReminderAt: raw.lastValuationReminderAt
                  ? safeDate(raw.lastValuationReminderAt)
                  : null,
              },
            ],
            { session },
          );
          importedRecords.push({
            collection: 'assets',
            recordId: String(created._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.assets += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped asset: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      for (const raw of backup.data.liabilities ?? []) {
        try {
          const name = jsonValueToString(raw.name).slice(0, 120);
          if (!name) {
            counts.skipped += 1;
            continue;
          }
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const linkedLoanId =
            raw.linkedLoanId || raw._loanCounterpartyName ? await resolveLoanId(raw) : null;
          const [created] = await LiabilityModel.create(
            [
              {
                userId,
                name,
                type: pickEnum<LiabilityType>(raw.type, LIABILITY_TYPES, 'other'),
                currency,
                outstanding: toMinorSafe(raw.outstanding, currency, false),
                interestRate: Math.min(200, Math.max(0, safeNumber(raw.interestRate, 0))),
                emi: toMinorSafe(raw.emi, currency, false),
                linkedLoanId,
                lenderName: jsonValueToString(raw.lenderName).slice(0, 100),
                notes: jsonValueToString(raw.notes).slice(0, 1000),
              },
            ],
            { session },
          );
          importedRecords.push({
            collection: 'liabilities',
            recordId: String(created._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.liabilities += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped liability: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      for (const raw of backup.data.netWorthSnapshots ?? []) {
        try {
          const monthKey = jsonValueToString(raw.monthKey);
          if (!/^\d{4}-\d{2}$/.test(monthKey)) {
            counts.skipped += 1;
            continue;
          }
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const assetBreakdown = Array.isArray(raw.assetBreakdown)
            ? raw.assetBreakdown
                .filter(isPlainObject)
                .map((b) => ({
                  type: jsonValueToString(b.type),
                  valueMinor: toMinorSafe(b.valueMinor, currency, false),
                }))
                .filter((b) => b.type)
            : [];
          const doc = await NetWorthSnapshotModel.findOneAndUpdate(
            { userId, monthKey },
            {
              $set: {
                userId,
                monthKey,
                snapshotDate: safeDate(raw.snapshotDate),
                currency,
                accountsMinor: toMinorSafe(raw.accountsMinor, currency, true),
                creditCardDebtMinor: toMinorSafe(raw.creditCardDebtMinor, currency, false),
                investmentsMinor: toMinorSafe(raw.investmentsMinor, currency, false),
                assetsMinor: toMinorSafe(raw.assetsMinor, currency, false),
                liabilitiesMinor: toMinorSafe(raw.liabilitiesMinor, currency, false),
                borrowedLoansMinor: toMinorSafe(raw.borrowedLoansMinor, currency, false),
                totalAssetsMinor: toMinorSafe(raw.totalAssetsMinor, currency, true),
                totalLiabilitiesMinor: toMinorSafe(raw.totalLiabilitiesMinor, currency, false),
                netWorthMinor: toMinorSafe(raw.netWorthMinor, currency, true),
                assetBreakdown,
                source: pickEnum<SnapshotSource>(raw.source, SNAPSHOT_SOURCES, 'manual'),
                deletedAt: null,
              },
            },
            { upsert: true, returnDocument: 'after', session },
          ).exec();
          importedRecords.push({
            collection: 'net_worth_snapshots',
            recordId: String(doc._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.netWorthSnapshots += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(
            `Skipped net worth snapshot: ${err instanceof Error ? err.message : 'invalid record'}`,
          );
        }
      }

      // 8. Financial Goals
      for (const raw of backup.data.goals) {
        try {
          const name = jsonValueToString(raw.name);
          const currency = pickEnum<CurrencyCode>(
            jsonValueToString(raw.currency).toUpperCase(),
            SUPPORTED_CURRENCY_CODES,
            defaultCurrency,
          );
          const targetMinor = toMinorSafe(raw.targetMinor, currency, false);
          if (!name || targetMinor <= 0) {
            counts.skipped += 1;
            continue;
          }
          const linkedAccountId =
            raw.linkedAccountId || raw.linkedAccount
              ? await resolveOrCreateAccount(raw.linkedAccountId ?? raw.linkedAccount)
              : null;
          const aiPlan =
            isPlainObject(raw.aiPlan) && typeof raw.aiPlan.summary === 'string'
              ? {
                  summary: raw.aiPlan.summary,
                  monthlyRequiredMinor: toMinorSafe(
                    raw.aiPlan.monthlyRequiredMinor,
                    currency,
                    false,
                  ),
                  feasibility: pickEnum(
                    raw.aiPlan.feasibility,
                    ['comfortable', 'stretch', 'aggressive'] as const,
                    'stretch',
                  ),
                  milestones: Array.isArray(raw.aiPlan.milestones)
                    ? raw.aiPlan.milestones.filter(isPlainObject).map((m) => ({
                        label: jsonValueToString(m.label),
                        targetMinor: toMinorSafe(m.targetMinor, currency, false),
                        targetDate: jsonValueToString(m.targetDate),
                      }))
                    : [],
                  tips: Array.isArray(raw.aiPlan.tips)
                    ? raw.aiPlan.tips.map(jsonValueToString).filter(Boolean)
                    : [],
                  disclaimer: jsonValueToString(raw.aiPlan.disclaimer),
                  generatedAt:
                    jsonValueToString(raw.aiPlan.generatedAt) || new Date().toISOString(),
                }
              : null;
          const [created] = await GoalModel.create(
            [
              {
                userId,
                name: name.slice(0, 80),
                targetMinor,
                currentMinor: toMinorSafe(raw.currentMinor, currency, false),
                currency,
                deadline: safeDate(raw.deadline, new Date(Date.now() + 365 * 86_400_000)),
                linkedAccountId,
                monthlyContributionMinor: toMinorSafe(
                  raw.monthlyContributionMinor,
                  currency,
                  false,
                ),
                status: pickEnum<GoalStatus>(raw.status, GOAL_STATUSES, 'active'),
                notes: jsonValueToString(raw.notes).slice(0, 500) || null,
                aiPlan,
              },
            ],
            { session },
          );
          importedRecords.push({
            collection: 'financial_goals',
            recordId: String(created._id),
            accountId: null,
            balanceDeltaMinor: 0,
          });
          counts.goals += 1;
        } catch (err) {
          counts.skipped += 1;
          addWarning(`Skipped goal: ${err instanceof Error ? err.message : 'invalid record'}`);
        }
      }

      // Apply aggregated account balance deltas & upsert tags for restored rows
      const restoreBalanceOps = Array.from(restoreBalanceDeltas.entries())
        .filter(([, delta]) => delta !== 0)
        .map(([accountId, delta]) => ({
          updateOne: {
            filter: { _id: accountId, userId, deletedAt: null },
            update: { $inc: { currentBalance: delta } },
          },
        }));
      if (restoreBalanceOps.length > 0) {
        await AccountModel.bulkWrite(restoreBalanceOps, { session });
      }
      if (restoreImportedTags.size > 0) {
        await upsertImportedTags(userId, restoreImportedTags, session);
      }

      const totalRestored =
        counts.accounts +
        counts.transfers +
        counts.balanceAdjustments +
        counts.categories +
        counts.tags +
        counts.income +
        counts.expenses +
        counts.budgets +
        counts.bills +
        counts.billPayments +
        counts.loans +
        counts.loanPayments +
        counts.holdings +
        counts.investmentTransactions +
        counts.watchlist +
        counts.assets +
        counts.liabilities +
        counts.netWorthSnapshots +
        counts.goals;

      return importJobRepository.create(
        userId,
        {
          fileName,
          fileType: 'json',
          targetType: 'backup',
          status:
            totalRestored === 0 && counts.skipped > 0
              ? 'failed'
              : warnings.length > 0
                ? 'partial'
                : 'completed',
          counts: {
            total: totalRestored + counts.skipped,
            imported: totalRestored,
            overwritten: 0,
            skipped: counts.skipped,
            failed: 0,
          },
          importedRecords,
          createdAccountIds: [],
          createdCategoryIds: [],
          undoneAt: null,
        },
        session,
      );
    });

    await invalidateAllUserFinancialCaches(userId, affectedDates, Array.from(affectedAccountIds));

    return {
      jobId: String(jobDoc._id),
      mode,
      unitMode,
      counts,
      warnings,
      warningsCount: warnings.length,
    };
  }

  private async loadWorkspaceLookupsAndDuplicates(userId: string, targetType: ImportEntityType) {
    const [accounts, categories] = await Promise.all([
      AccountModel.find({ userId, deletedAt: null }).lean().exec(),
      CategoryModel.find({ userId, deletedAt: null }).lean().exec(),
    ]);

    const knownAccountsByKey = new Map(
      accounts.map((a) => [
        normalizeLookupKey(a.name),
        { id: String(a._id), name: a.name, type: a.type, currency: a.currency },
      ]),
    );
    const accountNameById = new Map(accounts.map((a) => [String(a._id), a.name]));

    const knownCategoriesByKey = new Map(
      categories.map((c) => [
        `${c.type}:${normalizeLookupKey(c.name)}`,
        { id: String(c._id), name: c.name, type: c.type },
      ]),
    );

    const existingDuplicateIds = new Map<string, string>();

    if (targetType === 'expenses') {
      const existing = await ExpenseModel.find({ userId, deletedAt: null })
        .select('_id date amount merchant accountId')
        .lean()
        .exec();
      for (const item of existing) {
        const key = buildDuplicateKey('expenses', {
          date: isoDateOnly(item.date),
          amountMinor: item.amount,
          merchant: item.merchant,
          accountName: accountNameById.get(item.accountId) ?? '',
        });
        if (key) existingDuplicateIds.set(key, String(item._id));
      }
    } else if (targetType === 'income') {
      const existing = await IncomeModel.find({ userId, deletedAt: null })
        .select('_id date amount title accountId')
        .lean()
        .exec();
      for (const item of existing) {
        const key = buildDuplicateKey('income', {
          date: isoDateOnly(item.date),
          amountMinor: item.amount,
          title: item.title,
          accountName: accountNameById.get(item.accountId) ?? '',
        });
        if (key) existingDuplicateIds.set(key, String(item._id));
      }
    } else if (targetType === 'accounts') {
      for (const acc of accounts) {
        const key = buildDuplicateKey('accounts', { name: acc.name, type: acc.type });
        if (key) existingDuplicateIds.set(key, String(acc._id));
      }
    } else if (targetType === 'categories') {
      for (const cat of categories) {
        const key = buildDuplicateKey('categories', { name: cat.name, type: cat.type });
        if (key) existingDuplicateIds.set(key, String(cat._id));
      }
    } else if (targetType === 'budgets') {
      const existing = await BudgetModel.find({ userId, deletedAt: null })
        .select('_id categoryId period')
        .lean()
        .exec();
      const categoryNameById = new Map(categories.map((c) => [String(c._id), c.name]));
      for (const bud of existing) {
        const key = buildDuplicateKey('budgets', {
          categoryName: bud.categoryId ? (categoryNameById.get(bud.categoryId) ?? '') : null,
          period: bud.period,
        });
        if (key) existingDuplicateIds.set(key, String(bud._id));
      }
    } else if (targetType === 'loans') {
      const existing = await LoanModel.find({ userId, deletedAt: null })
        .select('_id direction counterparty principal startDate')
        .lean()
        .exec();
      for (const loan of existing) {
        const key = buildDuplicateKey('loans', {
          direction: loan.direction,
          counterpartyName: loan.counterparty.name,
          principalMinor: loan.principal,
          startDate: isoDateOnly(loan.startDate),
        });
        if (key) existingDuplicateIds.set(key, String(loan._id));
      }
    } else if (targetType === 'investments') {
      const existing = await HoldingModel.find({ userId, deletedAt: null })
        .select('_id assetType symbol exchange name')
        .lean()
        .exec();
      for (const holding of existing) {
        const key = buildDuplicateKey('investments', {
          assetType: holding.assetType,
          symbol: holding.symbol,
          exchange: holding.exchange,
          name: holding.name,
        });
        if (key) existingDuplicateIds.set(key, String(holding._id));
      }
    }

    return {
      accounts,
      categories,
      knownAccountsByKey,
      knownCategoriesByKey,
      existingDuplicateIds,
    };
  }
}

export const importExportService = new ImportExportService();
