import type { ClientSession } from 'mongoose';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { connectToDatabase, withTransaction } from '@/lib/mongoose';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import {
  buildMonthlyBalanceTrend,
  computeCreditCardMetrics,
  computeNetWorthSummary,
  computeReconciliationBreakdown,
  type MonthlyNetFlowEntry,
} from '@/modules/accounts/calculations';
import {
  AccountModel,
  type AccountDocument,
  type BalanceAdjustmentDocument,
  type TransferDocument,
} from '@/modules/accounts/model';
import {
  accountRepository,
  balanceAdjustmentRepository,
  transferRepository,
} from '@/modules/accounts/repository';
import type {
  AccountActivityRow,
  AccountDetailResponse,
  AccountDTO,
  AccountsOverviewResponse,
  AdjustBalanceInput,
  BalanceAdjustmentDTO,
  CreateAccountInput,
  DeleteAccountQuery,
  DeleteAccountResult,
  ListAccountsQuery,
  ReconcileAccountInput,
  ReconciliationResult,
  TransferAccountsInput,
  TransferDTO,
  UpdateAccountInput,
} from '@/modules/accounts/schema';
import { auditService } from '@/modules/activity/service';
import { CategoryModel } from '@/modules/categories/model';

function toIso(date: Date | string): string {
  return date instanceof Date ? date.toISOString() : String(date);
}

function mapAccountDto(doc: AccountDocument): AccountDTO {
  const creditMetrics = computeCreditCardMetrics({
    type: doc.type,
    currentBalance: doc.currentBalance,
    creditLimit: doc.creditLimit ?? null,
    billingDay: doc.billingDay ?? null,
    dueDay: doc.dueDay ?? null,
  });

  return {
    id: String(doc._id),
    userId: doc.userId,
    name: doc.name,
    type: doc.type,
    bankName: doc.bankName ?? null,
    last4: doc.last4 ?? null,
    currency: doc.currency,
    openingBalance: Math.trunc(doc.openingBalance ?? 0),
    currentBalance: Math.trunc(doc.currentBalance ?? 0),
    minimumBalance: typeof doc.minimumBalance === 'number' ? Math.trunc(doc.minimumBalance) : null,
    color: doc.color ?? 'sky',
    icon: doc.icon ?? 'landmark',
    isDefault: Boolean(doc.isDefault),
    isArchived: Boolean(doc.isArchived),
    sortOrder: doc.sortOrder ?? 0,
    creditLimit: typeof doc.creditLimit === 'number' ? Math.trunc(doc.creditLimit) : null,
    billingDay: typeof doc.billingDay === 'number' ? doc.billingDay : null,
    dueDay: typeof doc.dueDay === 'number' ? doc.dueDay : null,
    creditMetrics,
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

function mapTransferDto(doc: TransferDocument): TransferDTO {
  return {
    id: String(doc._id),
    userId: doc.userId,
    fromAccountId: doc.fromAccountId,
    toAccountId: doc.toAccountId,
    amountMinor: Math.trunc(doc.amountMinor),
    feeMinor: Math.trunc(doc.feeMinor ?? 0),
    currency: doc.currency,
    note: doc.note ?? '',
    occurredAt: toIso(doc.occurredAt),
    createdAt: toIso(doc.createdAt),
  };
}

function mapAdjustmentDto(doc: BalanceAdjustmentDocument): BalanceAdjustmentDTO {
  return {
    id: String(doc._id),
    userId: doc.userId,
    accountId: doc.accountId,
    previousBalanceMinor: Math.trunc(doc.previousBalanceMinor),
    newBalanceMinor: Math.trunc(doc.newBalanceMinor),
    deltaMinor: Math.trunc(doc.deltaMinor),
    reason: doc.reason,
    performedAt: toIso(doc.performedAt),
  };
}

function isStandaloneReplicaSetError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: number }).code;
  const message = String((error as { message?: string }).message ?? '');
  return (
    code === 20 ||
    message.includes('Transaction numbers are only allowed on a replica set') ||
    message.includes('replica set member or mongos')
  );
}

/**
 * Runs balance mutations inside a MongoDB ACID transaction on replica sets,
 * degrading safely on local standalone MongoDB nodes during development.
 */
