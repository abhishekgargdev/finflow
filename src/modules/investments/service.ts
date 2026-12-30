import { getEnv } from '@/config/env';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import type { CurrencyCode } from '@/constants/currencies';
import { INVESTMENT_LIMITS, type PriceChartRange } from '@/constants/investments';
import { buildInvestmentLossAlertTemplate, buildSipReminderTemplate } from '@/lib/email';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { formatMoney } from '@/lib/money';
import { withTransaction } from '@/lib/mongoose';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import { accountRepository } from '@/modules/accounts/repository';
import { UserModel } from '@/modules/auth/model';
import { categoryRepository } from '@/modules/categories/repository';
import { incomeService } from '@/modules/income/service';
import { analyzeHoldingMove } from '@/modules/investments/ai-analyzer';
import {
  advanceSipDate,
  buildFixedReturnHistorySeries,
  buildPortfolioAllocations,
  calculateFixedReturnValuation,
  calculateXirr,
  evaluateLossAlert,
  isFixedReturnAsset,
  recomputeHoldingLedger,
  type XirrCashFlow,
} from '@/modules/investments/calculations';
import { marketDataService } from '@/modules/investments/market-data';
import {
  InvestmentTransactionModel,
  type HoldingDocument,
  type InvestmentAlertDocument,
  type InvestmentTransactionDocument,
} from '@/modules/investments/model';
import { fetchPortfolioNews, fetchSymbolNews } from '@/modules/investments/news';
import {
  holdingRepository,
  investmentAlertRepository,
  investmentTransactionRepository,
  watchlistRepository,
} from '@/modules/investments/repository';
import type {
  BatchPricesBody,
  CreateHoldingInput,
  CreateInvestmentTransactionInput,
  HoldingAiAnalysisDTO,
  HoldingDetailDTO,
  HoldingDTO,
  InvestmentAlertDTO,
  InvestmentTransactionDTO,
  ListHoldingsQuery,
  ListTransactionsQuery,
  MarketNewsItemDTO,
  MarketQuoteDTO,
  PortfolioSummaryDTO,
  UpdateHoldingInput,
  WatchlistAddInput,
  WatchlistItemDTO,
} from '@/modules/investments/schema';
import { NotificationService } from '@/modules/notifications/service';
import type { PaginationMeta } from '@/types/api';

async function invalidateInvestmentCaches(userId: string): Promise<void> {
  await Promise.all([
    cacheDelete(CACHE_KEYS.INVESTMENTS_PORTFOLIO(userId)),
    cacheDelete(CACHE_KEYS.ACCOUNT_BALANCES(userId)),
    cacheDelete(CACHE_KEYS.DASHBOARD_SUMMARY(userId)),
  ]);
}

