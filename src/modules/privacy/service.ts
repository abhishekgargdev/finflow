import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { getEnv } from '@/config/env';
import { APP_CONFIG } from '@/constants/app';
import { DATA_EXPORT_LIMITS, POLICY_VERSIONS } from '@/constants/privacy';
import { sendEmail } from '@/lib/email';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { connectToDatabase, withTransaction } from '@/lib/mongoose';
import { getRequestContext } from '@/lib/request-context';
import { createZipArchive } from '@/lib/zip';
import { AccountModel, TransferModel } from '@/modules/accounts/model';
import { AuditLogModel } from '@/modules/activity/model';
import { auditService } from '@/modules/activity/service';
import { AuthTokenModel, UserModel } from '@/modules/auth/model';
import { hashToken, verifyPassword } from '@/modules/auth/password';
import { BillModel } from '@/modules/bills/model';
import { CategoryModel, TagModel } from '@/modules/categories/model';
import { DocumentModel } from '@/modules/documents/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { IncomeModel } from '@/modules/income/model';
import { HoldingModel } from '@/modules/investments/model';
import { LoanModel } from '@/modules/loans/model';
import { AssetModel, LiabilityModel } from '@/modules/networth/model';
import { NotificationModel } from '@/modules/notifications/model';
import { PushSubscriptionModel, UserSettingsModel } from '@/modules/settings/model';
import {
  computeDeletionGraceDate,
  computeGraceDaysRemaining,
  computeRetentionCutoffs,
  neutralizeFormulaCell,
} from './calculations';
import {
  buildAccountDeletionCancelledTemplate,
  buildAccountDeletionScheduledTemplate,
} from './emails';
import { accountDeletionRepository, consentRepository } from './repository';
import type {
  AccountDeletionStatusDTO,
  BackupRestoreResultDTO,
  ConsentRecordDTO,
  DataRetentionSummaryDTO,
  RecordConsentInput,
  RestoreBackupPayload,
  ScheduleAccountDeletionInput,
} from './schema';

function sanitizeDocumentForExport(doc: Record<string, unknown>): Record<string, unknown> {
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc)) {
    if (
      key === 'passwordHash' ||
      key === 'encryptedRefreshToken' ||
      key === 'encryptedTotpSecret' ||
      key === 'backupCodes' ||
      key === '__v'
    ) {
      continue;
    }
    copy[key] = value;
  }
  return copy;
}

