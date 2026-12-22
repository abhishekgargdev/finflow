import mongoose, { type ClientSession, type Model } from 'mongoose';
import { CACHE_KEYS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  TRASH_ENTITIES,
  TRASH_ENTITY_META,
  TRASH_LIMITS,
  TRASH_RETENTION_DAYS,
  type TrashEntityType,
} from '@/constants/trash';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { connectToDatabase, withTransaction } from '@/lib/mongoose';
import { bumpCacheVersion, cacheDelete } from '@/lib/redis';
import { AccountModel, TransferModel } from '@/modules/accounts/model';
import { auditService } from '@/modules/activity/service';
import { GoalModel } from '@/modules/advisor/model';
import { BillModel, BillPaymentModel } from '@/modules/bills/model';
import { CategoryModel, TagModel } from '@/modules/categories/model';
import { DocumentModel } from '@/modules/documents/model';
import { getDocumentStorageProvider } from '@/modules/documents/storage';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { GroupModel } from '@/modules/groups/model';
import { IncomeModel } from '@/modules/income/model';
import { HoldingModel, InvestmentTransactionModel } from '@/modules/investments/model';
import { LoanModel, LoanPaymentModel } from '@/modules/loans/model';
import { AssetModel, LiabilityModel } from '@/modules/networth/model';
import { SavedReportModel } from '@/modules/reports/model';
import {
  computeTrashPurgeCutoff,
  computeTrashRetention,
  summarizeTrashItems,
} from './calculations';
import type {
  ListTrashQuery,
  TrashDeleteResultDTO,
  TrashItemDTO,
  TrashListResponseDTO,
  TrashPurgeResultDTO,
  TrashRestoreResultDTO,
} from './schema';

interface TrashCollectionModel {
  find(filter: Record<string, unknown>): {
    sort(arg: Record<string, 1 | -1>): {
      limit(n: number): {
        lean<T>(): { exec(): Promise<T> };
      };
    };
  };
  findOne(filter: Record<string, unknown>): {
    lean<T>(): { exec(): Promise<T | null> };
  };
  findOneAndUpdate(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    options: Record<string, unknown>,
  ): {
    lean<T>(): { exec(): Promise<T | null> };
  };
  deleteOne(filter: Record<string, unknown>): {
    exec(): Promise<{ deletedCount?: number }>;
  };
  deleteMany(filter: Record<string, unknown>): {
    exec(): Promise<{ deletedCount?: number }>;
  };
}

function asTrashModel<T>(model: Model<T>): TrashCollectionModel {
  return model;
}

interface TrashModelDescriptor {
  entity: TrashEntityType;
  model: TrashCollectionModel;
  ownerField: 'userId' | 'createdBy';
  toSummary: (doc: Record<string, unknown>) => {
    title: string;
    subtitle: string;
    amountMinor: number | null;
    currency: CurrencyCode | null;
  };
}

function asCurrency(val: unknown): CurrencyCode {
  return typeof val === 'string' && val.length === 3 ? (val as CurrencyCode) : DEFAULT_CURRENCY;
}

function asIntOrNull(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? Math.trunc(val) : null;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
}

