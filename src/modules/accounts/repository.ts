import mongoose, { type ClientSession, type QueryFilter } from 'mongoose';
import { ACCOUNT_LIMITS, type AccountType } from '@/constants/accounts';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  AccountModel,
  BalanceAdjustmentModel,
  TransferModel,
  type AccountDocument,
  type BalanceAdjustmentDocument,
  type TransferDocument,
} from '@/modules/accounts/model';

export interface ExternalTransactionRecord {
  _id: unknown;
  title?: string;
  description?: string;
  type: 'income' | 'expense' | 'transfer';
  amountMinor?: number;
  amount?: number;
  categoryId?: string;
  occurredAt: Date;
}

function buildAccountIdFilter(
  accountId: string,
): string | { $in: Array<string | mongoose.Types.ObjectId> } {
  if (mongoose.Types.ObjectId.isValid(accountId)) {
    return { $in: [accountId, new mongoose.Types.ObjectId(accountId)] };
  }
  return accountId;
}

export class AccountRepository extends BaseRepository<AccountDocument> {
  constructor() {
    super(AccountModel, {
      allowedSortFields: ['sortOrder', 'name', 'currentBalance'],
      defaultSortField: 'sortOrder',
    });
  }

  async findAllForUser(
    userId: string,
    options: { includeArchived?: boolean; type?: AccountType; session?: ClientSession } = {},
  ): Promise<AccountDocument[]> {
    await connectToDatabase();
    const filter: QueryFilter<AccountDocument> = {
      userId,
      deletedAt: null,
      ...(options.type ? { type: options.type } : {}),
      ...(options.includeArchived ? {} : { isArchived: false }),
    };

    return this.model
      .find(filter)
      .sort({ sortOrder: 1, createdAt: 1 })
      .limit(ACCOUNT_LIMITS.MAX_ACCOUNTS_PER_LIST)
      .session(options.session ?? null)
      .lean<AccountDocument[]>()
      .exec();
  }

  async getNextSortOrder(userId: string, session?: ClientSession): Promise<number> {
    await connectToDatabase();
    const last = await this.model
      .findOne({ userId, deletedAt: null })
      .sort({ sortOrder: -1 })
      .select({ sortOrder: 1 })
      .session(session ?? null)
      .lean<{ sortOrder?: number }>()
      .exec();

    return typeof last?.sortOrder === 'number' ? last.sortOrder + 1 : 1;
  }

  async clearDefaultFlag(
    userId: string,
    excludeId?: string,
    session?: ClientSession,
  ): Promise<void> {
    await connectToDatabase();
    const filter: QueryFilter<AccountDocument> = {
      userId,
      isDefault: true,
      deletedAt: null,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    };
    await this.model.updateMany(filter, { $set: { isDefault: false } }, { session }).exec();
  }

  async incrementBalance(
    userId: string,
    accountId: string,
    deltaMinor: number,
    session?: ClientSession,
  ): Promise<AccountDocument | null> {
    await connectToDatabase();
    return this.model
      .findOneAndUpdate(
        { _id: accountId, userId, deletedAt: null },
        { $inc: { currentBalance: Math.trunc(deltaMinor) } },
        { returnDocument: 'after', session },
      )
      .lean<AccountDocument>()
      .exec();
  }

  async setBalance(
    userId: string,
    accountId: string,
    newBalanceMinor: number,
    session?: ClientSession,
  ): Promise<AccountDocument | null> {
    await connectToDatabase();
    return this.model
      .findOneAndUpdate(
        { _id: accountId, userId, deletedAt: null },
        { $set: { currentBalance: Math.trunc(newBalanceMinor) } },
        { returnDocument: 'after', session },
      )
      .lean<AccountDocument>()
      .exec();
  }

  async reorderAccounts(
    userId: string,
    orderedIds: readonly string[],
    session?: ClientSession,
  ): Promise<void> {
    if (orderedIds.length === 0) return;
    await connectToDatabase();
    const ops = orderedIds.map((id, index) => ({
      updateOne: {
        filter: { _id: id, userId, deletedAt: null },
        update: { $set: { sortOrder: index + 1 } },
      },
    }));
    await this.model.bulkWrite(ops, session ? { session } : undefined);
  }