class PrivacyService {
  /**
   * Generates a complete self-service personal data export ZIP containing
   * structured JSON datasets plus a multi-sheet ExcelJS (.xlsx) workbook.
   */
  async exportPersonalDataZip(userId: string): Promise<{
    buffer: Buffer;
    filename: string;
    recordCount: number;
  }> {
    await connectToDatabase();
    const limit = DATA_EXPORT_LIMITS.MAX_RECORDS_PER_COLLECTION;
    const scope = { userId, deletedAt: null };

    const [
      user,
      accounts,
      categories,
      tags,
      expenses,
      incomes,
      transfers,
      budgets,
      bills,
      loans,
      holdings,
      assets,
      liabilities,
      documents,
      consents,
      auditLogs,
    ] = await Promise.all([
      UserModel.findOne({ _id: userId, deletedAt: null }).lean().exec(),
      AccountModel.find(scope).limit(limit).lean().exec(),
      CategoryModel.find(scope).limit(limit).lean().exec(),
      TagModel.find(scope).limit(limit).lean().exec(),
      ExpenseModel.find(scope).sort({ date: -1 }).limit(limit).lean().exec(),
      IncomeModel.find(scope).sort({ date: -1 }).limit(limit).lean().exec(),
      TransferModel.find(scope).sort({ date: -1 }).limit(limit).lean().exec(),
      BudgetModel.find(scope).limit(limit).lean().exec(),
      BillModel.find(scope).limit(limit).lean().exec(),
      LoanModel.find(scope).limit(limit).lean().exec(),
      HoldingModel.find(scope).limit(limit).lean().exec(),
      AssetModel.find(scope).limit(limit).lean().exec(),
      LiabilityModel.find(scope).limit(limit).lean().exec(),
      DocumentModel.find(scope).limit(limit).lean().exec(),
      consentRepository.findLatestByUser(userId),
      AuditLogModel.find({ userId }).sort({ createdAt: -1 }).limit(1000).lean().exec(),
    ]);

    const cleanProfile = user
      ? sanitizeDocumentForExport(user as unknown as Record<string, unknown>)
      : null;

    // Build ExcelJS workbook summarizing key user data with formula neutralization
    const workbook = new ExcelJS.Workbook();
    workbook.creator = APP_CONFIG.NAME;
    workbook.created = new Date();

    const accountsSheet = workbook.addWorksheet('Accounts');
    accountsSheet.columns = [
      { header: 'Name', key: 'name', width: 24 },
      { header: 'Type', key: 'type', width: 16 },
      { header: 'Currency', key: 'currency', width: 10 },
      { header: 'Balance (Major)', key: 'balance', width: 18 },
    ];
    for (const acc of accounts as unknown as Array<Record<string, unknown>>) {
      const balMinor = Number(acc.balanceMinor ?? acc.currentBalance ?? 0);
      accountsSheet.addRow({
        name: neutralizeFormulaCell(acc.name),
        type: neutralizeFormulaCell(acc.type),
        currency: neutralizeFormulaCell(acc.currency ?? 'INR'),
        balance: Number((balMinor / 100).toFixed(2)),
      });
    }

    const expensesSheet = workbook.addWorksheet('Expenses');
    expensesSheet.columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Merchant', key: 'merchant', width: 26 },
      { header: 'Currency', key: 'currency', width: 10 },
      { header: 'Amount (Major)', key: 'amount', width: 16 },
      { header: 'Notes', key: 'notes', width: 32 },
    ];
    const toDateIso = (raw: unknown): string => {
      if (raw instanceof Date) return raw.toISOString();
      if (typeof raw === 'string' || typeof raw === 'number') {
        const parsed = new Date(raw);
        return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
      }
      return '';
    };

    for (const exp of expenses as unknown as Array<Record<string, unknown>>) {
      const amtMinor = Number(exp.amountMinor ?? exp.amount ?? 0);
      const dateStr = toDateIso(exp.date).slice(0, 10);
      expensesSheet.addRow({
        date: dateStr,
        merchant: neutralizeFormulaCell(exp.merchant ?? exp.description),
        currency: neutralizeFormulaCell(exp.currency ?? 'INR'),
        amount: Number((amtMinor / 100).toFixed(2)),
        notes: neutralizeFormulaCell(exp.notes),
      });
    }