async function runTransactional<T>(work: (session?: ClientSession) => Promise<T>): Promise<T> {
  try {
    return await withTransaction((session) => work(session));
  } catch (error) {
    if (isStandaloneReplicaSetError(error)) {
      logger.warn('MongoDB standalone instance detected; executing account mutation sequentially');
      return work(undefined);
    }
    throw error;
  }
}

async function invalidateAccountCaches(userId: string, accountIds: string[] = []): Promise<void> {
  await cacheDelete(
    CACHE_KEYS.ACCOUNT_BALANCES(userId),
    CACHE_KEYS.DASHBOARD_SUMMARY(userId),
    ...accountIds.map((id) => CACHE_KEYS.ACCOUNT_DETAIL(userId, id)),
  );
}

function toMonthKeyUtc(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Seeds a default Cash account (0 minor units) during new-user onboarding.
 */
export async function seedDefaultCashAccountForUser(
  userId: string,
  currency: CurrencyCode = DEFAULT_CURRENCY,
  session?: ClientSession,
): Promise<AccountDocument> {
  await connectToDatabase();
  const doc = new AccountModel({
    userId,
    name: 'Cash',
    type: 'cash',
    bankName: null,
    last4: null,
    currency,
    openingBalance: 0,
    currentBalance: 0,
    color: 'teal',
    icon: 'wallet',
    isDefault: true,
    isArchived: false,
    sortOrder: 1,
    creditLimit: null,
    billingDay: null,
    dueDay: null,
    deletedAt: null,
  });
  const saved = await doc.save(session ? { session } : undefined);
  return saved.toObject();
}

export const accountsService = {
  async listAccounts(userId: string, query: ListAccountsQuery): Promise<AccountsOverviewResponse> {
    const isDefaultQuery =
      !query.type &&
      !query.includeArchived &&
      !query.search &&
      query.sortBy === 'sortOrder' &&
      query.sortOrder === 'asc';

    if (isDefaultQuery) {
      const cached = await cacheGet<AccountsOverviewResponse>(CACHE_KEYS.ACCOUNT_BALANCES(userId));
      if (cached) return cached;
    }

    const allDocs = await accountRepository.findAllForUser(userId, { includeArchived: true });
    const summary = computeNetWorthSummary(allDocs);

    const searchLower = query.search?.trim().toLowerCase() ?? '';
    let filtered = allDocs.filter((doc) => {
      if (!query.includeArchived && doc.isArchived) return false;
      if (query.type && doc.type !== query.type) return false;
      if (searchLower) {
        const matchName = doc.name.toLowerCase().includes(searchLower);
        const matchBank = (doc.bankName ?? '').toLowerCase().includes(searchLower);
        const matchLast4 = (doc.last4 ?? '').includes(searchLower);
        if (!matchName && !matchBank && !matchLast4) return false;
      }
      return true;
    });

    const dir = query.sortOrder === 'desc' ? -1 : 1;
    filtered = filtered.sort((a, b) => {
      if (query.sortBy === 'name') return a.name.localeCompare(b.name) * dir;
      if (query.sortBy === 'currentBalance') {
        return (a.currentBalance - b.currentBalance) * dir;
      }
      if (query.sortBy === 'createdAt') {
        return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
      }
      if (a.sortOrder !== b.sortOrder) return (a.sortOrder - b.sortOrder) * dir;
      return a.name.localeCompare(b.name);
    });

    const start = (query.page - 1) * query.limit;
    const paged = filtered.slice(start, start + query.limit).map(mapAccountDto);
    const response: AccountsOverviewResponse = { accounts: paged, summary };

    if (isDefaultQuery) {
      await cacheSet(
        CACHE_KEYS.ACCOUNT_BALANCES(userId),
        response,
        CACHE_TTL_SECONDS.ACCOUNT_BALANCES,
      );
    }

    return response;
  },

  async createAccount(userId: string, input: CreateAccountInput): Promise<AccountDTO> {
    const created = await runTransactional(async (session) => {
      if (input.isDefault) {
        await accountRepository.clearDefaultFlag(userId, undefined, session);
      }

      const sortOrder = await accountRepository.getNextSortOrder(userId, session);
      return accountRepository.create(
        userId,
        {
          name: input.name.trim(),
          type: input.type,
          bankName: input.bankName,
          last4: input.last4,
          currency: input.currency,
          openingBalance: Math.trunc(input.openingBalance),
          currentBalance: Math.trunc(input.openingBalance),
          minimumBalance: input.type === 'credit_card' ? null : (input.minimumBalance ?? null),
          color: input.color,
          icon: input.icon,
          isDefault: Boolean(input.isDefault),
          isArchived: false,
          sortOrder,
          creditLimit: input.type === 'credit_card' ? input.creditLimit : null,
          billingDay: input.type === 'credit_card' ? input.billingDay : null,
          dueDay: input.type === 'credit_card' ? input.dueDay : null,
        },
        session,
      );
    });

    await invalidateAccountCaches(userId, [String(created._id)]);
    const createdDto = mapAccountDto(created);
    await auditService.record({
      userId,
      entity: 'account',
      entityId: createdDto.id,
      entityLabel: createdDto.name,
      action: 'create',
      after: createdDto as unknown as Record<string, unknown>,
    });
    return createdDto;
  },

  async updateAccount(
    userId: string,
    accountId: string,
    input: UpdateAccountInput,
  ): Promise<AccountDTO> {
    if (input.restore) {
      const restored = await accountRepository.restoreById(userId, accountId);
      if (!restored) throw new NotFoundError('Account');
      await invalidateAccountCaches(userId, [accountId]);
      const restoredDto = mapAccountDto(restored);
      await auditService.record({
        userId,
        entity: 'account',
        entityId: restoredDto.id,
        entityLabel: restoredDto.name,
        action: 'restore',
        after: restoredDto as unknown as Record<string, unknown>,
      });
      return restoredDto;
    }

    const { beforeDoc, updated } = await runTransactional(async (session) => {
      const existing = await accountRepository.findById(userId, accountId, { session });
      if (!existing) throw new NotFoundError('Account');

      if (input.isDefault) {
        await accountRepository.clearDefaultFlag(userId, accountId, session);
      }

      const updateSet: Record<string, unknown> = {};
      if (input.name !== undefined) updateSet.name = input.name.trim();
      if (input.bankName !== undefined) updateSet.bankName = input.bankName;
      if (input.last4 !== undefined) updateSet.last4 = input.last4;
      if (input.color !== undefined) updateSet.color = input.color;
      if (input.icon !== undefined) updateSet.icon = input.icon;
      if (input.isDefault !== undefined) updateSet.isDefault = input.isDefault;
      if (input.isArchived !== undefined) updateSet.isArchived = input.isArchived;
      if (input.sortOrder !== undefined) updateSet.sortOrder = input.sortOrder;
      if (input.minimumBalance !== undefined && existing.type !== 'credit_card') {
        updateSet.minimumBalance = input.minimumBalance;
      }

      if (existing.type === 'credit_card') {
        if (input.creditLimit !== undefined) updateSet.creditLimit = input.creditLimit;
        if (input.billingDay !== undefined) updateSet.billingDay = input.billingDay;
        if (input.dueDay !== undefined) updateSet.dueDay = input.dueDay;
      }

      const saved = await accountRepository.updateById(
        userId,
        accountId,
        { $set: updateSet },
        session,
      );
      if (!saved) throw new NotFoundError('Account');
      return { beforeDoc: existing, updated: saved };
    });

    await invalidateAccountCaches(userId, [accountId]);
    const updatedDto = mapAccountDto(updated);
    await auditService.record({
      userId,
      entity: 'account',
      entityId: updatedDto.id,
      entityLabel: updatedDto.name,
      action: 'update',
      before: mapAccountDto(beforeDoc) as unknown as Record<string, unknown>,
      after: updatedDto as unknown as Record<string, unknown>,
    });
    return updatedDto;
  },

  /**
   * Archives the account instead of deleting whenever linked transactions or transfers exist.
   */
  async deleteAccount(
    userId: string,
    accountId: string,
    query: DeleteAccountQuery,
  ): Promise<DeleteAccountResult> {
    const existing = await accountRepository.findById(userId, accountId);
    if (!existing) throw new NotFoundError('Account');

    const [txCount, transferCount] = await Promise.all([
      accountRepository.countLinkedTransactions(userId, accountId),
      transferRepository.countForAccount(userId, accountId),
    ]);
    const linkedRecordsCount = txCount + transferCount;

    if (query.archiveOnly || linkedRecordsCount > 0) {
      await accountRepository.updateById(userId, accountId, {
        $set: { isArchived: true, isDefault: false },
      });
      await invalidateAccountCaches(userId, [accountId]);
      return {
        accountId,
        action: 'archived',
        linkedRecordsCount,
      };
    }

    await accountRepository.softDeleteById(userId, accountId);
    await invalidateAccountCaches(userId, [accountId]);
    await auditService.record({
      userId,
      entity: 'account',
      entityId: accountId,
      entityLabel: existing.name,
      action: 'delete',
      before: mapAccountDto(existing) as unknown as Record<string, unknown>,
    });
    return {
      accountId,
      action: 'deleted',
      linkedRecordsCount: 0,
    };
  },

  /**
   * Transfers money between two accounts atomically inside a MongoDB transaction.
   * Source decreases by (amount + fee); destination increases by amount.
   */
  async transferBetweenAccounts(
    userId: string,
    input: TransferAccountsInput,
  ): Promise<{ transfer: TransferDTO; fromAccount: AccountDTO; toAccount: AccountDTO }> {
    const result = await runTransactional(async (session) => {
      const [source, destination] = await Promise.all([
        accountRepository.findById(userId, input.fromAccountId, { session }),
        accountRepository.findById(userId, input.toAccountId, { session }),
      ]);

      if (!source) throw new NotFoundError('Source account');
      if (!destination) throw new NotFoundError('Destination account');

      if (source.isArchived || destination.isArchived) {
        throw new ValidationError('Archived accounts cannot participate in transfers');
      }

      if (source.currency !== destination.currency) {
        throw new ValidationError(
          `Currency mismatch (${source.currency} to ${destination.currency}). Cross-currency transfers require matching account currencies.`,
        );
      }

      const amountMinor = Math.trunc(input.amountMinor);
      const feeMinor = Math.trunc(input.feeMinor ?? 0);
      const totalDebit = amountMinor + feeMinor;

      const [updatedSource, updatedDestination, createdTransfer] = await Promise.all([
        accountRepository.incrementBalance(userId, input.fromAccountId, -totalDebit, session),
        accountRepository.incrementBalance(userId, input.toAccountId, amountMinor, session),
        transferRepository.create(
          userId,
          {
            fromAccountId: input.fromAccountId,
            toAccountId: input.toAccountId,
            amountMinor,
            feeMinor,
            currency: source.currency,
            note: input.note.trim(),
            occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
          },
          session,
        ),
      ]);

      if (!updatedSource || !updatedDestination) {
        throw new NotFoundError('Account');
      }

      return {
        transfer: mapTransferDto(createdTransfer),
        fromAccount: mapAccountDto(updatedSource),
        toAccount: mapAccountDto(updatedDestination),
      };
    });

    await invalidateAccountCaches(userId, [input.fromAccountId, input.toAccountId]);
    await auditService.record({
      userId,
      entity: 'transfer',
      entityId: result.transfer.id,
      entityLabel: `${result.fromAccount.name} → ${result.toAccount.name}`,
      action: 'create',
      after: result.transfer as unknown as Record<string, unknown>,
    });
    return result;
  },

  /**
   * Adjusts an account's balance atomically and creates an immutable audit record with reason.
   */
  async adjustBalance(
    userId: string,
    accountId: string,
    input: AdjustBalanceInput,
  ): Promise<{ account: AccountDTO; adjustment: BalanceAdjustmentDTO }> {
    const result = await runTransactional(async (session) => {
      const existing = await accountRepository.findById(userId, accountId, { session });
      if (!existing) throw new NotFoundError('Account');

      const previousBalanceMinor = Math.trunc(existing.currentBalance);
      const newBalanceMinor = Math.trunc(input.newBalanceMinor);
      const deltaMinor = newBalanceMinor - previousBalanceMinor;

      if (deltaMinor === 0) {
        throw new ValidationError('New balance matches the current account balance');
      }

      const [updatedAccount, auditEntry] = await Promise.all([
        accountRepository.setBalance(userId, accountId, newBalanceMinor, session),
        balanceAdjustmentRepository.create(
          userId,
          {
            accountId,
            previousBalanceMinor,
            newBalanceMinor,
            deltaMinor,
            reason: input.reason.trim(),
            performedAt: new Date(),
          },
          session,
        ),
      ]);

      if (!updatedAccount) throw new NotFoundError('Account');

      return {
        account: mapAccountDto(updatedAccount),
        adjustment: mapAdjustmentDto(auditEntry),
      };
    });

    await invalidateAccountCaches(userId, [accountId]);
    return result;
  },

  /**
   * Derives expected balance from opening balance + transactions + transfers + adjustments
   * and optionally applies the reconciled balance inside a transaction.
   */
  async reconcileAccount(
    userId: string,
    accountId: string,
    options: ReconcileAccountInput = { applyFix: false },
  ): Promise<ReconciliationResult> {
    const result = await runTransactional(async (session) => {
      const existing = await accountRepository.findById(userId, accountId, { session });
      if (!existing) throw new NotFoundError('Account');

      const [transactionDeltaMinor, transferTotals, adjustmentDeltaMinor] = await Promise.all([
        accountRepository.aggregateTransactionDelta(userId, accountId, session),
        transferRepository.aggregateTotalsForAccount(userId, accountId, session),
        balanceAdjustmentRepository.sumAdjustmentsForAccount(userId, accountId, session),
      ]);

      const breakdown = computeReconciliationBreakdown({
        accountId,
        openingBalanceMinor: existing.openingBalance,
        storedBalanceMinor: existing.currentBalance,
        transactionDeltaMinor,
        transferInMinor: transferTotals.transferInMinor,
        transferOutMinor: transferTotals.transferOutMinor,
        transferFeesMinor: transferTotals.transferFeesMinor,
        adjustmentDeltaMinor,
        appliedFix: false,
      });

      if (options.applyFix && !breakdown.isReconciled) {
        await accountRepository.setBalance(
          userId,
          accountId,
          breakdown.derivedBalanceMinor,
          session,
        );
        return {
          ...breakdown,
          storedBalanceMinor: breakdown.derivedBalanceMinor,
          discrepancyMinor: 0,
          isReconciled: true,
          appliedFix: true,
        };
      }

      return breakdown;
    });

    if (result.appliedFix) {
      await invalidateAccountCaches(userId, [accountId]);
    }

    return result;
  },

  async reorderAccounts(userId: string, orderedIds: readonly string[]): Promise<{ count: number }> {
    await accountRepository.reorderAccounts(userId, orderedIds);
    await invalidateAccountCaches(userId);
    return { count: orderedIds.length };
  },

  /**
   * Returns complete Account Detail view: account metadata, monthly in/out, 6-month balance trend,
   * unified recent transactions/transfers/adjustments, and live reconciliation status.
   */
  async getAccountDetail(userId: string, accountId: string): Promise<AccountDetailResponse> {
    const doc = await accountRepository.findById(userId, accountId);
    if (!doc) throw new NotFoundError('Account');

    const now = new Date();
    const sixMonthsAgoUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const currentMonthKey = toMonthKeyUtc(now);

    const [allAccounts, categories, transactions, transfers, adjustments, reconciliation] =
      await Promise.all([
        accountRepository.findAllForUser(userId, { includeArchived: true }),
        CategoryModel.find({ userId, deletedAt: null }).select('_id name').lean().exec(),
        // Load most recent entries across all dates so historical Excel imports always appear
        accountRepository.findTransactionsInRange(userId, accountId, null, 200),
        transferRepository.findForAccountSince(userId, accountId, null, 100),
        balanceAdjustmentRepository.findForAccountSince(userId, accountId, null, 100),
        this.reconcileAccount(userId, accountId, { applyFix: false }),
      ]);

    const accountNameById = new Map(allAccounts.map((acc) => [String(acc._id), acc.name]));
    const categoryNameById = new Map(categories.map((cat) => [String(cat._id), cat.name]));
    const monthlyFlows = new Map<string, MonthlyNetFlowEntry>();

    const addFlow = (date: Date, inflow: number, outflow: number, netDelta: number) => {
      if (date < sixMonthsAgoUtc) return;
      const key = toMonthKeyUtc(date);
      const current = monthlyFlows.get(key) ?? {
        inflowMinor: 0,
        outflowMinor: 0,
        netDeltaMinor: 0,
      };
      current.inflowMinor += inflow;
      current.outflowMinor += outflow;
      current.netDeltaMinor += netDelta;
      monthlyFlows.set(key, current);
    };

    const activity: AccountActivityRow[] = [];

    for (const tx of transactions) {
      const amt = Math.abs(Math.trunc(tx.amountMinor ?? tx.amount ?? 0));
      const occurredAt = tx.occurredAt instanceof Date ? tx.occurredAt : new Date(tx.occurredAt);
      const isIncome = tx.type === 'income';
      addFlow(occurredAt, isIncome ? amt : 0, isIncome ? 0 : amt, isIncome ? amt : -amt);

      const categoryLabel = tx.categoryId ? categoryNameById.get(String(tx.categoryId)) : undefined;
      const subtitleParts = [categoryLabel, tx.description?.trim() || undefined].filter(
        (v): v is string => Boolean(v),
      );

      activity.push({
        id: `tx-${String(tx._id)}`,
        kind: 'transaction',
        title:
          tx.title ?? tx.description ?? (isIncome ? 'Income Transaction' : 'Expense Transaction'),
        subtitle: subtitleParts.length > 0 ? subtitleParts.join(' · ') : 'Ledger transaction',
        direction: isIncome ? 'in' : 'out',
        amountMinor: amt,
        occurredAt: occurredAt.toISOString(),
      });
    }

    for (const tr of transfers) {
      const occurredAt = tr.occurredAt instanceof Date ? tr.occurredAt : new Date(tr.occurredAt);
      const isIncoming = tr.toAccountId === accountId;
      const amt = Math.trunc(tr.amountMinor);
      const fee = Math.trunc(tr.feeMinor ?? 0);

      if (isIncoming) {
        addFlow(occurredAt, amt, 0, amt);
        const fromName = accountNameById.get(tr.fromAccountId) ?? 'Another Account';
        activity.push({
          id: `tr-${String(tr._id)}`,
          kind: 'transfer',
          title: `Transfer from ${fromName}`,
          subtitle: tr.note || 'Internal account transfer',
          direction: 'in',
          amountMinor: amt,
          occurredAt: occurredAt.toISOString(),
        });
      } else {
        const totalOut = amt + fee;
        addFlow(occurredAt, 0, totalOut, -totalOut);
        const toName = accountNameById.get(tr.toAccountId) ?? 'Another Account';
        activity.push({
          id: `tr-${String(tr._id)}`,
          kind: 'transfer',
          title: `Transfer to ${toName}`,
          subtitle: tr.note || (fee > 0 ? 'Includes transfer fee' : 'Internal account transfer'),
          direction: 'out',
          amountMinor: totalOut,
          feeMinor: fee > 0 ? fee : undefined,
          occurredAt: occurredAt.toISOString(),
        });
      }
    }

    for (const adj of adjustments) {
      const performedAt =
        adj.performedAt instanceof Date ? adj.performedAt : new Date(adj.performedAt);
      const delta = Math.trunc(adj.deltaMinor);
      addFlow(performedAt, delta > 0 ? delta : 0, delta < 0 ? Math.abs(delta) : 0, delta);

      activity.push({
        id: `adj-${String(adj._id)}`,
        kind: 'adjustment',
        title: 'Balance Adjustment',
        subtitle: adj.reason,
        direction: delta > 0 ? 'in' : delta < 0 ? 'out' : 'neutral',
        amountMinor: Math.abs(delta),
        occurredAt: performedAt.toISOString(),
      });
    }

    activity.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

    const currentMonthFlow = monthlyFlows.get(currentMonthKey) ?? {
      inflowMinor: 0,
      outflowMinor: 0,
      netDeltaMinor: 0,
    };

    const balanceTrend = buildMonthlyBalanceTrend({
      currentBalanceMinor: doc.currentBalance,
      monthlyFlows,
      months: 6,
      now,
    });

    return {
      account: mapAccountDto(doc),
      monthlyInflowMinor: currentMonthFlow.inflowMinor,
      monthlyOutflowMinor: currentMonthFlow.outflowMinor,
      netMonthlyMinor: currentMonthFlow.inflowMinor - currentMonthFlow.outflowMinor,
      balanceTrend,
      recentActivity: activity.slice(0, 200),
      reconciliation,
    };
  },
};