const TRASH_DESCRIPTORS: Record<TrashEntityType, TrashModelDescriptor> = {
  expense: {
    entity: 'expense',
    model: asTrashModel(ExpenseModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.merchant, 'Expense'),
      subtitle: asStr(doc.notes) || `Paid via ${asStr(doc.paymentMethod, 'account').toUpperCase()}`,
      amountMinor: asIntOrNull(doc.amount),
      currency: asCurrency(doc.currency),
    }),
  },
  income: {
    entity: 'income',
    model: asTrashModel(IncomeModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.title, 'Income'),
      subtitle: asStr(doc.notes) || `Status: ${asStr(doc.status, 'received')}`,
      amountMinor: asIntOrNull(doc.amount),
      currency: asCurrency(doc.currency),
    }),
  },
  transfer: {
    entity: 'transfer',
    model: asTrashModel(TransferModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.note, 'Account Transfer'),
      subtitle: 'Between linked accounts',
      amountMinor: asIntOrNull(doc.amountMinor),
      currency: asCurrency(doc.currency),
    }),
  },
  account: {
    entity: 'account',
    model: asTrashModel(AccountModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.name, 'Account'),
      subtitle: [asStr(doc.bankName), asStr(doc.type).replace(/_/g, ' ')]
        .filter(Boolean)
        .join(' · '),
      amountMinor: asIntOrNull(doc.currentBalance),
      currency: asCurrency(doc.currency),
    }),
  },
  category: {
    entity: 'category',
    model: asTrashModel(CategoryModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.name, 'Category'),
      subtitle: `${asStr(doc.type, 'expense')} category`,
      amountMinor: asIntOrNull(doc.budget),
      currency: doc.budget ? DEFAULT_CURRENCY : null,
    }),
  },
  tag: {
    entity: 'tag',
    model: asTrashModel(TagModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: `#${asStr(doc.name, 'tag')}`,
      subtitle: 'Transaction tag',
      amountMinor: null,
      currency: null,
    }),
  },
  budget: {
    entity: 'budget',
    model: asTrashModel(BudgetModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: doc.categoryId ? 'Category Budget' : 'Overall Monthly Budget',
      subtitle: `${asStr(doc.period, 'monthly')} spending cap`,
      amountMinor: asIntOrNull(doc.amount),
      currency: DEFAULT_CURRENCY,
    }),
  },
  bill: {
    entity: 'bill',
    model: asTrashModel(BillModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.name, 'Bill'),
      subtitle: [asStr(doc.provider), asStr(doc.frequency)].filter(Boolean).join(' · '),
      amountMinor: asIntOrNull(doc.amount),
      currency: asCurrency(doc.currency),
    }),
  },
  loan: {
    entity: 'loan',
    model: asTrashModel(LoanModel),
    ownerField: 'userId',
    toSummary: (doc) => {
      const counterparty = doc.counterparty as { name?: string } | undefined;
      const direction = asStr(doc.direction, 'lent');
      return {
        title: counterparty?.name || 'Loan Record',
        subtitle: `${direction === 'borrowed' ? 'Borrowed from' : 'Lent to'} counterparty`,
        amountMinor: asIntOrNull(doc.principal),
        currency: asCurrency(doc.currency),
      };
    },
  },
  holding: {
    entity: 'holding',
    model: asTrashModel(HoldingModel),
    ownerField: 'userId',
    toSummary: (doc) => {
      const qty = typeof doc.quantity === 'number' ? doc.quantity : 0;
      const avg = typeof doc.avgBuyPrice === 'number' ? doc.avgBuyPrice : 0;
      return {
        title: asStr(doc.name, asStr(doc.symbol, 'Holding')),
        subtitle: [asStr(doc.symbol), asStr(doc.exchange), `${qty} units`]
          .filter(Boolean)
          .join(' · '),
        amountMinor: Math.round(qty * avg),
        currency: asCurrency(doc.currency),
      };
    },
  },
  group: {
    entity: 'group',
    model: asTrashModel(GroupModel),
    ownerField: 'createdBy',
    toSummary: (doc) => {
      const members = Array.isArray(doc.members) ? doc.members.length : 0;
      return {
        title: asStr(doc.name, 'Split Group'),
        subtitle: `${members} ${members === 1 ? 'member' : 'members'}`,
        amountMinor: null,
        currency: asCurrency(doc.currency),
      };
    },
  },
  document: {
    entity: 'document',
    model: asTrashModel(DocumentModel),
    ownerField: 'userId',
    toSummary: (doc) => {
      const file = doc.file as { name?: string } | undefined;
      return {
        title: asStr(doc.title, 'Document'),
        subtitle: [asStr(doc.type).replace(/_/g, ' '), file?.name].filter(Boolean).join(' · '),
        amountMinor: null,
        currency: null,
      };
    },
  },
  goal: {
    entity: 'goal',
    model: asTrashModel(GoalModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.name, 'Savings Goal'),
      subtitle: `Status: ${asStr(doc.status, 'active')}`,
      amountMinor: asIntOrNull(doc.targetMinor),
      currency: asCurrency(doc.currency),
    }),
  },
  asset: {
    entity: 'asset',
    model: asTrashModel(AssetModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.name, 'Physical Asset'),
      subtitle: asStr(doc.type, 'other').replace(/_/g, ' '),
      amountMinor: asIntOrNull(doc.currentValue),
      currency: asCurrency(doc.currency),
    }),
  },
  liability: {
    entity: 'liability',
    model: asTrashModel(LiabilityModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.name, 'Liability'),
      subtitle: [asStr(doc.lenderName), asStr(doc.type).replace(/_/g, ' ')]
        .filter(Boolean)
        .join(' · '),
      amountMinor: asIntOrNull(doc.outstanding),
      currency: asCurrency(doc.currency),
    }),
  },
  saved_report: {
    entity: 'saved_report',
    model: asTrashModel(SavedReportModel),
    ownerField: 'userId',
    toSummary: (doc) => ({
      title: asStr(doc.name, 'Saved Report'),
      subtitle: asStr(doc.description) || `${asStr(doc.reportType, 'custom')} report`,
      amountMinor: null,
      currency: null,
    }),
  },
};

function isStandaloneReplicaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('Transaction numbers are only allowed on a replica set') ||
    message.includes('Transaction is not supported')
  );
}

async function runAtomic<T>(fn: (session?: ClientSession) => Promise<T>): Promise<T> {
  try {
    return await withTransaction((session) => fn(session));
  } catch (error) {
    if (isStandaloneReplicaError(error)) {
      logger.warn('MongoDB standalone detected during trash restore; falling back without session');
      return fn(undefined);
    }
    throw error;
  }
}

async function invalidateCachesForEntity(
  userId: string,
  entity: TrashEntityType,
  accountIds: string[] = [],
): Promise<void> {
  const keysToDelete: string[] = [
    CACHE_KEYS.DASHBOARD_SUMMARY(userId),
    CACHE_KEYS.ACCOUNT_BALANCES(userId),
  ];

  for (const accountId of accountIds) {
    keysToDelete.push(CACHE_KEYS.ACCOUNT_DETAIL(userId, accountId));
  }

  if (entity === 'loan') {
    keysToDelete.push(CACHE_KEYS.LOANS_SUMMARY(userId), CACHE_KEYS.LOANS_PEOPLE(userId));
  } else if (entity === 'holding') {
    keysToDelete.push(CACHE_KEYS.INVESTMENTS_PORTFOLIO(userId));
  } else if (entity === 'bill') {
    keysToDelete.push(CACHE_KEYS.BILLS_SUMMARY(userId));
  } else if (entity === 'group') {
    keysToDelete.push(CACHE_KEYS.GROUPS_LIST(userId));
  } else if (entity === 'tag') {
    keysToDelete.push(CACHE_KEYS.TAGS_LIST(userId));
  }

  await Promise.all([
    bumpCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId)),
    cacheDelete(...keysToDelete),
  ]);
}

function assertValidObjectId(id: string): void {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError('Invalid record identifier');
  }
}