    const incomesSheet = workbook.addWorksheet('Income');
    incomesSheet.columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Source', key: 'source', width: 26 },
      { header: 'Currency', key: 'currency', width: 10 },
      { header: 'Amount (Major)', key: 'amount', width: 16 },
      { header: 'Notes', key: 'notes', width: 32 },
    ];
    for (const inc of incomes as unknown as Array<Record<string, unknown>>) {
      const amtMinor = Number(inc.amountMinor ?? inc.amount ?? 0);
      const dateStr = toDateIso(inc.date).slice(0, 10);
      incomesSheet.addRow({
        date: dateStr,
        source: neutralizeFormulaCell(inc.source),
        currency: neutralizeFormulaCell(inc.currency ?? 'INR'),
        amount: Number((amtMinor / 100).toFixed(2)),
        notes: neutralizeFormulaCell(inc.notes),
      });
    }

    const xlsxArrayBuffer = await workbook.xlsx.writeBuffer();
    const xlsxBytes = new Uint8Array(xlsxArrayBuffer);

    const exportedAt = new Date().toISOString();
    const manifest = {
      app: APP_CONFIG.NAME,
      version: APP_CONFIG.VERSION,
      exportedAt,
      policyVersions: POLICY_VERSIONS,
      counts: {
        accounts: accounts.length,
        categories: categories.length,
        tags: tags.length,
        expenses: expenses.length,
        incomes: incomes.length,
        transfers: transfers.length,
        budgets: budgets.length,
        bills: bills.length,
        loans: loans.length,
        holdings: holdings.length,
        assets: assets.length,
        liabilities: liabilities.length,
        documents: documents.length,
        consents: consents.length,
        auditLogs: auditLogs.length,
      },
    };

    const zipBuffer = createZipArchive([
      { name: 'manifest.json', data: JSON.stringify(manifest, null, 2) },
      { name: 'json/profile.json', data: JSON.stringify(cleanProfile, null, 2) },
      { name: 'json/accounts.json', data: JSON.stringify(accounts, null, 2) },
      { name: 'json/categories.json', data: JSON.stringify(categories, null, 2) },
      { name: 'json/tags.json', data: JSON.stringify(tags, null, 2) },
      { name: 'json/expenses.json', data: JSON.stringify(expenses, null, 2) },
      { name: 'json/incomes.json', data: JSON.stringify(incomes, null, 2) },
      { name: 'json/transfers.json', data: JSON.stringify(transfers, null, 2) },
      { name: 'json/budgets.json', data: JSON.stringify(budgets, null, 2) },
      { name: 'json/bills.json', data: JSON.stringify(bills, null, 2) },
      { name: 'json/loans.json', data: JSON.stringify(loans, null, 2) },
      { name: 'json/investments.json', data: JSON.stringify(holdings, null, 2) },
      { name: 'json/net-worth.json', data: JSON.stringify({ assets, liabilities }, null, 2) },
      { name: 'json/documents-metadata.json', data: JSON.stringify(documents, null, 2) },
      { name: 'json/consents.json', data: JSON.stringify(consents, null, 2) },
      { name: 'json/activity-log.json', data: JSON.stringify(auditLogs, null, 2) },
      { name: 'excel/finflow-personal-data.xlsx', data: xlsxBytes },
    ]);

    const recordCount = Object.values(manifest.counts).reduce((sum, n) => sum + n, 0);
    const dateStamp = exportedAt.slice(0, 10);

    void auditService.record({
      userId,
      entity: 'user',
      entityId: userId,
      entityLabel: 'Personal Data ZIP Export',
      action: 'export',
      after: { format: 'zip', recordCount },
    });

    return {
      buffer: zipBuffer,
      filename: `finflow-personal-data-${dateStamp}.zip`,
      recordCount,
    };
  }

  /**
   * Produces a structured JSON backup suitable for app-level backup & restore drills.
   */
  async exportJsonBackup(userId: string) {
    await connectToDatabase();
    const scope = { userId, deletedAt: null };
    const [accounts, categories, expenses, incomes] = await Promise.all([
      AccountModel.find(scope).limit(100).lean().exec(),
      CategoryModel.find(scope).limit(200).lean().exec(),
      ExpenseModel.find(scope).sort({ date: -1 }).limit(5000).lean().exec(),
      IncomeModel.find(scope).sort({ date: -1 }).limit(5000).lean().exec(),
    ]);

    const toStr = (val: unknown, fallback = ''): string =>
      typeof val === 'string'
        ? val
        : typeof val === 'number' || typeof val === 'boolean'
          ? String(val)
          : fallback;
    const toDateIsoOrNow = (val: unknown): string => {
      if (val instanceof Date) return val.toISOString();
      if (typeof val === 'string' || typeof val === 'number') {
        const parsed = new Date(val);
        if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
      }
      return new Date().toISOString();
    };

    return {
      schemaVersion: DATA_EXPORT_LIMITS.BACKUP_SCHEMA_VERSION,
      appVersion: APP_CONFIG.VERSION,
      exportedAt: new Date().toISOString(),
      collections: {
        accounts: (accounts as unknown as Array<Record<string, unknown>>).map((a) => ({
          name: toStr(a.name, 'Account'),
          type: toStr(a.type, 'bank'),
          currency: toStr(a.currency, 'INR'),
          balanceMinor: Number(a.balanceMinor ?? a.currentBalance ?? 0),
          openingBalanceMinor: Number(a.openingBalanceMinor ?? a.openingBalance ?? 0),
          institution: a.institution ? toStr(a.institution) : null,
        })),
        categories: (categories as unknown as Array<Record<string, unknown>>).map((c) => ({
          name: toStr(c.name, 'General'),
          type: c.type === 'income' ? 'income' : 'expense',
          icon: typeof c.icon === 'string' ? c.icon : undefined,
          color: typeof c.color === 'string' ? c.color : undefined,
        })),
        expenses: (expenses as unknown as Array<Record<string, unknown>>).map((e) => ({
          amountMinor: Math.max(1, Math.trunc(Number(e.amountMinor ?? e.amount ?? 1))),
          currency: toStr(e.currency, 'INR'),
          date: toDateIsoOrNow(e.date),
          merchant: toStr(e.merchant ?? e.description, 'Expense'),
          notes: e.notes ? toStr(e.notes) : null,
        })),
        incomes: (incomes as unknown as Array<Record<string, unknown>>).map((i) => ({
          amountMinor: Math.max(1, Math.trunc(Number(i.amountMinor ?? i.amount ?? 1))),
          currency: toStr(i.currency, 'INR'),
          date: toDateIsoOrNow(i.date),
          source: toStr(i.source, 'Income'),
          notes: i.notes ? toStr(i.notes) : null,
        })),
      },
    };
  }

  /**
   * Restores a validated app-level JSON backup transactionally while skipping duplicates by name/signature.
   */
  async restoreJsonBackup(
    userId: string,
    payload: RestoreBackupPayload,
  ): Promise<BackupRestoreResultDTO> {
    return withTransaction(async (session) => {
      let accountsRestored = 0;
      let categoriesRestored = 0;
      let expensesRestored = 0;
      let incomesRestored = 0;
      let skippedDuplicates = 0;

      const existingAccounts = await AccountModel.find({ userId, deletedAt: null })
        .session(session)
        .lean()
        .exec();
      const accountNameSet = new Set(
        (existingAccounts as unknown as Array<{ name?: string }>).map((a) =>
          String(a.name ?? '').toLowerCase(),
        ),
      );

      let defaultAccountId = existingAccounts[0] ? String(existingAccounts[0]._id) : null;

      for (const acc of payload.collections.accounts) {
        if (accountNameSet.has(acc.name.toLowerCase())) {
          skippedDuplicates += 1;
          continue;
        }
        const accDoc = new AccountModel({
          userId,
          name: acc.name,
          type: acc.type,
          currency: acc.currency,
          currentBalance: acc.balanceMinor,
          openingBalance: acc.openingBalanceMinor ?? acc.balanceMinor,
          bankName: acc.institution ?? '',
          deletedAt: null,
        });
        const createdAcc = await accDoc.save(session ? { session } : undefined);
        accountNameSet.add(acc.name.toLowerCase());
        if (!defaultAccountId && createdAcc) {
          defaultAccountId = String(createdAcc._id);
        }
        accountsRestored += 1;
      }

      const existingCats = await CategoryModel.find({ userId, deletedAt: null })
        .session(session)
        .lean()
        .exec();
      const catKeySet = new Set(
        (existingCats as unknown as Array<{ name?: string; type?: string }>).map(
          (c) => `${String(c.type ?? 'expense')}:${String(c.name ?? '').toLowerCase()}`,
        ),
      );
      let defaultExpenseCatId =
        (existingCats as unknown as Array<{ _id: unknown; type?: string }>)
          .find((c) => c.type === 'expense')
          ?._id?.toString() ?? null;
      let defaultIncomeCatId =
        (existingCats as unknown as Array<{ _id: unknown; type?: string }>)
          .find((c) => c.type === 'income')
          ?._id?.toString() ?? null;

      for (const cat of payload.collections.categories) {
        const key = `${cat.type}:${cat.name.toLowerCase()}`;
        if (catKeySet.has(key)) {
          skippedDuplicates += 1;
          continue;
        }
        const catDoc = new CategoryModel({
          userId,
          name: cat.name,
          type: cat.type,
          icon: cat.icon ?? 'tag',
          color: cat.color ?? '#38bdf8',
          deletedAt: null,
        });
        const createdCat = await catDoc.save(session ? { session } : undefined);
        catKeySet.add(key);
        if (cat.type === 'expense' && !defaultExpenseCatId && createdCat) {
          defaultExpenseCatId = String(createdCat._id);
        }
        if (cat.type === 'income' && !defaultIncomeCatId && createdCat) {
          defaultIncomeCatId = String(createdCat._id);
        }
        categoriesRestored += 1;
      }

      if (defaultAccountId && defaultExpenseCatId) {
        for (const exp of payload.collections.expenses) {
          const expDoc = new ExpenseModel({
            userId,
            amount: exp.amountMinor,
            currency: exp.currency,
            date: new Date(exp.date),
            merchant: exp.merchant,
            accountId: defaultAccountId,
            categoryId: defaultExpenseCatId,
            notes: exp.notes ?? '',
            deletedAt: null,
          });
          await expDoc.save(session ? { session } : undefined);
          expensesRestored += 1;
        }
      }

      if (defaultAccountId && defaultIncomeCatId) {
        for (const inc of payload.collections.incomes) {
          const incDoc = new IncomeModel({
            userId,
            amount: inc.amountMinor,
            currency: inc.currency,
            date: new Date(inc.date),
            source: inc.source,
            accountId: defaultAccountId,
            categoryId: defaultIncomeCatId,
            notes: inc.notes ?? '',
            deletedAt: null,
          });
          await incDoc.save(session ? { session } : undefined);
          incomesRestored += 1;
        }
      }

      void auditService.record({
        userId,
        entity: 'user',
        entityId: userId,
        entityLabel: 'JSON Backup Restore',
        action: 'import',
        after: {
          accountsRestored,
          categoriesRestored,
          expensesRestored,
          incomesRestored,
          skippedDuplicates,
        },
      });

      return {
        accountsRestored,
        categoriesRestored,
        expensesRestored,
        incomesRestored,
        skippedDuplicates,
      };
    });
  }

  /**
   * Persists a versioned Terms, Privacy, or Cookie consent record scoped to the user.
   */
  async recordConsent(userId: string, input: RecordConsentInput): Promise<ConsentRecordDTO> {
    const reqCtx = getRequestContext();
    const created = await consentRepository.create(userId, {
      documentType: input.documentType,
      version: input.version,
      accepted: input.accepted,
      preferences: input.preferences ?? null,
      ipHash: reqCtx?.ipHash ?? null,
      userAgent: reqCtx?.userAgent ?? null,
    });

    return {
      id: String(created._id),
      documentType: created.documentType,
      version: created.version,
      accepted: created.accepted,
      preferences: created.preferences,
      createdAt:
        created.createdAt instanceof Date
          ? created.createdAt.toISOString()
          : new Date().toISOString(),
    };
  }

  async listConsents(userId: string): Promise<ConsentRecordDTO[]> {
    const docs = await consentRepository.findLatestByUser(userId);
    return docs.map((doc) => ({
      id: String(doc._id),
      documentType: doc.documentType,
      version: doc.version,
      accepted: doc.accepted,
      preferences: doc.preferences,
      createdAt:
        doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
    }));
  }

  async getAccountDeletionStatus(userId: string): Promise<AccountDeletionStatusDTO> {
    const pending = await accountDeletionRepository.findPendingByUser(userId);
    if (!pending) {
      return {
        pending: false,
        scheduledPurgeAt: null,
        daysRemaining: 0,
        requestedAt: null,
        reason: null,
      };
    }
    return {
      pending: true,
      scheduledPurgeAt: new Date(pending.scheduledPurgeAt).toISOString(),
      daysRemaining: computeGraceDaysRemaining(new Date(pending.scheduledPurgeAt)),
      requestedAt: pending.createdAt ? new Date(pending.createdAt).toISOString() : null,
      reason: pending.reason ?? null,
    };
  }

  /**
   * Schedules permanent account deletion after a 7-day grace period and emails a cancellation link.
   */
  async scheduleAccountDeletion(
    userId: string,
    input: ScheduleAccountDeletionInput,
  ): Promise<AccountDeletionStatusDTO & { emailSent: boolean }> {
    await connectToDatabase();
    const user = await UserModel.findOne({ _id: userId, deletedAt: null })
      .select('+passwordHash')
      .exec();
    if (!user) {
      throw new NotFoundError('User');
    }

    if (user.email.toLowerCase() !== input.emailConfirmation.toLowerCase().trim()) {
      throw new ValidationError('Email confirmation must match your account email.');
    }

    if (user.passwordHash) {
      if (!input.currentPassword) {
        throw new ValidationError('Current password is required to schedule account deletion.');
      }
      const valid = await verifyPassword(input.currentPassword, user.passwordHash);
      if (!valid) {
        throw new ValidationError('Current password is incorrect.');
      }
    }

    const existing = await accountDeletionRepository.findPendingByUser(userId);
    if (existing) {
      throw new ConflictError(
        'Account deletion is already scheduled. Cancel the pending request first if needed.',
      );
    }

    const rawCancelToken = crypto.randomBytes(24).toString('hex');
    const cancelTokenHash = hashToken(rawCancelToken);
    const now = new Date();
    const scheduledPurgeAt = computeDeletionGraceDate(now);

    await accountDeletionRepository.create(userId, {
      userEmail: user.email,
      reason: input.reason ?? null,
      scheduledPurgeAt,
      cancelTokenHash,
      cancelledAt: null,
      purgedAt: null,
    });

    const appUrl = getEnv().APP_URL.replace(/\/+$/, '');
    const scheduledDateLabel = scheduledPurgeAt.toISOString().slice(0, 10);
    const template = buildAccountDeletionScheduledTemplate({
      userName: user.name,
      scheduledDateLabel,
      cancelUrl: `${appUrl}/settings?tab=security&cancelDeletion=${rawCancelToken}`,
      cancelCode: rawCancelToken.slice(0, 12).toUpperCase(),
    });

    let emailSent = false;
    const env = getEnv();
    if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
      try {
        await sendEmail({
          to: user.email,
          subject: template.subject,
          html: template.html,
          text: template.text,
        });
        emailSent = true;
      } catch (error) {
        logger.warn('Failed to send 7-day deletion grace-period cancellation email', { error });
      }
    }

    void auditService.record({
      userId,
      entity: 'user',
      entityId: userId,
      entityLabel: 'Account Deletion Scheduled (7-day grace)',
      action: 'delete',
      after: { scheduledPurgeAt: scheduledPurgeAt.toISOString() },
    });

    return {
      pending: true,
      scheduledPurgeAt: scheduledPurgeAt.toISOString(),
      daysRemaining: computeGraceDaysRemaining(scheduledPurgeAt, now),
      requestedAt: now.toISOString(),
      reason: input.reason ?? null,
      emailSent,
    };
  }

  /**
   * Cancels a pending 7-day grace-period deletion request (via session userId or emailed token).
   */
  async cancelAccountDeletion(options: {
    userId?: string;
    token?: string;
  }): Promise<{ cancelled: boolean }> {
    await connectToDatabase();
    let request = null;

    if (options.token) {
      request = await accountDeletionRepository.findPendingByTokenHash(hashToken(options.token));
    } else if (options.userId) {
      request = await accountDeletionRepository.findPendingByUser(options.userId);
    }

    if (!request) {
      throw new NotFoundError('Pending account deletion request');
    }

    await accountDeletionRepository.markCancelled(String(request._id), new Date());

    const user = await UserModel.findOne({ _id: request.userId, deletedAt: null }).lean().exec();
    const env = getEnv();
    if (user && env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
      try {
        const template = buildAccountDeletionCancelledTemplate({
          userName: user.name,
          settingsUrl: `${env.APP_URL.replace(/\/+$/, '')}/settings?tab=security`,
        });
        await sendEmail({
          to: user.email,
          subject: template.subject,
          html: template.html,
          text: template.text,
        });
      } catch (error) {
        logger.warn('Failed to send deletion cancellation confirmation email', { error });
      }
    }

    void auditService.record({
      userId: request.userId,
      entity: 'user',
      entityId: request.userId,
      entityLabel: 'Account Deletion Cancelled',
      action: 'restore',
    });

    return { cancelled: true };
  }

  /**
   * Daily data-retention cron job:
   * - Purges expired AuthTokens
   * - Purges AuditLogs older than 365 days
   * - Purges read Notifications older than 90 days
   * - Finalizes accounts past their 7-day deletion grace period
   */
  async runDataRetentionPurge(now: Date = new Date()): Promise<DataRetentionSummaryDTO> {
    await connectToDatabase();
    const cutoffs = computeRetentionCutoffs(now);

    const [tokensRes, auditsRes, notifsRes, dueDeletions] = await Promise.all([
      AuthTokenModel.deleteMany({
        $or: [
          { expiresAt: { $lte: cutoffs.expiredAuthTokenBefore } },
          { usedAt: { $lte: cutoffs.expiredAuthTokenBefore } },
        ],
      }).exec(),
      AuditLogModel.deleteMany({
        createdAt: { $lte: cutoffs.auditLogBefore },
      }).exec(),
      NotificationModel.deleteMany({
        readAt: { $ne: null, $lte: cutoffs.readNotificationBefore },
      }).exec(),
      accountDeletionRepository.findDueForPurge(now),
    ]);

    let accountsPurged = 0;
    for (const req of dueDeletions) {
      const targetUserId = req.userId;
      await Promise.all([
        AuthTokenModel.deleteMany({ userId: targetUserId }).exec(),
        PushSubscriptionModel.updateMany(
          { userId: targetUserId, deletedAt: null },
          { $set: { deletedAt: now } },
        ).exec(),
        UserSettingsModel.updateMany(
          { userId: targetUserId, deletedAt: null },
          { $set: { deletedAt: now } },
        ).exec(),
        UserModel.updateOne(
          { _id: targetUserId, deletedAt: null },
          {
            $set: {
              deletedAt: now,
              email: `deleted+${now.getTime()}+${req.userEmail}`,
              googleId: null,
            },
            $inc: { tokenVersion: 1 },
          },
        ).exec(),
      ]);
      await accountDeletionRepository.markPurged(String(req._id), now);
      accountsPurged += 1;
    }

    const summary: DataRetentionSummaryDTO = {
      expiredAuthTokensDeleted: tokensRes.deletedCount ?? 0,
      oldAuditLogsDeleted: auditsRes.deletedCount ?? 0,
      oldReadNotificationsDeleted: notifsRes.deletedCount ?? 0,
      accountsPurged,
      executedAt: now.toISOString(),
    };

    logger.info('Data retention purge completed', { ...summary });
    return summary;
  }
}

export const privacyService = new PrivacyService();