  async countLinkedTransactions(
    userId: string,
    accountId: string,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    const txCollection = mongoose.connection.collection('transactions');
    const incomeCollection = mongoose.connection.collection('incomes');
    const expenseCollection = mongoose.connection.collection('expenses');
    const accountIdFilter = buildAccountIdFilter(accountId);
    const [txCount, incomeCount, expenseCount] = await Promise.all([
      txCollection.countDocuments(
        { userId, accountId: accountIdFilter, deletedAt: null },
        session ? { session } : undefined,
      ),
      incomeCollection.countDocuments(
        { userId, accountId: accountIdFilter, deletedAt: null },
        session ? { session } : undefined,
      ),
      expenseCollection.countDocuments(
        { userId, accountId: accountIdFilter, deletedAt: null },
        session ? { session } : undefined,
      ),
    ]);
    return txCount + incomeCount + expenseCount;
  }

  async aggregateTransactionDelta(
    userId: string,
    accountId: string,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    const txCollection = mongoose.connection.collection('transactions');
    const incomeCollection = mongoose.connection.collection('incomes');
    const expenseCollection = mongoose.connection.collection('expenses');
    const accountIdFilter = buildAccountIdFilter(accountId);
    const [rows, incomeRows, expenseRows] = await Promise.all([
      txCollection
        .aggregate<{ _id: string; totalMinor: number }>(
          [
            {
              $match: {
                userId,
                accountId: accountIdFilter,
                deletedAt: null,
                type: { $in: ['income', 'expense'] },
              },
            },
            {
              $group: {
                _id: '$type',
                totalMinor: {
                  $sum: {
                    $abs: { $ifNull: ['$amountMinor', { $ifNull: ['$amount', 0] }] },
                  },
                },
              },
            },
          ],
          session ? { session } : undefined,
        )
        .toArray(),
      incomeCollection
        .aggregate<{ totalMinor: number }>(
          [
            {
              $match: {
                userId,
                accountId: accountIdFilter,
                deletedAt: null,
                status: { $in: ['received', null] },
              },
            },
            {
              $group: {
                _id: null,
                totalMinor: { $sum: { $abs: '$amount' } },
              },
            },
          ],
          session ? { session } : undefined,
        )
        .toArray(),
      expenseCollection
        .aggregate<{ totalMinor: number }>(
          [
            {
              $match: {
                userId,
                accountId: accountIdFilter,
                deletedAt: null,
              },
            },
            {
              $group: {
                _id: null,
                totalMinor: { $sum: { $abs: '$amount' } },
              },
            },
          ],
          session ? { session } : undefined,
        )
        .toArray(),
    ]);

    let delta =
      Math.trunc(incomeRows[0]?.totalMinor ?? 0) - Math.trunc(expenseRows[0]?.totalMinor ?? 0);
    for (const row of rows) {
      if (row._id === 'income') delta += Math.trunc(row.totalMinor ?? 0);
      if (row._id === 'expense') delta -= Math.trunc(row.totalMinor ?? 0);
    }
    return delta;
  }

  async findTransactionsInRange(
    userId: string,
    accountId: string,
    startUtc?: Date | null,
    limit = 200,
  ): Promise<ExternalTransactionRecord[]> {
    await connectToDatabase();
    const txCollection = mongoose.connection.collection('transactions');
    const incomeCollection = mongoose.connection.collection('incomes');
    const expenseCollection = mongoose.connection.collection('expenses');
    const accountIdFilter = buildAccountIdFilter(accountId);

    const [txRows, incomeRows, expenseRows] = await Promise.all([
      txCollection
        .find<ExternalTransactionRecord>({
          userId,
          accountId: accountIdFilter,
          deletedAt: null,
          ...(startUtc ? { occurredAt: { $gte: startUtc } } : {}),
        })
        .sort({ occurredAt: -1 })
        .limit(limit)
        .toArray(),
      incomeCollection
        .find<{
          _id: unknown;
          title?: string;
          notes?: string;
          amount: number;
          categoryId?: string;
          date: Date;
        }>({
          userId,
          accountId: accountIdFilter,
          deletedAt: null,
          status: { $in: ['received', null] },
          ...(startUtc ? { date: { $gte: startUtc } } : {}),
        })
        .sort({ date: -1 })
        .limit(limit)
        .toArray(),
      expenseCollection
        .find<{
          _id: unknown;
          merchant?: string;
          notes?: string;
          amount: number;
          categoryId?: string;
          date: Date;
        }>({
          userId,
          accountId: accountIdFilter,
          deletedAt: null,
          ...(startUtc ? { date: { $gte: startUtc } } : {}),
        })
        .sort({ date: -1 })
        .limit(limit)
        .toArray(),
    ]);

    const mappedIncomes: ExternalTransactionRecord[] = incomeRows.map((inc) => ({
      _id: inc._id,
      title: inc.title,
      description: inc.notes,
      type: 'income',
      amountMinor: Math.trunc(inc.amount),
      categoryId: inc.categoryId,
      occurredAt: new Date(inc.date),
    }));

    const mappedExpenses: ExternalTransactionRecord[] = expenseRows.map((exp) => ({
      _id: exp._id,
      title: exp.merchant,
      description: exp.notes,
      type: 'expense',
      amountMinor: Math.trunc(exp.amount),
      categoryId: exp.categoryId,
      occurredAt: new Date(exp.date),
    }));

    return [...txRows, ...mappedIncomes, ...mappedExpenses]
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
      .slice(0, limit);
  }
}