class TrashService {
  /**
   * Lists soft-deleted items across all modules (or a single filtered entity),
   * enriched with 30-day retention countdowns and entity counts.
   */
  async listTrash(userId: string, query: ListTrashQuery): Promise<TrashListResponseDTO> {
    await connectToDatabase();
    const now = new Date();

    const fetchedPerEntity = await Promise.all(
      TRASH_ENTITIES.map(async (entity) => {
        const descriptor = TRASH_DESCRIPTORS[entity];
        const ownerFilter = {
          [descriptor.ownerField]: userId,
          deletedAt: { $ne: null },
        };
        const docs = await descriptor.model
          .find(ownerFilter)
          .sort({ deletedAt: -1 })
          .limit(TRASH_LIMITS.PER_COLLECTION_FETCH_CAP)
          .lean<Record<string, unknown>[]>()
          .exec();

        const meta = TRASH_ENTITY_META[entity];
        return docs.map((doc): TrashItemDTO => {
          const deletedAtRaw =
            doc.deletedAt instanceof Date ? doc.deletedAt : new Date(String(doc.deletedAt));
          const retention = computeTrashRetention(deletedAtRaw, now, TRASH_RETENTION_DAYS);
          const summary = descriptor.toSummary(doc);
          return {
            id: String(doc._id),
            entity,
            entityLabel: meta.label,
            title: summary.title,
            subtitle: summary.subtitle,
            amountMinor: summary.amountMinor,
            currency: summary.currency,
            affectsBalance: meta.affectsBalance,
            deletedAt: deletedAtRaw.toISOString(),
            purgeAt: retention.purgeAt.toISOString(),
            daysRemaining: retention.daysRemaining,
            isExpiringSoon: retention.isExpiringSoon,
            moduleHref: meta.moduleHref,
          };
        });
      }),
    );

    const allItems = fetchedPerEntity
      .flat()
      .sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());

    const summary = summarizeTrashItems(allItems);