function toTransactionDTO(
  doc: InvestmentTransactionDocument,
  holding?: Pick<HoldingDocument, 'symbol' | 'name'>,
): InvestmentTransactionDTO {
  const isPayout = doc.type === 'dividend' || doc.type === 'interest';
  const totalMinor = isPayout
    ? Math.trunc(doc.price)
    : Math.round(doc.quantity * doc.price) + Math.trunc(doc.fees);

  return {
    id: String(doc._id),
    holdingId: doc.holdingId,
    holdingSymbol: holding?.symbol,
    holdingName: holding?.name,
    type: doc.type,
    quantity: doc.quantity,
    priceMinor: Math.trunc(doc.price),
    totalMinor,
    feesMinor: Math.trunc(doc.fees),
    date: new Date(doc.date).toISOString(),
    accountId: doc.accountId ?? null,
    notes: doc.notes ?? '',
    linkedIncomeId: doc.linkedIncomeId ?? null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

function toAlertDTO(doc: InvestmentAlertDocument): InvestmentAlertDTO {
  return {
    id: String(doc._id),
    holdingId: doc.holdingId ?? null,
    type: doc.type,
    symbol: doc.symbol,
    title: doc.title,
    message: doc.message,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

/**
 * Combines holding document, transaction ledger, and live/fixed-return valuation into a HoldingDTO.
 */
function buildHoldingDTO(params: {
  doc: HoldingDocument;
  transactions: InvestmentTransactionDocument[];
  quote: MarketQuoteDTO | null;
  now?: Date;
}): { dto: HoldingDTO; cashFlows: XirrCashFlow[] } {
  const { doc, transactions, quote } = params;
  const now = params.now ?? new Date();

  const ledger =
    transactions.length > 0
      ? recomputeHoldingLedger(
          transactions.map((t) => ({
            type: t.type,
            quantity: t.quantity,
            priceMinor: Math.trunc(t.price),
            feesMinor: Math.trunc(t.fees),
            date: new Date(t.date),
          })),
        )
      : {
          quantity: doc.quantity,
          avgBuyPriceMinor: Math.trunc(doc.avgBuyPrice),
          investedMinor: Math.round(doc.quantity * doc.avgBuyPrice),
          realizedPnlMinor: 0,
          totalFeesMinor: 0,
          totalDividendInterestMinor: 0,
          cashFlows:
            doc.quantity > 0 && doc.avgBuyPrice > 0
              ? [
                  {
                    amount: -Math.round(doc.quantity * doc.avgBuyPrice),
                    date: doc.fixedReturn?.startDate
                      ? new Date(doc.fixedReturn.startDate)
                      : new Date(doc.createdAt ?? now),
                  },
                ]
              : [],
        };

  const quantity = ledger.quantity;
  const avgBuyPriceMinor = ledger.avgBuyPriceMinor;
  const investedMinor = ledger.investedMinor;

  let currentPriceMinor = avgBuyPriceMinor;
  let currentValueMinor = investedMinor;
  let dayChangeMinor = 0;
  let dayChangePercent = 0;
  let priceProvider = 'manual-cost';
  let isStalePrice = false;
  let staleReason: string | null = null;
  let priceFetchedAt = now.toISOString();

  if (isFixedReturnAsset(doc.assetType) && doc.fixedReturn) {
    const fixed = calculateFixedReturnValuation({
      assetType: doc.assetType,
      principalMinor: investedMinor,
      annualRatePercent: doc.fixedReturn.annualRatePercent,
      startDate: new Date(doc.fixedReturn.startDate),
      maturityDate: doc.fixedReturn.maturityDate ? new Date(doc.fixedReturn.maturityDate) : null,
      compoundingFrequency: doc.fixedReturn.compoundingFrequency,
      monthlyInstallmentMinor: doc.fixedReturn.monthlyInstallmentMinor ?? null,
      asOf: now,
    });
    currentValueMinor = fixed.currentValueMinor;
    currentPriceMinor = quantity > 0 ? Math.round(currentValueMinor / quantity) : currentValueMinor;
    dayChangeMinor = fixed.dailyAccrualMinor;
    dayChangePercent = fixed.dailyChangePercent;
    priceProvider = 'fixed-return-model';
    isStalePrice = false;
  } else if (quote) {
    currentPriceMinor = quote.priceMinor;
    currentValueMinor = Math.round(quantity * quote.priceMinor);
    dayChangeMinor = Math.round(quantity * quote.changeMinor);
    dayChangePercent = quote.changePercent;
    priceProvider = quote.provider;
    isStalePrice = quote.isStale;
    staleReason = quote.staleReason;
    priceFetchedAt = quote.fetchedAt;
  } else if (doc.assetType !== 'real_estate' && doc.assetType !== 'other') {
    isStalePrice = true;
    staleReason = 'Awaiting live market quote; displaying average buy cost';
  }

  const unrealizedPnlMinor = currentValueMinor - investedMinor;
  const unrealizedPnlPercent =
    investedMinor > 0 ? Math.round((unrealizedPnlMinor / investedMinor) * 10_000) / 100 : 0;

  const xirrFlows: XirrCashFlow[] = [...ledger.cashFlows];
  if (currentValueMinor > 0) {
    xirrFlows.push({ amount: currentValueMinor, date: now });
  }
  const xirrPercent = calculateXirr(xirrFlows);

  const dto: HoldingDTO = {
    id: String(doc._id),
    assetType: doc.assetType,
    symbol: doc.symbol,
    name: doc.name,
    exchange: doc.exchange ?? '',
    quantity,
    avgBuyPriceMinor,
    currentPriceMinor,
    dayChangeMinor,
    dayChangePercent,
    investedMinor,
    currentValueMinor,
    unrealizedPnlMinor,
    unrealizedPnlPercent,
    realizedPnlMinor: ledger.realizedPnlMinor,
    totalFeesMinor: ledger.totalFeesMinor,
    totalDividendInterestMinor: ledger.totalDividendInterestMinor,
    xirrPercent,
    allocationPercent: 0,
    currency: doc.currency,
    accountId: doc.accountId ?? null,
    notes: doc.notes ?? '',
    fixedReturn: doc.fixedReturn
      ? {
          annualRatePercent: doc.fixedReturn.annualRatePercent,
          startDate: new Date(doc.fixedReturn.startDate).toISOString(),
          maturityDate: doc.fixedReturn.maturityDate
            ? new Date(doc.fixedReturn.maturityDate).toISOString()
            : null,
          compoundingFrequency: doc.fixedReturn.compoundingFrequency,
          monthlyInstallmentMinor: doc.fixedReturn.monthlyInstallmentMinor ?? null,
        }
      : null,
    sip: doc.sip
      ? {
          amountMinor: Math.trunc(doc.sip.amountMinor),
          frequency: doc.sip.frequency,
          dayOfMonth: doc.sip.dayOfMonth,
          nextRunAt: new Date(doc.sip.nextRunAt).toISOString(),
          active: doc.sip.active,
          autoPostAccountId: doc.sip.autoPostAccountId ?? null,
        }
      : null,
    lossAlertThresholdPercent: doc.lossAlertThresholdPercent ?? null,
    autoPostIncome: Boolean(doc.autoPostIncome),
    priceProvider,
    isStalePrice,
    staleReason,
    priceFetchedAt,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : now.toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : now.toISOString(),
  };

  return { dto, cashFlows: ledger.cashFlows };
}

async function hydrateHoldingsWithQuotes(
  userId: string,
  docs: HoldingDocument[],
  forceRefresh = false,
): Promise<{ holdings: HoldingDTO[]; allCashFlows: XirrCashFlow[] }> {
  const holdingIds = docs.map((d) => String(d._id));
  const [txs, quotesMap] = await Promise.all([
    investmentTransactionRepository.findByHoldingIds(userId, holdingIds),
    marketDataService.getQuotesBatch(
      docs
        .filter(
          (d) =>
            !isFixedReturnAsset(d.assetType) &&
            d.assetType !== 'real_estate' &&
            d.assetType !== 'other',
        )
        .map((d) => ({
          symbol: d.symbol,
          assetType: d.assetType,
          exchange: d.exchange,
          currency: d.currency,
          forceRefresh,
        })),
    ),
  ]);

  const txByHolding = new Map<string, InvestmentTransactionDocument[]>();
  for (const tx of txs) {
    const arr = txByHolding.get(tx.holdingId) ?? [];
    arr.push(tx);
    txByHolding.set(tx.holdingId, arr);
  }

  const now = new Date();
  const holdings: HoldingDTO[] = [];
  const allCashFlows: XirrCashFlow[] = [];

  for (const doc of docs) {
    const quoteKey = `${doc.assetType}:${doc.symbol.toUpperCase()}:${doc.currency}`;
    const quote = quotesMap.get(quoteKey) ?? null;
    const { dto, cashFlows } = buildHoldingDTO({
      doc,
      transactions: txByHolding.get(String(doc._id)) ?? [],
      quote,
      now,
    });
    holdings.push(dto);
    allCashFlows.push(...cashFlows);
  }

  const totalValue = holdings.reduce((sum, h) => sum + Math.max(0, h.currentValueMinor), 0);
  for (const h of holdings) {
    h.allocationPercent =
      totalValue > 0
        ? Math.round((Math.max(0, h.currentValueMinor) / totalValue) * 10_000) / 100
        : 0;
  }

  return { holdings, allCashFlows };
}

export const investmentsService = {
  async getPortfolioSummary(userId: string, forceRefresh = false): Promise<PortfolioSummaryDTO> {
    const cacheKey = CACHE_KEYS.INVESTMENTS_PORTFOLIO(userId);
    if (!forceRefresh) {
      const cached = await cacheGet<PortfolioSummaryDTO>(cacheKey);
      if (cached) return cached;
    }

    const [userDoc, docs, unreadAlerts] = await Promise.all([
      UserModel.findById(userId).select({ currency: 1 }).lean().exec(),
      holdingRepository.findAllForUser(userId),
      investmentAlertRepository.findUnread(userId, 20),
    ]);

    const userCurrency = (userDoc?.currency ?? 'INR') as CurrencyCode;
    const { holdings, allCashFlows } = await hydrateHoldingsWithQuotes(userId, docs, forceRefresh);

    let totalInvestedMinor = 0;
    let currentValueMinor = 0;
    let dayChangeMinor = 0;
    let realizedPnlMinor = 0;
    let totalDividendInterestMinor = 0;
    let totalFeesMinor = 0;
    let monthlySipCommitmentMinor = 0;
    let activeSipsCount = 0;
    let staleCount = 0;

    const upcomingSips: PortfolioSummaryDTO['upcomingSips'] = [];

    for (const h of holdings) {
      totalInvestedMinor += h.investedMinor;
      currentValueMinor += h.currentValueMinor;
      dayChangeMinor += h.dayChangeMinor;
      realizedPnlMinor += h.realizedPnlMinor;
      totalDividendInterestMinor += h.totalDividendInterestMinor;
      totalFeesMinor += h.totalFeesMinor;
      if (h.isStalePrice) staleCount += 1;

      if (h.sip?.active) {
        activeSipsCount += 1;
        monthlySipCommitmentMinor +=
          h.sip.frequency === 'weekly' ? Math.round(h.sip.amountMinor * 4.333) : h.sip.amountMinor;
        upcomingSips.push({
          holdingId: h.id,
          symbol: h.symbol,
          name: h.name,
          amountMinor: h.sip.amountMinor,
          currency: h.currency,
          nextRunAt: h.sip.nextRunAt,
          frequency: h.sip.frequency,
        });
      }
    }

    upcomingSips.sort((a, b) => new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime());

    const unrealizedPnlMinor = currentValueMinor - totalInvestedMinor;
    const totalPnlMinor = unrealizedPnlMinor + realizedPnlMinor + totalDividendInterestMinor;
    const totalPnlPercent =
      totalInvestedMinor > 0
        ? Math.round((unrealizedPnlMinor / totalInvestedMinor) * 10_000) / 100
        : 0;

    const prevValue = currentValueMinor - dayChangeMinor;
    const dayChangePercent =
      prevValue > 0 ? Math.round((dayChangeMinor / prevValue) * 10_000) / 100 : 0;

    const portfolioFlows: XirrCashFlow[] = [...allCashFlows];
    if (currentValueMinor > 0) {
      portfolioFlows.push({ amount: currentValueMinor, date: new Date() });
    }
    const xirrPercent = calculateXirr(portfolioFlows);

    const { byAssetType, byHolding } = buildPortfolioAllocations(holdings);

    const activeHoldings = holdings.filter((h) => h.investedMinor > 0);
    const topGainers = [...activeHoldings]
      .filter((h) => h.unrealizedPnlPercent > 0)
      .sort((a, b) => b.unrealizedPnlPercent - a.unrealizedPnlPercent)
      .slice(0, 5);
    const topLosers = [...activeHoldings]
      .filter((h) => h.unrealizedPnlPercent < 0)
      .sort((a, b) => a.unrealizedPnlPercent - b.unrealizedPnlPercent)
      .slice(0, 5);

    const summary: PortfolioSummaryDTO = {
      currency: userCurrency,
      totalInvestedMinor,
      currentValueMinor,
      dayChangeMinor,
      dayChangePercent,
      totalPnlMinor,
      totalPnlPercent,
      unrealizedPnlMinor,
      realizedPnlMinor,
      totalDividendInterestMinor,
      totalFeesMinor,
      xirrPercent,
      holdingsCount: holdings.length,
      monthlySipCommitmentMinor,
      activeSipsCount,
      staleCount,
      allocationByAssetType: byAssetType,
      allocationByHolding: byHolding,
      topGainers,
      topLosers,
      upcomingSips,
      unreadAlerts: unreadAlerts.map(toAlertDTO),
      holdings: [...holdings].sort((a, b) => b.currentValueMinor - a.currentValueMinor),
    };

    await cacheSet(cacheKey, summary, CACHE_TTL_SECONDS.INVESTMENTS_PORTFOLIO);
    return summary;
  },

  async listHoldings(
    userId: string,
    query: ListHoldingsQuery,
  ): Promise<{ items: HoldingDTO[]; pagination: PaginationMeta }> {
    const docs = await holdingRepository.findAllForUser(userId, {
      assetType: query.assetType,
      search: query.search,
    });
    const { holdings } = await hydrateHoldingsWithQuotes(userId, docs);

    const dir = query.sortOrder === 'desc' ? -1 : 1;
    holdings.sort((a, b) => {
      if (query.sortBy === 'pnl') return (a.unrealizedPnlMinor - b.unrealizedPnlMinor) * dir;
      if (query.sortBy === 'pnlPercent')
        return (a.unrealizedPnlPercent - b.unrealizedPnlPercent) * dir;
      if (query.sortBy === 'name') return a.name.localeCompare(b.name) * dir;
      if (query.sortBy === 'createdAt')
        return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
      return (a.currentValueMinor - b.currentValueMinor) * dir;
    });

    const total = holdings.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const offset = (query.page - 1) * query.limit;

    return {
      items: holdings.slice(offset, offset + query.limit),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1,
      },
    };
  },

  async getHoldingDetail(
    userId: string,
    holdingId: string,
    range: PriceChartRange = '1M',
  ): Promise<HoldingDetailDTO> {
    const doc = await holdingRepository.findById(userId, holdingId);
    if (!doc) throw new NotFoundError('Holding');

    const [transactions, quote] = await Promise.all([
      investmentTransactionRepository.findByHoldingIds(userId, [holdingId]),
      marketDataService.getQuote({
        symbol: doc.symbol,
        assetType: doc.assetType,
        exchange: doc.exchange,
        currency: doc.currency,
      }),
    ]);

    const { dto } = buildHoldingDTO({ doc, transactions, quote });

    let priceHistory =
      isFixedReturnAsset(doc.assetType) && doc.fixedReturn
        ? buildFixedReturnHistorySeries({
            assetType: doc.assetType,
            principalMinor: dto.investedMinor,
            annualRatePercent: doc.fixedReturn.annualRatePercent,
            startDate: new Date(doc.fixedReturn.startDate),
            maturityDate: doc.fixedReturn.maturityDate
              ? new Date(doc.fixedReturn.maturityDate)
              : null,
            compoundingFrequency: doc.fixedReturn.compoundingFrequency,
            monthlyInstallmentMinor: doc.fixedReturn.monthlyInstallmentMinor ?? null,
          })
        : await marketDataService.getPriceHistory({
            symbol: doc.symbol,
            assetType: doc.assetType,
            exchange: doc.exchange,
            currency: doc.currency,
            range,
          });

    if (priceHistory.length === 0 && dto.currentPriceMinor > 0) {
      priceHistory = [
        {
          timestamp: dto.priceFetchedAt,
          label: dto.priceFetchedAt.slice(0, 10),
          priceMinor: dto.currentPriceMinor,
        },
      ];
    }

    return {
      holding: dto,
      transactions: transactions.map((t) => toTransactionDTO(t, doc)),
      priceHistory,
      range,
    };
  },

  async createHolding(userId: string, input: CreateHoldingInput): Promise<HoldingDTO> {
    if (input.accountId) {
      const account = await accountRepository.findById(userId, input.accountId);
      if (!account || account.isArchived) {
        throw new ValidationError('Selected account is unavailable or archived');
      }
    }

    const existingCount = (await holdingRepository.findAllForUser(userId)).length;
    if (existingCount >= INVESTMENT_LIMITS.MAX_HOLDINGS_PER_USER) {
      throw new ConflictError('Maximum holdings limit reached');
    }

    const createdDoc = await withTransaction(async (session) => {
      const holding = await holdingRepository.create(
        userId,
        {
          assetType: input.assetType,
          symbol: input.symbol,
          name: input.name,
          exchange: input.exchange,
          quantity: input.quantity,
          avgBuyPrice: Math.trunc(input.avgBuyPrice),
          currency: input.currency,
          accountId: input.accountId,
          notes: input.notes,
          fixedReturn: input.fixedReturn ?? null,
          sip: input.sip ?? null,
          lossAlertThresholdPercent: input.lossAlertThresholdPercent ?? null,
          autoPostIncome: Boolean(input.autoPostIncome),
          lastLossAlertAt: null,
          lastSipRemindedAt: null,
          deletedAt: null,
        } as Partial<HoldingDocument>,
        session,
      );

      if (input.quantity > 0 && input.avgBuyPrice > 0) {
        const txDate = input.purchaseDate ?? input.fixedReturn?.startDate ?? new Date();
        await investmentTransactionRepository.create(
          userId,
          {
            holdingId: String(holding._id),
            type: 'buy',
            quantity: input.quantity,
            price: Math.trunc(input.avgBuyPrice),
            fees: 0,
            date: txDate,
            accountId: input.accountId,
            notes: 'Initial position',
            linkedIncomeId: null,
            deletedAt: null,
          } as Partial<InvestmentTransactionDocument>,
          session,
        );

        if (input.syncAccountBalance && input.accountId) {
          const totalCostMinor = Math.round(input.quantity * input.avgBuyPrice);
          await accountRepository.incrementBalance(
            userId,
            input.accountId,
            -totalCostMinor,
            session,
          );
        }
      }

      return holding;
    });

    await invalidateInvestmentCaches(userId);
    const { holdings } = await hydrateHoldingsWithQuotes(userId, [createdDoc]);
    return holdings[0];
  },

  async updateHolding(
    userId: string,
    holdingId: string,
    input: UpdateHoldingInput,
  ): Promise<HoldingDTO> {
    const existing = await holdingRepository.findById(userId, holdingId);
    if (!existing) throw new NotFoundError('Holding');

    if (input.accountId) {
      const account = await accountRepository.findById(userId, input.accountId);
      if (!account || account.isArchived) {
        throw new ValidationError('Selected account is unavailable or archived');
      }
    }

    const updated = await holdingRepository.updateById(userId, holdingId, {
      $set: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.exchange !== undefined ? { exchange: input.exchange } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.accountId !== undefined ? { accountId: input.accountId } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.fixedReturn !== undefined ? { fixedReturn: input.fixedReturn } : {}),
        ...(input.sip !== undefined ? { sip: input.sip } : {}),
        ...(input.lossAlertThresholdPercent !== undefined
          ? { lossAlertThresholdPercent: input.lossAlertThresholdPercent }
          : {}),
        ...(input.autoPostIncome !== undefined ? { autoPostIncome: input.autoPostIncome } : {}),
      },
    });

    if (!updated) throw new NotFoundError('Holding');
    await invalidateInvestmentCaches(userId);

    const { holdings } = await hydrateHoldingsWithQuotes(userId, [updated]);
    return holdings[0];
  },

  async deleteHolding(userId: string, holdingId: string): Promise<{ id: string }> {
    const existing = await holdingRepository.findById(userId, holdingId);
    if (!existing) throw new NotFoundError('Holding');

    const now = new Date();
    await holdingRepository.softDeleteById(userId, holdingId);
    await InvestmentTransactionModel.updateMany(
      { userId, holdingId, deletedAt: null },
      { $set: { deletedAt: now } },
    ).exec();
    await invalidateInvestmentCaches(userId);
    return { id: holdingId };
  },

  async listTransactions(
    userId: string,
    query: ListTransactionsQuery,
  ): Promise<{ items: InvestmentTransactionDTO[]; pagination: PaginationMeta }> {
    const result = await investmentTransactionRepository.listForUser(userId, query);
    const holdings = await holdingRepository.findAllForUser(userId);
    const holdingMap = new Map(holdings.map((h) => [String(h._id), h]));

    return {
      items: result.items.map((tx) => toTransactionDTO(tx, holdingMap.get(tx.holdingId))),
      pagination: result.pagination,
    };
  },

  async recordTransaction(
    userId: string,
    input: CreateInvestmentTransactionInput,
  ): Promise<{ transaction: InvestmentTransactionDTO; holding: HoldingDTO }> {
    const holding = await holdingRepository.findById(userId, input.holdingId);
    if (!holding) throw new NotFoundError('Holding');

    const effectiveAccountId = input.accountId ?? holding.accountId;
    if (effectiveAccountId && (input.syncAccountBalance || input.postToIncome)) {
      const account = await accountRepository.findById(userId, effectiveAccountId);
      if (!account || account.isArchived) {
        throw new ValidationError('Selected account is unavailable or archived');
      }
    }

    const existingTxs = await investmentTransactionRepository.findByHoldingIds(userId, [
      input.holdingId,
    ]);

    if (input.type === 'sell') {
      const currentLedger = recomputeHoldingLedger(
        existingTxs.map((t) => ({
          type: t.type,
          quantity: t.quantity,
          priceMinor: Math.trunc(t.price),
          feesMinor: Math.trunc(t.fees),
          date: new Date(t.date),
        })),
      );
      if (input.quantity > currentLedger.quantity + 1e-6) {
        throw new ValidationError(
          `Cannot sell ${input.quantity} units; current holding quantity is ${currentLedger.quantity}`,
        );
      }
    }

    // Optional auto-posting of dividend/interest into personal Income module
    let linkedIncomeId: string | null = null;
    const shouldPostIncome =
      (input.type === 'dividend' || input.type === 'interest') &&
      (input.postToIncome || holding.autoPostIncome) &&
      Boolean(effectiveAccountId);

    if (shouldPostIncome && effectiveAccountId) {
      const netPayoutMinor = Math.max(0, Math.trunc(input.price) - Math.trunc(input.fees));
      if (netPayoutMinor > 0) {
        const categories = await categoryRepository.findAllForTree(userId, {
          type: 'income',
          includeArchived: false,
        });
        const preferred =
          input.type === 'dividend'
            ? ['dividends', 'investment', 'investments', 'other income', 'other']
            : ['interest', 'investment', 'investments', 'other income', 'other'];
        const matched =
          categories.find((c) => preferred.includes(c.name.trim().toLowerCase())) ?? categories[0];

        if (matched) {
          const createdIncome = await incomeService.createIncome(userId, {
            accountId: effectiveAccountId,
            categoryId: String(matched._id),
            amount: netPayoutMinor,
            currency: holding.currency,
            date: input.date.toISOString(),
            title: `${holding.symbol} ${input.type === 'dividend' ? 'Dividend' : 'Interest'}`,
            notes: input.notes || `Auto-posted from ${holding.name}`,
            tags: ['investment', input.type],
            attachments: [],
            isRecurring: false,
            recurrenceRule: null,
            status: 'received',
          });
          linkedIncomeId = createdIncome.id;
        }
      }
    }

    let createdTx: InvestmentTransactionDocument;
    try {
      createdTx = await withTransaction(async (session) => {
        const txDoc = await investmentTransactionRepository.create(
          userId,
          {
            holdingId: input.holdingId,
            type: input.type,
            quantity: input.type === 'dividend' || input.type === 'interest' ? 0 : input.quantity,
            price: Math.trunc(input.price),
            fees: Math.trunc(input.fees),
            date: input.date,
            accountId: effectiveAccountId ?? null,
            notes: input.notes,
            linkedIncomeId,
            deletedAt: null,
          } as Partial<InvestmentTransactionDocument>,
          session,
        );

        const nextLedger = recomputeHoldingLedger([
          ...existingTxs.map((t) => ({
            type: t.type,
            quantity: t.quantity,
            priceMinor: Math.trunc(t.price),
            feesMinor: Math.trunc(t.fees),
            date: new Date(t.date),
          })),
          {
            type: txDoc.type,
            quantity: txDoc.quantity,
            priceMinor: Math.trunc(txDoc.price),
            feesMinor: Math.trunc(txDoc.fees),
            date: new Date(txDoc.date),
          },
        ]);

        await holdingRepository.updateDerivedCostBasis(
          userId,
          input.holdingId,
          nextLedger.quantity,
          nextLedger.avgBuyPriceMinor,
          session,
        );

        // Advance SIP nextRunAt when user logs a SIP transaction
        if (input.type === 'sip' && holding.sip?.active) {
          const nextRun = advanceSipDate(
            new Date(holding.sip.nextRunAt),
            holding.sip.frequency,
            holding.sip.dayOfMonth,
            input.date,
          );
          await holdingRepository.updateSipNextRun(userId, input.holdingId, nextRun, session);
        }

        // Sync bank/brokerage account balance atomically for buy/sell/sip (skip if already posted via Income)
        if (input.syncAccountBalance && effectiveAccountId && !linkedIncomeId) {
          let deltaMinor = 0;
          if (input.type === 'buy' || input.type === 'sip') {
            deltaMinor = -(Math.round(input.quantity * input.price) + Math.trunc(input.fees));
          } else if (input.type === 'sell') {
            deltaMinor = Math.round(input.quantity * input.price) - Math.trunc(input.fees);
          } else {
            deltaMinor = Math.trunc(input.price) - Math.trunc(input.fees);
          }

          if (deltaMinor !== 0) {
            await accountRepository.incrementBalance(
              userId,
              effectiveAccountId,
              deltaMinor,
              session,
            );
          }
        }

        return txDoc;
      });
    } catch (error) {
      if (linkedIncomeId) {
        await incomeService
          .deleteIncome(userId, linkedIncomeId)
          .catch((rollbackErr) =>
            logger.warn('Failed to roll back linked investment income entry', { rollbackErr }),
          );
      }
      throw error;
    }

    await invalidateInvestmentCaches(userId);
    const refreshedHolding = await holdingRepository.findById(userId, input.holdingId);
    if (!refreshedHolding) throw new NotFoundError('Holding');
    const { holdings } = await hydrateHoldingsWithQuotes(userId, [refreshedHolding]);

    return {
      transaction: toTransactionDTO(createdTx, refreshedHolding),
      holding: holdings[0],
    };
  },

  async deleteTransaction(userId: string, transactionId: string): Promise<{ id: string }> {
    const tx = await investmentTransactionRepository.findById(userId, transactionId);
    if (!tx) throw new NotFoundError('Investment transaction');

    await withTransaction(async (session) => {
      await investmentTransactionRepository.softDeleteById(userId, transactionId, session);
      const remaining = (
        await investmentTransactionRepository.findByHoldingIds(userId, [tx.holdingId])
      ).filter((item) => String(item._id) !== transactionId);

      const nextLedger = recomputeHoldingLedger(
        remaining.map((t) => ({
          type: t.type,
          quantity: t.quantity,
          priceMinor: Math.trunc(t.price),
          feesMinor: Math.trunc(t.fees),
          date: new Date(t.date),
        })),
      );
      await holdingRepository.updateDerivedCostBasis(
        userId,
        tx.holdingId,
        nextLedger.quantity,
        nextLedger.avgBuyPriceMinor,
        session,
      );
    });

    // Reverse linked auto-posted Income row & account credit if present
    if (tx.linkedIncomeId) {
      await incomeService.deleteIncome(userId, tx.linkedIncomeId).catch((err) =>
        logger.warn('Linked investment income could not be reversed on transaction delete', {
          transactionId,
          err,
        }),
      );
    }

    await invalidateInvestmentCaches(userId);
    return { id: transactionId };
  },

  async fetchBatchPrices(body: BatchPricesBody): Promise<MarketQuoteDTO[]> {
    const map = await marketDataService.getQuotesBatch(
      body.items.map((item) => ({
        symbol: item.symbol,
        assetType: item.assetType,
        exchange: item.exchange,
        currency: item.currency,
        forceRefresh: body.forceRefresh,
      })),
    );
    return Array.from(map.values());
  },

  async getWatchlist(userId: string): Promise<WatchlistItemDTO[]> {
    const doc = await watchlistRepository.findForUser(userId);
    const symbols = doc?.symbols ?? [];
    if (symbols.length === 0) return [];

    const quotes = await marketDataService.getQuotesBatch(
      symbols.map((s) => ({
        symbol: s.symbol,
        assetType: s.assetType,
        exchange: s.exchange,
        currency: s.currency,
      })),
    );

    return symbols.map((s) => ({
      symbol: s.symbol,
      name: s.name,
      assetType: s.assetType,
      exchange: s.exchange,
      currency: s.currency,
      addedAt: new Date(s.addedAt).toISOString(),
      quote: quotes.get(`${s.assetType}:${s.symbol.toUpperCase()}:${s.currency}`) ?? null,
    }));
  },

  async addToWatchlist(userId: string, input: WatchlistAddInput): Promise<WatchlistItemDTO[]> {
    const existing = await watchlistRepository.findForUser(userId);
    if ((existing?.symbols.length ?? 0) >= INVESTMENT_LIMITS.MAX_WATCHLIST_SYMBOLS) {
      throw new ConflictError('Watchlist limit reached (50 symbols max)');
    }

    await watchlistRepository.addSymbol(userId, {
      symbol: input.symbol,
      name: input.name,
      assetType: input.assetType,
      exchange: input.exchange,
      currency: input.currency,
      addedAt: new Date(),
    });

    return this.getWatchlist(userId);
  },

  async removeFromWatchlist(userId: string, symbol: string): Promise<WatchlistItemDTO[]> {
    await watchlistRepository.removeSymbol(userId, symbol);
    return this.getWatchlist(userId);
  },

  async getNews(
    userId: string,
    params: { symbol?: string; limit: number },
  ): Promise<MarketNewsItemDTO[]> {
    if (params.symbol) {
      const holdings = await holdingRepository.findAllForUser(userId);
      const matched = holdings.find((h) => h.symbol === params.symbol);
      return fetchSymbolNews({
        symbol: params.symbol,
        name: matched?.name,
        limit: params.limit,
      });
    }

    const holdings = await holdingRepository.findAllForUser(userId);
    const targets = holdings
      .filter((h) => !isFixedReturnAsset(h.assetType) && h.assetType !== 'real_estate')
      .map((h) => ({ symbol: h.symbol, name: h.name }));

    if (targets.length === 0) {
      return fetchSymbolNews({ symbol: 'NIFTY', name: 'Indian stock market', limit: params.limit });
    }

    return fetchPortfolioNews(targets, params.limit);
  },

  async analyzeHolding(userId: string, holdingId: string): Promise<HoldingAiAnalysisDTO> {
    const detail = await this.getHoldingDetail(userId, holdingId, '1M');
    const headlines = await fetchSymbolNews({
      symbol: detail.holding.symbol,
      name: detail.holding.name,
      limit: 6,
    });

    return analyzeHoldingMove({
      holding: detail.holding,
      headlines,
    });
  },

  async markAlertsRead(
    userId: string,
    options: { alertIds?: string[]; markAll?: boolean },
  ): Promise<{ updated: number }> {
    const updated = await investmentAlertRepository.markRead(userId, options);
    await cacheDelete(CACHE_KEYS.INVESTMENTS_PORTFOLIO(userId));
    return { updated };
  },

  /**
   * Idempotent cron routine executed via GET /api/cron/investments-refresh.
   * Refreshes market quotes, evaluates user loss alert thresholds, and checks SIP reminders due within 24h.
   */
  async processPriceRefreshCron(): Promise<{
    holdingsScanned: number;
    quotesRefreshed: number;
    lossAlertsCreated: number;
    sipRemindersCreated: number;
    emailsSent: number;
  }> {
    const holdings = await holdingRepository.findAllActiveAcrossUsers(500);
    const now = new Date();
    const utcDayKey = now.toISOString().slice(0, 10);

    const liveRequests = holdings
      .filter(
        (h) =>
          !isFixedReturnAsset(h.assetType) &&
          h.assetType !== 'real_estate' &&
          h.assetType !== 'other',
      )
      .map((h) => ({
        symbol: h.symbol,
        assetType: h.assetType,
        exchange: h.exchange,
        currency: h.currency,
        forceRefresh: true,
      }));

    const quotesMap = await marketDataService.getQuotesBatch(liveRequests);
    const touchedUsers = new Set<string>();
    const userCache = new Map<string, { name: string; email: string } | null>();

    const getUser = async (uid: string) => {
      if (userCache.has(uid)) return userCache.get(uid) ?? null;
      const doc = await UserModel.findById(uid).select({ name: 1, email: 1 }).lean().exec();
      const val = doc?.email ? { name: doc.name || 'Investor', email: doc.email } : null;
      userCache.set(uid, val);
      return val;
    };

    const appUrl = getEnv().APP_URL;
    let lossAlertsCreated = 0;
    let sipRemindersCreated = 0;
    let emailsSent = 0;

    for (const h of holdings) {
      touchedUsers.add(h.userId);
      const holdingId = String(h._id);
      const quote = quotesMap.get(`${h.assetType}:${h.symbol.toUpperCase()}:${h.currency}`) ?? null;

      // 1. Loss Alert evaluation
      if (quote && !quote.isStale && h.lossAlertThresholdPercent && h.avgBuyPrice > 0) {
        const check = evaluateLossAlert({
          avgBuyPriceMinor: Math.trunc(h.avgBuyPrice),
          currentPriceMinor: quote.priceMinor,
          lossAlertThresholdPercent: h.lossAlertThresholdPercent,
        });

        if (check.triggered) {
          const created = await investmentAlertRepository.createIdempotent({
            userId: h.userId,
            holdingId,
            type: 'loss_alert',
            symbol: h.symbol,
            title: `${h.symbol} down ${check.dropPercent.toFixed(1)}%`,
            message: `${h.name} (${h.symbol}) dropped ${check.dropPercent.toFixed(2)}% below your average buy price, crossing your ${h.lossAlertThresholdPercent}% alert threshold.`,
            idempotencyKey: `loss:${holdingId}:${utcDayKey}`,
            readAt: null,
          });

          if (created) {
            lossAlertsCreated += 1;
            await holdingRepository.markAlertTimestamp(holdingId, 'lastLossAlertAt', now);

            const owner = await getUser(h.userId);
            try {
              const tpl = owner
                ? buildInvestmentLossAlertTemplate({
                    ownerName: owner.name,
                    symbol: h.symbol,
                    holdingName: h.name,
                    dropPercent: check.dropPercent,
                    thresholdPercent: h.lossAlertThresholdPercent,
                    formattedCurrentPrice: formatMoney(quote.priceMinor, { currency: h.currency }),
                    formattedAvgPrice: formatMoney(Math.trunc(h.avgBuyPrice), {
                      currency: h.currency,
                    }),
                    holdingUrl: `${appUrl}/investments/${holdingId}`,
                  })
                : undefined;

              const notifyRes = await NotificationService.notify(h.userId, {
                type: 'investment_alert',
                severity: 'warning',
                title: `${h.symbol} down ${check.dropPercent.toFixed(1)}%`,
                body: `${h.name} (${h.symbol}) dropped ${check.dropPercent.toFixed(2)}% below your average buy price, crossing your ${h.lossAlertThresholdPercent}% alert threshold.`,
                link: `/investments/${holdingId}`,
                dedupeKey: `inv-loss:${holdingId}:${utcDayKey}`,
                emailTemplate: tpl,
                metadata: { holdingId, symbol: h.symbol },
              });
              if (notifyRes.delivery.email === 'sent') {
                emailsSent += 1;
              }
            } catch (error) {
              logger.warn('Could not dispatch investment loss notification', { holdingId, error });
            }
          }
        }
      }

      // 2. SIP Reminder check (due today or within next 24h)
      if (h.sip?.active && h.sip.nextRunAt) {
        const dueMs = new Date(h.sip.nextRunAt).getTime();
        const horizonMs = now.getTime() + 86_400_000;
        if (dueMs <= horizonMs) {
          const dueDayKey = new Date(dueMs).toISOString().slice(0, 10);
          const formattedSip = formatMoney(Math.trunc(h.sip.amountMinor), { currency: h.currency });
          const created = await investmentAlertRepository.createIdempotent({
            userId: h.userId,
            holdingId,
            type: 'sip_reminder',
            symbol: h.symbol,
            title: `SIP Due: ${h.name}`,
            message: `Scheduled SIP of ${formattedSip} for ${h.symbol} is due on ${dueDayKey}.`,
            idempotencyKey: `sip:${holdingId}:${dueDayKey}`,
            readAt: null,
          });

          if (created) {
            sipRemindersCreated += 1;
            await holdingRepository.markAlertTimestamp(holdingId, 'lastSipRemindedAt', now);

            const owner = await getUser(h.userId);
            try {
              const tpl = owner
                ? buildSipReminderTemplate({
                    ownerName: owner.name,
                    symbol: h.symbol,
                    holdingName: h.name,
                    formattedSipAmount: formattedSip,
                    dueDateLabel: dueDayKey,
                    holdingUrl: `${appUrl}/investments/${holdingId}`,
                  })
                : undefined;

              const notifyRes = await NotificationService.notify(h.userId, {
                type: 'investment_alert',
                severity: 'info',
                title: `SIP Due: ${h.name}`,
                body: `Scheduled SIP of ${formattedSip} for ${h.symbol} is due on ${dueDayKey}.`,
                link: `/investments/${holdingId}`,
                dedupeKey: `inv-sip:${holdingId}:${dueDayKey}`,
                emailTemplate: tpl,
                metadata: { holdingId, symbol: h.symbol, dueDayKey },
              });
              if (notifyRes.delivery.email === 'sent') {
                emailsSent += 1;
              }
            } catch (error) {
              logger.warn('Could not dispatch SIP reminder notification', { holdingId, error });
            }
          }
        }
      }
    }

    await Promise.all(Array.from(touchedUsers).map((uid) => invalidateInvestmentCaches(uid)));

    return {
      holdingsScanned: holdings.length,
      quotesRefreshed: quotesMap.size,
      lossAlertsCreated,
      sipRemindersCreated,
      emailsSent,
    };
  },
};