export class TransferRepository extends BaseRepository<TransferDocument> {
  constructor() {
    super(TransferModel, {
      allowedSortFields: ['occurredAt', 'amountMinor'],
      defaultSortField: 'occurredAt',
    });
  }

  async countForAccount(
    userId: string,
    accountId: string,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    return this.model
      .countDocuments({
        userId,
        deletedAt: null,
        $or: [{ fromAccountId: accountId }, { toAccountId: accountId }],
      })
      .session(session ?? null)
      .exec();
  }

  async findForAccountSince(
    userId: string,
    accountId: string,
    startUtc?: Date | null,
    limit = 100,
  ): Promise<TransferDocument[]> {
    await connectToDatabase();
    return this.model
      .find({
        userId,
        deletedAt: null,
        ...(startUtc ? { occurredAt: { $gte: startUtc } } : {}),
        $or: [{ fromAccountId: accountId }, { toAccountId: accountId }],
      })
      .sort({ occurredAt: -1 })
      .limit(limit)
      .lean<TransferDocument[]>()
      .exec();
  }

  async aggregateTotalsForAccount(
    userId: string,
    accountId: string,
    session?: ClientSession,
  ): Promise<{ transferInMinor: number; transferOutMinor: number; transferFeesMinor: number }> {
    await connectToDatabase();
    const [incoming, outgoing] = await Promise.all([
      this.model
        .aggregate<{ total: number }>([
          { $match: { userId, toAccountId: accountId, deletedAt: null } },
          { $group: { _id: null, total: { $sum: '$amountMinor' } } },
        ])
        .session(session ?? null)
        .exec(),
      this.model
        .aggregate<{ totalAmount: number; totalFee: number }>([
          { $match: { userId, fromAccountId: accountId, deletedAt: null } },
          {
            $group: {
              _id: null,
              totalAmount: { $sum: '$amountMinor' },
              totalFee: { $sum: '$feeMinor' },
            },
          },
        ])
        .session(session ?? null)
        .exec(),
    ]);

    return {
      transferInMinor: Math.trunc(incoming[0]?.total ?? 0),
      transferOutMinor: Math.trunc(outgoing[0]?.totalAmount ?? 0),
      transferFeesMinor: Math.trunc(outgoing[0]?.totalFee ?? 0),
    };
  }
}

export class BalanceAdjustmentRepository extends BaseRepository<BalanceAdjustmentDocument> {
  constructor() {
    super(BalanceAdjustmentModel, {
      allowedSortFields: ['performedAt'],
      defaultSortField: 'performedAt',
    });
  }

  async findForAccountSince(
    userId: string,
    accountId: string,
    startUtc?: Date | null,
    limit = 100,
  ): Promise<BalanceAdjustmentDocument[]> {
    await connectToDatabase();
    return this.model
      .find({
        userId,
        accountId,
        deletedAt: null,
        ...(startUtc ? { performedAt: { $gte: startUtc } } : {}),
      })
      .sort({ performedAt: -1 })
      .limit(limit)
      .lean<BalanceAdjustmentDocument[]>()
      .exec();
  }

  async sumAdjustmentsForAccount(
    userId: string,
    accountId: string,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    const rows = await this.model
      .aggregate<{ totalDelta: number }>([
        { $match: { userId, accountId, deletedAt: null } },
        { $group: { _id: null, totalDelta: { $sum: '$deltaMinor' } } },
      ])
      .session(session ?? null)
      .exec();

    return Math.trunc(rows[0]?.totalDelta ?? 0);
  }
}

export const accountRepository = new AccountRepository();
export const transferRepository = new TransferRepository();
export const balanceAdjustmentRepository = new BalanceAdjustmentRepository();