    let filtered = allItems;
    if (query.entity) {
      filtered = filtered.filter((item) => item.entity === query.entity);
    }
    if (query.search && query.search.trim().length > 0) {
      const needle = query.search.trim().toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.title.toLowerCase().includes(needle) ||
          item.subtitle.toLowerCase().includes(needle) ||
          item.entityLabel.toLowerCase().includes(needle),
      );
    }

    const total = filtered.length;
    const page = Math.max(1, query.page);
    const limit = Math.min(TRASH_LIMITS.MAX_PAGE_SIZE, Math.max(1, query.limit));
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const paginatedItems = filtered.slice(start, start + limit);

    return {
      items: paginatedItems,
      countsByEntity: summary.countsByEntity,
      totalDeleted: summary.totalDeleted,
      expiringSoonCount: summary.expiringSoonCount,
      retentionDays: TRASH_RETENTION_DAYS,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  /**
   * Restores a soft-deleted record. For balance-impacting entities (expense, income, transfer),
   * re-applies the exact integer balance delta inside a MongoDB transaction.
   */
  async restoreItem(
    userId: string,
    entity: TrashEntityType,
    id: string,
  ): Promise<TrashRestoreResultDTO> {
    assertValidObjectId(id);
    await connectToDatabase();

    const descriptor = TRASH_DESCRIPTORS[entity];

    const outcome = await runAtomic(async (session) => {
      const sessionOpt = session ? { session } : {};
      const baseFilter = {
        _id: id,
        [descriptor.ownerField]: userId,
        deletedAt: { $ne: null },
      };

      if (entity === 'expense') {
        const deletedDoc = await ExpenseModel.findOne(baseFilter, null, sessionOpt).lean().exec();
        if (!deletedDoc) throw new NotFoundError('Deleted expense not found in Trash');

        const account = await AccountModel.findOne(
          { _id: deletedDoc.accountId, userId, deletedAt: null },
          null,
          sessionOpt,
        )
          .lean()
          .exec();
        if (!account) {
          throw new ConflictError(
            'Restore the linked account first before restoring this expense.',
          );
        }

        const restored = await ExpenseModel.findOneAndUpdate(
          baseFilter,
          { $set: { deletedAt: null } },
          { new: true, ...sessionOpt },
        )
          .lean()
          .exec();
        if (!restored) throw new NotFoundError('Deleted expense not found in Trash');

        const deltaMinor = -Math.trunc(restored.amount);
        await AccountModel.findOneAndUpdate(
          { _id: restored.accountId, userId, deletedAt: null },
          { $inc: { currentBalance: deltaMinor } },
          sessionOpt,
        ).exec();

        return {
          title: restored.merchant,
          balanceUpdated: true,
          balanceDeltaMinor: deltaMinor,
          affectedAccounts: [restored.accountId],
          after: restored as unknown as Record<string, unknown>,
        };
      }

      if (entity === 'income') {
        const deletedDoc = await IncomeModel.findOne(baseFilter, null, sessionOpt).lean().exec();
        if (!deletedDoc) throw new NotFoundError('Deleted income not found in Trash');

        const account = await AccountModel.findOne(
          { _id: deletedDoc.accountId, userId, deletedAt: null },
          null,
          sessionOpt,
        )
          .lean()
          .exec();
        if (!account) {
          throw new ConflictError('Restore the linked account first before restoring this income.');
        }

        const restored = await IncomeModel.findOneAndUpdate(
          baseFilter,
          { $set: { deletedAt: null } },
          { new: true, ...sessionOpt },
        )
          .lean()
          .exec();
        if (!restored) throw new NotFoundError('Deleted income not found in Trash');

        const shouldCredit = restored.status === 'received';
        const deltaMinor = shouldCredit ? Math.trunc(restored.amount) : 0;
        if (deltaMinor !== 0) {
          await AccountModel.findOneAndUpdate(
            { _id: restored.accountId, userId, deletedAt: null },
            { $inc: { currentBalance: deltaMinor } },
            sessionOpt,
          ).exec();
        }

        return {
          title: restored.title,
          balanceUpdated: deltaMinor !== 0,
          balanceDeltaMinor: deltaMinor,
          affectedAccounts: [restored.accountId],
          after: restored as unknown as Record<string, unknown>,
        };
      }

      if (entity === 'transfer') {
        const deletedDoc = await TransferModel.findOne(baseFilter, null, sessionOpt).lean().exec();
        if (!deletedDoc) throw new NotFoundError('Deleted transfer not found in Trash');

        const [fromAccount, toAccount] = await Promise.all([
          AccountModel.findOne(
            { _id: deletedDoc.fromAccountId, userId, deletedAt: null },
            null,
            sessionOpt,
          )
            .lean()
            .exec(),
          AccountModel.findOne(
            { _id: deletedDoc.toAccountId, userId, deletedAt: null },
            null,
            sessionOpt,
          )
            .lean()
            .exec(),
        ]);

        if (!fromAccount || !toAccount) {
          throw new ConflictError(
            'Both source and destination accounts must be active before restoring this transfer.',
          );
        }

        const restored = await TransferModel.findOneAndUpdate(
          baseFilter,
          { $set: { deletedAt: null } },
          { new: true, ...sessionOpt },
        )
          .lean()
          .exec();
        if (!restored) throw new NotFoundError('Deleted transfer not found in Trash');

        const debitMinor = -(Math.trunc(restored.amountMinor) + Math.trunc(restored.feeMinor ?? 0));
        const creditMinor = Math.trunc(restored.amountMinor);

        await Promise.all([
          AccountModel.findOneAndUpdate(
            { _id: restored.fromAccountId, userId, deletedAt: null },
            { $inc: { currentBalance: debitMinor } },
            sessionOpt,
          ).exec(),
          AccountModel.findOneAndUpdate(
            { _id: restored.toAccountId, userId, deletedAt: null },
            { $inc: { currentBalance: creditMinor } },
            sessionOpt,
          ).exec(),
        ]);

        return {
          title: restored.note || 'Account Transfer',
          balanceUpdated: true,
          balanceDeltaMinor: -Math.trunc(restored.feeMinor ?? 0),
          affectedAccounts: [restored.fromAccountId, restored.toAccountId],
          after: restored as unknown as Record<string, unknown>,
        };
      }

      if (entity === 'loan') {
        const deletedDoc = await LoanModel.findOne(baseFilter, null, sessionOpt).lean().exec();
        if (!deletedDoc) throw new NotFoundError('Deleted loan not found in Trash');

        const restored = await LoanModel.findOneAndUpdate(
          baseFilter,
          { $set: { deletedAt: null } },
          { new: true, ...sessionOpt },
        )
          .lean()
          .exec();
        if (!restored) throw new NotFoundError('Deleted loan not found in Trash');

        // Restore child payments that were soft-deleted alongside this loan
        if (deletedDoc.deletedAt) {
          await LoanPaymentModel.updateMany(
            {
              userId,
              loanId: id,
              deletedAt: { $gte: new Date(deletedDoc.deletedAt.getTime() - 2000) },
            },
            { $set: { deletedAt: null } },
            sessionOpt,
          ).exec();
        }

        return {
          title: restored.counterparty?.name || 'Loan',
          balanceUpdated: false,
          balanceDeltaMinor: 0,
          affectedAccounts: [],
          after: restored as unknown as Record<string, unknown>,
        };
      }

      // Generic soft-deleted record restore with duplicate-key protection
      let restoredDoc: Record<string, unknown> | null = null;
      try {
        restoredDoc = await descriptor.model
          .findOneAndUpdate(baseFilter, { $set: { deletedAt: null } }, { new: true, ...sessionOpt })
          .lean<Record<string, unknown>>()
          .exec();
      } catch (err) {
        if (
          typeof err === 'object' &&
          err !== null &&
          'code' in err &&
          (err as { code?: number }).code === 11000
        ) {
          throw new ConflictError(
            `An active ${TRASH_ENTITY_META[entity].label.toLowerCase()} with the same name or key already exists.`,
          );
        }
        throw err;
      }

      if (!restoredDoc) {
        throw new NotFoundError(
          `Deleted ${TRASH_ENTITY_META[entity].label.toLowerCase()} not found in Trash`,
        );
      }

      const summary = descriptor.toSummary(restoredDoc);
      return {
        title: summary.title,
        balanceUpdated: false,
        balanceDeltaMinor: 0,
        affectedAccounts: entity === 'account' ? [id] : [],
        after: restoredDoc,
      };
    });

    await invalidateCachesForEntity(userId, entity, outcome.affectedAccounts);

    await auditService.record({
      userId,
      entity,
      entityId: id,
      entityLabel: outcome.title,
      action: 'restore',
      after: {
        restoredFromTrash: true,
        balanceUpdated: outcome.balanceUpdated,
        balanceDeltaMinor: outcome.balanceDeltaMinor,
      },
    });

    return {
      entity,
      id,
      title: outcome.title,
      balanceUpdated: outcome.balanceUpdated,
      balanceDeltaMinor: outcome.balanceDeltaMinor,
    };
  }

  /**
   * Permanently deletes a soft-deleted record from Trash. Active records (deletedAt: null)
   * can never be permanently deleted through this method.
   */
  async deleteForever(
    userId: string,
    entity: TrashEntityType,
    id: string,
  ): Promise<TrashDeleteResultDTO> {
    assertValidObjectId(id);
    await connectToDatabase();

    const descriptor = TRASH_DESCRIPTORS[entity];
    const filter = {
      _id: id,
      [descriptor.ownerField]: userId,
      deletedAt: { $ne: null },
    };

    const existing = await descriptor.model.findOne(filter).lean<Record<string, unknown>>().exec();

    if (!existing) {
      throw new NotFoundError('Record not found in Trash');
    }

    const summary = descriptor.toSummary(existing);

    if (entity === 'document') {
      const file = existing.file as
        { storageKey?: string; url?: string; mediaId?: string } | undefined;
      if (file?.mediaId) {
        try {
          const { mediaService } = await import('@/modules/media/service');
          await mediaService.delete({ userId, workspaceId: userId }, file.mediaId);
        } catch (error) {
          logger.warn('Failed to delete underlying media document during permanent trash purge', {
            documentId: id,
            error,
          });
        }
      } else if (file?.storageKey) {
        try {
          await getDocumentStorageProvider().delete(file.storageKey, String(file.url ?? ''));
        } catch (error) {
          logger.warn('Failed to delete underlying document file during permanent trash purge', {
            documentId: id,
            error,
          });
        }
      }
    } else if (entity === 'expense') {
      const attachments = Array.isArray(existing.attachments)
        ? (existing.attachments as Array<{ mediaId?: string }>)
        : [];
      for (const att of attachments) {
        if (!att.mediaId) continue;
        try {
          const { mediaService } = await import('@/modules/media/service');
          await mediaService.delete({ userId, workspaceId: userId }, att.mediaId);
        } catch (error) {
          logger.warn('Failed to delete expense receipt media during permanent trash purge', {
            expenseId: id,
            mediaId: att.mediaId,
            error,
          });
        }
      }
    }

    await descriptor.model.deleteOne(filter).exec();

    if (entity === 'loan') {
      await LoanPaymentModel.deleteMany({ userId, loanId: id }).exec();
    } else if (entity === 'holding') {
      await InvestmentTransactionModel.deleteMany({ userId, holdingId: id }).exec();
    } else if (entity === 'bill') {
      await BillPaymentModel.deleteMany({ userId, billId: id }).exec();
    }

    await auditService.record({
      userId,
      entity,
      entityId: id,
      entityLabel: summary.title,
      action: 'delete',
      before: { permanentDeleteFromTrash: true, title: summary.title },
    });

    return {
      entity,
      id,
      deletedForever: true,
    };
  }

  /**
   * Daily cron job helper: permanently purges all soft-deleted records older than 30 days.
   */
  async purgeExpiredItems(now: Date = new Date()): Promise<TrashPurgeResultDTO> {
    await connectToDatabase();
    const cutoff = computeTrashPurgeCutoff(now, TRASH_RETENTION_DAYS);
    const purgedByEntity: Partial<Record<TrashEntityType, number>> = {};
    let purgedTotal = 0;

    for (const entity of TRASH_ENTITIES) {
      const descriptor = TRASH_DESCRIPTORS[entity];
      const expiredFilter = { deletedAt: { $ne: null, $lte: cutoff } };

      if (entity === 'document') {
        const expiredDocs = await DocumentModel.find(expiredFilter)
          .select('_id userId file.storageKey file.mediaId')
          .lean()
          .exec();
        if (expiredDocs.length > 0) {
          const storage = getDocumentStorageProvider();
          const { mediaService } = await import('@/modules/media/service');
          for (const doc of expiredDocs) {
            if (doc.file?.mediaId) {
              try {
                await mediaService.delete(
                  { userId: String(doc.userId), workspaceId: String(doc.userId) },
                  doc.file.mediaId,
                );
              } catch (error) {
                logger.warn('Failed to purge expired media document', {
                  documentId: String(doc._id),
                  error,
                });
              }
            } else if (doc.file?.storageKey) {
              try {
                await storage.delete(doc.file.storageKey, String(doc.file.url ?? ''));
              } catch (error) {
                logger.warn('Failed to purge expired document blob', {
                  documentId: String(doc._id),
                  error,
                });
              }
            }
          }
        }
      }

      if (entity === 'loan') {
        const expiredLoans = await LoanModel.find(expiredFilter).select('_id').lean().exec();
        const loanIds = expiredLoans.map((l) => String(l._id));
        if (loanIds.length > 0) {
          await LoanPaymentModel.deleteMany({ loanId: { $in: loanIds } }).exec();
        }
      } else if (entity === 'holding') {
        const expiredHoldings = await HoldingModel.find(expiredFilter).select('_id').lean().exec();
        const holdingIds = expiredHoldings.map((h) => String(h._id));
        if (holdingIds.length > 0) {
          await InvestmentTransactionModel.deleteMany({ holdingId: { $in: holdingIds } }).exec();
        }
      } else if (entity === 'bill') {
        const expiredBills = await BillModel.find(expiredFilter).select('_id').lean().exec();
        const billIds = expiredBills.map((b) => String(b._id));
        if (billIds.length > 0) {
          await BillPaymentModel.deleteMany({ billId: { $in: billIds } }).exec();
        }
      }

      const result = await descriptor.model.deleteMany(expiredFilter).exec();
      const deletedCount = result.deletedCount ?? 0;
      if (deletedCount > 0) {
        purgedByEntity[entity] = deletedCount;
        purgedTotal += deletedCount;
      }
    }

    return {
      purgedTotal,
      cutoffIso: cutoff.toISOString(),
      purgedByEntity,
    };
  }
}

export const trashService = new TrashService();
