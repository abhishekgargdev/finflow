import mongoose from 'mongoose';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  NET_WORTH_LIMITS,
  PHYSICAL_ASSET_TYPE_META,
  type PhysicalAssetType,
  type SnapshotSource,
  type ValuationSource,
} from '@/constants/networth';
import { ROUTES } from '@/constants/routes';
import { AiSchemaType, generateStructuredJson, stripPiiForAi } from '@/lib/ai';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { formatMoney } from '@/lib/money';
import { connectToDatabase } from '@/lib/mongoose';
import { bumpCacheVersion, cacheDelete, cacheGet, cacheSet, getCacheVersion } from '@/lib/redis';
import { computeCreditCardMetrics } from '@/modules/accounts/calculations';
import { AccountModel } from '@/modules/accounts/model';
import { auditService } from '@/modules/activity/service';
import { UserModel } from '@/modules/auth/model';
import {
  calculateFixedReturnValuation,
  isFixedReturnAsset,
} from '@/modules/investments/calculations';
import { HoldingModel, PriceSnapshotModel } from '@/modules/investments/model';
import { computeLoanMetrics } from '@/modules/loans/calculations';
import { LoanModel, LoanPaymentModel } from '@/modules/loans/model';
import { notificationService } from '@/modules/notifications/service';
import type { PaginatedResult } from '@/lib/base-repository';
import {
  assembleNetWorthHistorySeries,
  buildAssetAllocationSlices,
  calculateAssetGainLoss,
  calculateProjectedAssetValueMinor,
  computeDebtToAssetRatio,
  computeNetWorthBreakdown,
  computeNetWorthDeltaPercent,
  evaluateValuationFreshness,
  formatMonthKeyLabel,
  getLiabilityGroupMeta,
  toUtcMonthKey,
} from './calculations';
import type { AssetDocument, LiabilityDocument, NetWorthSnapshotDocument } from './model';
import {
  assetRepository,
  liabilityRepository,
  netWorthSnapshotRepository,
} from './repository';
import type {
  AssetAiValuationReviewDTO,
  AssetDTO,
  CreateAssetInput,
  CreateLiabilityInput,
  LiabilityDTO,
  ListAssetsQuery,
  ListLiabilitiesQuery,
  NetWorthCronSummaryDTO,
  NetWorthHistoryDTO,
  NetWorthHistoryPointDTO,
  NetWorthHistoryQuery,
  NetWorthSummaryDTO,
  RecordAssetValuationInput,
  UpdateAssetInput,
  UpdateLiabilityInput,
} from './schema';

const DAY_MS = 24 * 60 * 60 * 1000;

function resolveCurrency(raw?: string): CurrencyCode {
  if (raw && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(raw)) {
    return raw as CurrencyCode;
  }
  return DEFAULT_CURRENCY;
}

function toAssetDTO(doc: AssetDocument, asOf: Date = new Date()): AssetDTO {
  const purchaseDate = new Date(doc.purchaseDate);
  const lastValuedAt = new Date(doc.lastValuedAt ?? doc.updatedAt ?? doc.createdAt ?? asOf);
  const projectedValueMinor = calculateProjectedAssetValueMinor({
    purchaseValueMinor: doc.purchaseValue,
    purchaseDate,
    appreciationRate: doc.appreciationRate ?? null,
    depreciationRate: doc.depreciationRate ?? null,
    asOf,
  });
  const { gainLossMinor, gainLossPercent } = calculateAssetGainLoss(
    doc.purchaseValue,
    doc.currentValue,
  );
  const { daysSinceLastValuation, needsValuationReview } = evaluateValuationFreshness(
    lastValuedAt,
    asOf,
  );

  return {
    id: String(doc._id),
    name: doc.name,
    type: doc.type,
    currency: resolveCurrency(doc.currency),
    purchaseDate: purchaseDate.toISOString(),
    purchaseValue: Math.trunc(doc.purchaseValue),
    currentValue: Math.trunc(doc.currentValue),
    projectedValueMinor,
    gainLossMinor,
    gainLossPercent,
    depreciationRate: doc.depreciationRate ?? null,
    appreciationRate: doc.appreciationRate ?? null,
    notes: doc.notes ?? '',
    documents: (doc.documents ?? []).map((d) => ({
      name: d.name,
      url: d.url,
      documentId: d.documentId ?? null,
      mimeType: d.mimeType,
      size: d.size,
      uploadedAt: d.uploadedAt ? new Date(d.uploadedAt).toISOString() : undefined,
    })),
    valuationHistory: (doc.valuationHistory ?? [])
      .map((entry) => ({
        valueMinor: Math.trunc(entry.valueMinor),
        valuedAt: new Date(entry.valuedAt).toISOString(),
        source: entry.source,
        notes: entry.notes ?? '',
      }))
      .sort((a, b) => b.valuedAt.localeCompare(a.valuedAt)),
    lastValuedAt: lastValuedAt.toISOString(),
    daysSinceLastValuation,
    needsValuationReview,
    aiValuationReminderEnabled: doc.aiValuationReminderEnabled !== false,
    lastValuationReminderAt: doc.lastValuationReminderAt
      ? new Date(doc.lastValuationReminderAt).toISOString()
      : null,
    isDemo: Boolean(doc.isDemo),
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toLiabilityDTO(
  doc: LiabilityDocument,
  linkedLoanLookup?: ReadonlyMap<string, { outstandingMinor: number; counterparty: string }>,
): LiabilityDTO {
  const linked = doc.linkedLoanId ? linkedLoanLookup?.get(doc.linkedLoanId) : undefined;
  return {
    id: String(doc._id),
    name: doc.name,
    type: doc.type,
    currency: resolveCurrency(doc.currency),
    outstanding: Math.trunc(doc.outstanding),
    effectiveOutstandingMinor: linked ? linked.outstandingMinor : Math.trunc(doc.outstanding),
    interestRate: Number(doc.interestRate ?? 0),
    emi: Math.trunc(doc.emi ?? 0),
    linkedLoanId: doc.linkedLoanId ?? null,
    linkedLoanCounterparty: linked?.counterparty ?? null,
    lenderName: doc.lenderName ?? '',
    notes: doc.notes ?? '',
    isDemo: Boolean(doc.isDemo),
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toHistoryPointDTO(doc: NetWorthSnapshotDocument): NetWorthHistoryPointDTO {
  return {
    monthKey: doc.monthKey,
    label: formatMonthKeyLabel(doc.monthKey),
    snapshotDate: new Date(doc.snapshotDate).toISOString(),
    accountsMinor: Math.trunc(doc.accountsMinor),
    investmentsMinor: Math.trunc(doc.investmentsMinor),
    assetsMinor: Math.trunc(doc.assetsMinor),
    totalAssetsMinor: Math.trunc(doc.totalAssetsMinor),
    liabilitiesMinor: Math.trunc(doc.liabilitiesMinor),
    borrowedLoansMinor: Math.trunc(doc.borrowedLoansMinor),
    creditCardDebtMinor: Math.trunc(doc.creditCardDebtMinor),
    totalLiabilitiesMinor: Math.trunc(doc.totalLiabilitiesMinor),
    netWorthMinor: Math.trunc(doc.netWorthMinor),
    source: doc.source,
  };
}

async function invalidateNetWorthCaches(userId: string): Promise<void> {
  await Promise.all([
    bumpCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId)),
    cacheDelete(CACHE_KEYS.DASHBOARD_SUMMARY(userId)),
  ]);
}

async function getUserCurrency(userId: string): Promise<CurrencyCode> {
  await connectToDatabase();
  const user = await UserModel.findOne({ _id: userId, deletedAt: null })
    .select('currency')
    .lean()
    .exec();
  return resolveCurrency(user?.currency);
}

async function loadBorrowedLoanBalances(
  userId: string,
  asOf: Date,
): Promise<Map<string, { outstandingMinor: number; counterparty: string; emiMinor: number }>> {
  const [loans, payments] = await Promise.all([
    LoanModel.find({
      userId,
      deletedAt: null,
      direction: 'borrowed',
      status: { $ne: 'closed' },
    })
      .lean()
      .exec(),
    LoanPaymentModel.find({ userId, deletedAt: null }).lean().exec(),
  ]);

  const paymentsByLoan = new Map<string, typeof payments>();
  for (const p of payments) {
    const key = String(p.loanId);
    const list = paymentsByLoan.get(key) ?? [];
    list.push(p);
    paymentsByLoan.set(key, list);
  }

  const result = new Map<
    string,
    { outstandingMinor: number; counterparty: string; emiMinor: number }
  >();

  for (const loan of loans) {
    const loanId = String(loan._id);
    const loanPayments = paymentsByLoan.get(loanId) ?? [];
    const metrics = computeLoanMetrics(
      {
        principal: loan.principal,
        interestType: loan.interestType,
        interestRate: loan.interestRate,
        startDate: new Date(loan.startDate),
        dueDate: loan.dueDate ? new Date(loan.dueDate) : null,
        status: loan.status,
        emi: loan.emi,
      },
      loanPayments.map((p) => ({
        amount: p.amount,
        type: p.type,
        date: new Date(p.date),
      })),
      asOf,
    );

    if (metrics.outstandingMinor > 0) {
      result.set(loanId, {
        outstandingMinor: metrics.outstandingMinor,
        counterparty: loan.counterparty?.name ?? 'Lender',
        emiMinor: Math.trunc(loan.emi?.amount ?? 0),
      });
    }
  }

  return result;
}

async function computeInvestmentsValuation(
  userId: string,
  asOf: Date,
): Promise<{ totalMinor: number; count: number }> {
  const holdings = await HoldingModel.find({
    userId,
    deletedAt: null,
    quantity: { $gt: 0 },
  })
    .lean()
    .exec();

  if (holdings.length === 0) {
    return { totalMinor: 0, count: 0 };
  }

  const marketSymbols = holdings
    .filter((h) => !isFixedReturnAsset(h.assetType))
    .map((h) => h.symbol);

  const snapshots = marketSymbols.length
    ? await PriceSnapshotModel.aggregate<{ _id: string; latestPrice: number }>([
        { $match: { symbol: { $in: marketSymbols } } },
        { $sort: { fetchedAt: -1 } },
        { $group: { _id: '$symbol', latestPrice: { $first: '$price' } } },
      ]).exec()
    : [];

  const priceMap = new Map(snapshots.map((s) => [s._id, Math.trunc(s.latestPrice)]));

  let totalMinor = 0;
  for (const h of holdings) {
    const costBasisMinor = Math.round(h.quantity * Math.trunc(h.avgBuyPrice));
    if (isFixedReturnAsset(h.assetType) && h.fixedReturn) {
      const fixedVal = calculateFixedReturnValuation({
        assetType: h.assetType,
        principalMinor: costBasisMinor,
        annualRatePercent: h.fixedReturn.annualRatePercent,
        startDate: new Date(h.fixedReturn.startDate),
        maturityDate: h.fixedReturn.maturityDate ? new Date(h.fixedReturn.maturityDate) : null,
        compoundingFrequency: h.fixedReturn.compoundingFrequency,
        monthlyInstallmentMinor: h.fixedReturn.monthlyInstallmentMinor ?? null,
        asOf,
      });
      totalMinor += fixedVal.currentValueMinor;
    } else {
      const unitPrice = priceMap.get(h.symbol) ?? Math.trunc(h.avgBuyPrice);
      totalMinor += Math.max(0, Math.round(h.quantity * unitPrice));
    }
  }

  return { totalMinor, count: holdings.length };
}

export const netWorthService = {
  async getSummary(
    userId: string,
    options: { skipCache?: boolean } = {},
  ): Promise<NetWorthSummaryDTO> {
    await connectToDatabase();
    const version = await getCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId));
    const cacheKey = CACHE_KEYS.NET_WORTH_SUMMARY(userId, version);

    if (!options.skipCache) {
      const cached = await cacheGet<NetWorthSummaryDTO>(cacheKey);
      if (cached) return cached;
    }

    const now = new Date();
    const currentMonthKey = toUtcMonthKey(now);

    const [
      currency,
      accounts,
      investments,
      assets,
      liabilities,
      borrowedLoansMap,
      previousSnapshot,
    ] = await Promise.all([
      getUserCurrency(userId),
      AccountModel.find({ userId, deletedAt: null, isArchived: false }).lean().exec(),
      computeInvestmentsValuation(userId, now),
      assetRepository.findAllActive(userId),
      liabilityRepository.findAllActive(userId),
      loadBorrowedLoanBalances(userId, now),
      netWorthSnapshotRepository.findLatestBeforeMonth(userId, currentMonthKey),
    ]);

    let accountsLiquidMinor = 0;
    let creditCardDebtMinor = 0;
    for (const acc of accounts) {
      const bal = Math.trunc(acc.currentBalance ?? 0);
      if (acc.type === 'credit_card') {
        const cc = computeCreditCardMetrics({
          type: 'credit_card',
          currentBalance: bal,
          creditLimit: acc.creditLimit ?? null,
          billingDay: acc.billingDay ?? null,
          dueDay: acc.dueDay ?? null,
          now,
        });
        if (cc) creditCardDebtMinor += cc.usedMinor;
      } else {
        accountsLiquidMinor += bal;
      }
    }

    let assetsMinor = 0;
    const assetsByTypeMap = new Map<PhysicalAssetType, { count: number; valueMinor: number }>();
    const assetsValueMap = new Map<PhysicalAssetType, number>();
    const staleAssets: NetWorthSummaryDTO['staleAssets'] = [];

    for (const asset of assets) {
      const val = Math.max(0, Math.trunc(asset.currentValue));
      assetsMinor += val;

      const cur = assetsByTypeMap.get(asset.type) ?? { count: 0, valueMinor: 0 };
      cur.count += 1;
      cur.valueMinor += val;
      assetsByTypeMap.set(asset.type, cur);
      assetsValueMap.set(asset.type, cur.valueMinor);

      const lastValuedAt = new Date(asset.lastValuedAt ?? asset.updatedAt ?? asset.createdAt);
      const freshness = evaluateValuationFreshness(lastValuedAt, now);
      if (freshness.needsValuationReview) {
        staleAssets.push({
          id: String(asset._id),
          name: asset.name,
          type: asset.type,
          currentValue: val,
          daysSinceLastValuation: freshness.daysSinceLastValuation,
        });
      }
    }

    let liabilitiesMinor = 0;
    let totalMonthlyEmiMinor = 0;
    const linkedLoanIds = new Set<string>();
    const liabilitiesByTypeMap = new Map<string, { count: number; valueMinor: number }>();

    for (const liab of liabilities) {
      let effectiveOutstanding = Math.max(0, Math.trunc(liab.outstanding));
      if (liab.linkedLoanId) {
        linkedLoanIds.add(liab.linkedLoanId);
        const linked = borrowedLoansMap.get(liab.linkedLoanId);
        if (linked) {
          effectiveOutstanding = linked.outstandingMinor;
        }
      }
      liabilitiesMinor += effectiveOutstanding;
      totalMonthlyEmiMinor += Math.max(0, Math.trunc(liab.emi ?? 0));

      const bucket = liabilitiesByTypeMap.get(liab.type) ?? { count: 0, valueMinor: 0 };
      bucket.count += 1;
      bucket.valueMinor += effectiveOutstanding;
      liabilitiesByTypeMap.set(liab.type, bucket);
    }

    let borrowedLoansMinor = 0;
    let unlinkedBorrowedLoanCount = 0;
    for (const [loanId, loanInfo] of borrowedLoansMap.entries()) {
      if (linkedLoanIds.has(loanId)) continue;
      borrowedLoansMinor += loanInfo.outstandingMinor;
      totalMonthlyEmiMinor += loanInfo.emiMinor;
      unlinkedBorrowedLoanCount += 1;
    }

    if (borrowedLoansMinor > 0) {
      liabilitiesByTypeMap.set('borrowed_loans', {
        count: unlinkedBorrowedLoanCount,
        valueMinor: borrowedLoansMinor,
      });
    }
    if (creditCardDebtMinor > 0) {
      const ccBucket = liabilitiesByTypeMap.get('credit_card') ?? { count: 0, valueMinor: 0 };
      ccBucket.count += accounts.filter((a) => a.type === 'credit_card' && a.currentBalance < 0).length;
      ccBucket.valueMinor += creditCardDebtMinor;
      liabilitiesByTypeMap.set('credit_card', ccBucket);
    }

    const breakdown = computeNetWorthBreakdown({
      accountsLiquidMinor,
      creditCardDebtMinor,
      investmentsMinor: investments.totalMinor,
      assetsMinor,
      liabilitiesMinor,
      borrowedLoansMinor,
    });

    const previousMonthNetWorthMinor = previousSnapshot
      ? Math.trunc(previousSnapshot.netWorthMinor)
      : null;
    const monthOverMonthDeltaMinor =
      previousMonthNetWorthMinor !== null
        ? breakdown.netWorthMinor - previousMonthNetWorthMinor
        : null;
    const monthOverMonthDeltaPercent = computeNetWorthDeltaPercent(
      breakdown.netWorthMinor,
      previousMonthNetWorthMinor,
    );

    const allocation = buildAssetAllocationSlices({
      accountsLiquidMinor: Math.max(0, breakdown.accountsLiquidMinor),
      investmentsMinor: breakdown.investmentsMinor,
      assetsByType: assetsValueMap,
    });

    const assetsByType = [...assetsByTypeMap.entries()]
      .sort((a, b) => b[1].valueMinor - a[1].valueMinor)
      .map(([type, stat]) => {
        const meta = PHYSICAL_ASSET_TYPE_META[type];
        return {
          type,
          label: meta.shortLabel,
          count: stat.count,
          valueMinor: stat.valueMinor,
          sharePercent:
            assetsMinor > 0 ? Math.round((stat.valueMinor / assetsMinor) * 1000) / 10 : 0,
          color: meta.color,
        };
      });

    const liabilitiesByType = [...liabilitiesByTypeMap.entries()]
      .filter(([, stat]) => stat.valueMinor > 0)
      .sort((a, b) => b[1].valueMinor - a[1].valueMinor)
      .map(([type, stat]) => {
        const meta = getLiabilityGroupMeta(type);
        return {
          type,
          label: meta.label,
          count: stat.count,
          valueMinor: stat.valueMinor,
          sharePercent:
            breakdown.totalLiabilitiesMinor > 0
              ? Math.round((stat.valueMinor / breakdown.totalLiabilitiesMinor) * 1000) / 10
              : 0,
          color: meta.color,
        };
      });

    staleAssets.sort((a, b) => b.daysSinceLastValuation - a.daysSinceLastValuation);

    const summary: NetWorthSummaryDTO = {
      generatedAt: now.toISOString(),
      currency,
      breakdown,
      previousMonthNetWorthMinor,
      monthOverMonthDeltaMinor,
      monthOverMonthDeltaPercent,
      debtToAssetRatioPercent: computeDebtToAssetRatio(
        breakdown.totalAssetsMinor,
        breakdown.totalLiabilitiesMinor,
      ),
      totalMonthlyEmiMinor,
      counts: {
        accounts: accounts.length,
        investments: investments.count,
        assets: assets.length,
        liabilities: liabilities.length,
        borrowedLoans: unlinkedBorrowedLoanCount,
        assetsNeedingRevaluation: staleAssets.length,
      },
      allocation,
      assetsByType,
      liabilitiesByType,
      staleAssets,
    };

    if (!options.skipCache) {
      await cacheSet(cacheKey, summary, CACHE_TTL_SECONDS.NET_WORTH_SUMMARY);
    }

    return summary;
  },

  async getHistory(userId: string, query: NetWorthHistoryQuery): Promise<NetWorthHistoryDTO> {
    await connectToDatabase();
    const version = await getCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId));
    const cacheKey = CACHE_KEYS.NET_WORTH_HISTORY(userId, version, query.range);

    const cached = await cacheGet<NetWorthHistoryDTO>(cacheKey);
    if (cached) return cached;

    const now = new Date();
    const [summary, storedSnapshots] = await Promise.all([
      this.getSummary(userId),
      netWorthSnapshotRepository.findHistory(userId, NET_WORTH_LIMITS.MAX_HISTORY_MONTHS),
    ]);

    const currentMonthKey = toUtcMonthKey(now);
    const liveCurrentPoint: NetWorthHistoryPointDTO = {
      monthKey: currentMonthKey,
      label: formatMonthKeyLabel(currentMonthKey),
      snapshotDate: now.toISOString(),
      accountsMinor: summary.breakdown.accountsLiquidMinor,
      investmentsMinor: summary.breakdown.investmentsMinor,
      assetsMinor: summary.breakdown.assetsMinor,
      totalAssetsMinor: summary.breakdown.totalAssetsMinor,
      liabilitiesMinor: summary.breakdown.liabilitiesMinor,
      borrowedLoansMinor: summary.breakdown.borrowedLoansMinor,
      creditCardDebtMinor: summary.breakdown.creditCardDebtMinor,
      totalLiabilitiesMinor: summary.breakdown.totalLiabilitiesMinor,
      netWorthMinor: summary.breakdown.netWorthMinor,
      source: 'live',
    };

    const points = assembleNetWorthHistorySeries({
      storedPoints: storedSnapshots.map(toHistoryPointDTO),
      liveCurrentPoint,
      range: query.range,
    });

    const first = points[0]?.netWorthMinor ?? summary.breakdown.netWorthMinor;
    const latest = points[points.length - 1]?.netWorthMinor ?? summary.breakdown.netWorthMinor;
    const periodChangeMinor = latest - first;
    const periodChangePercent =
      points.length > 1 ? computeNetWorthDeltaPercent(latest, first) : null;

    let highestNetWorthMinor = latest;
    let lowestNetWorthMinor = latest;
    for (const pt of points) {
      if (pt.netWorthMinor > highestNetWorthMinor) highestNetWorthMinor = pt.netWorthMinor;
      if (pt.netWorthMinor < lowestNetWorthMinor) lowestNetWorthMinor = pt.netWorthMinor;
    }

    const result: NetWorthHistoryDTO = {
      currency: summary.currency,
      range: query.range,
      points,
      periodChangeMinor,
      periodChangePercent,
      highestNetWorthMinor,
      lowestNetWorthMinor,
    };

    await cacheSet(cacheKey, result, CACHE_TTL_SECONDS.NET_WORTH_HISTORY);
    return result;
  },

  async captureMonthlySnapshot(
    userId: string,
    source: SnapshotSource = 'manual',
    asOf: Date = new Date(),
  ): Promise<{ point: NetWorthHistoryPointDTO; created: boolean }> {
    const summary = await this.getSummary(userId, { skipCache: true });
    const monthKey = toUtcMonthKey(asOf);

    const { doc, created } = await netWorthSnapshotRepository.upsertMonthlySnapshot({
      userId,
      monthKey,
      snapshotDate: asOf,
      currency: summary.currency,
      accountsMinor: summary.breakdown.accountsLiquidMinor,
      creditCardDebtMinor: summary.breakdown.creditCardDebtMinor,
      investmentsMinor: summary.breakdown.investmentsMinor,
      assetsMinor: summary.breakdown.assetsMinor,
      liabilitiesMinor: summary.breakdown.liabilitiesMinor,
      borrowedLoansMinor: summary.breakdown.borrowedLoansMinor,
      totalAssetsMinor: summary.breakdown.totalAssetsMinor,
      totalLiabilitiesMinor: summary.breakdown.totalLiabilitiesMinor,
      netWorthMinor: summary.breakdown.netWorthMinor,
      assetBreakdown: summary.allocation.map((slice) => ({
        type: slice.key,
        valueMinor: slice.valueMinor,
      })),
      source,
    });

    await invalidateNetWorthCaches(userId);
    return { point: toHistoryPointDTO(doc), created };
  },

  async runMonthlyCron(asOf: Date = new Date()): Promise<NetWorthCronSummaryDTO> {
    await connectToDatabase();
    const monthKey = toUtcMonthKey(asOf);
    const cutoffDate = new Date(
      asOf.getTime() - NET_WORTH_LIMITS.VALUATION_REMINDER_INTERVAL_DAYS * DAY_MS,
    );

    const users = await UserModel.find({ deletedAt: null })
      .select('_id currency')
      .limit(NET_WORTH_LIMITS.CRON_MAX_USERS_PER_RUN)
      .lean()
      .exec();

    let snapshotsCreated = 0;
    let snapshotsUpdated = 0;
    let errors = 0;

    for (const user of users) {
      const userId = String(user._id);
      try {
        const res = await this.captureMonthlySnapshot(userId, 'cron', asOf);
        if (res.created) snapshotsCreated += 1;
        else snapshotsUpdated += 1;
      } catch (err) {
        errors += 1;
        logger.error('Failed to capture monthly net worth snapshot for user', {
          userId,
          monthKey,
          error: err instanceof Error ? err.message : 'unknown',
        });
      }
    }

    let valuationRemindersSent = 0;
    const staleAssets = await assetRepository.findDueForValuationReminder(cutoffDate, 200);
    for (const asset of staleAssets) {
      try {
        const assetId = String(asset._id);
        const currency = resolveCurrency(asset.currency);
        const projected = calculateProjectedAssetValueMinor({
          purchaseValueMinor: asset.purchaseValue,
          purchaseDate: new Date(asset.purchaseDate),
          appreciationRate: asset.appreciationRate ?? null,
          depreciationRate: asset.depreciationRate ?? null,
          asOf,
        });

        const bodyParts = [
          `"${asset.name}" has not been revalued in over 6 months (currently ${formatMoney(asset.currentValue, { currency })}).`,
        ];
        if (projected !== asset.currentValue && (asset.appreciationRate || asset.depreciationRate)) {
          bodyParts.push(
            `Based on your configured rate, projected book value is ${formatMoney(projected, { currency })}.`,
          );
        }
        bodyParts.push('Open Net Worth to log a manual valuation or run an AI valuation checklist.');

        await notificationService.notify(asset.userId, {
          type: 'ai_insight',
          severity: 'info',
          title: `6-Month Valuation Check: ${asset.name}`,
          body: bodyParts.join(' '),
          link: ROUTES.NET_WORTH,
          dedupeKey: `networth:reval:${assetId}:${monthKey}`,
          metadata: {
            assetId,
            assetType: asset.type,
            currentValueMinor: asset.currentValue,
          },
        });

        await assetRepository.markValuationReminderSent(asset.userId, assetId, asOf);
        valuationRemindersSent += 1;
      } catch (err) {
        errors += 1;
        logger.error('Failed to send 6-month asset valuation reminder', {
          assetId: String(asset._id),
          error: err instanceof Error ? err.message : 'unknown',
        });
      }
    }

    return {
      monthKey,
      usersProcessed: users.length,
      snapshotsCreated,
      snapshotsUpdated,
      valuationRemindersSent,
      errors,
    };
  },

  async listAssets(userId: string, query: ListAssetsQuery): Promise<PaginatedResult<AssetDTO>> {
    const now = new Date();
    const filter: Record<string, unknown> = {};
    if (query.type) filter.type = query.type;
    if (query.needsRevaluation !== undefined) {
      const cutoff = new Date(
        now.getTime() - NET_WORTH_LIMITS.VALUATION_REMINDER_INTERVAL_DAYS * DAY_MS,
      );
      filter.lastValuedAt = query.needsRevaluation ? { $lte: cutoff } : { $gt: cutoff };
    }

    const result = await assetRepository.findPaginated(userId, {
      page: query.page,
      limit: query.limit,
      search: query.search,
      searchFields: ['name', 'notes'],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      filter,
    });

    return {
      items: result.items.map((doc) => toAssetDTO(doc, now)),
      pagination: result.pagination,
    };
  },

  async getAsset(userId: string, id: string): Promise<AssetDTO> {
    const doc = await assetRepository.findByValidId(userId, id);
    if (!doc) throw new NotFoundError('Asset not found');
    return toAssetDTO(doc);
  },

  async createAsset(userId: string, input: CreateAssetInput): Promise<AssetDTO> {
    const now = new Date();
    const currency = input.currency ?? (await getUserCurrency(userId));

    const initialHistory: Array<{
      valueMinor: number;
      valuedAt: Date;
      source: ValuationSource;
      notes: string;
    }> = [
      {
        valueMinor: input.purchaseValue,
        valuedAt: input.purchaseDate,
        source: 'initial',
        notes: 'Initial purchase value',
      },
    ];

    if (input.currentValue !== input.purchaseValue) {
      initialHistory.push({
        valueMinor: input.currentValue,
        valuedAt: now,
        source: 'manual',
        notes: 'Opening current valuation',
      });
    }

    const created = await assetRepository.create(userId, {
      name: input.name,
      type: input.type,
      currency,
      purchaseDate: input.purchaseDate,
      purchaseValue: input.purchaseValue,
      currentValue: input.currentValue,
      depreciationRate: input.depreciationRate ?? null,
      appreciationRate: input.appreciationRate ?? null,
      notes: input.notes ?? '',
      documents: (input.documents ?? []).map((doc) => ({
        name: doc.name,
        url: doc.url,
        documentId: doc.documentId ?? null,
        mimeType: doc.mimeType,
        size: doc.size,
        uploadedAt: doc.uploadedAt ? new Date(doc.uploadedAt) : now,
      })),
      valuationHistory: initialHistory,
      lastValuedAt: now,
      aiValuationReminderEnabled: input.aiValuationReminderEnabled ?? true,
      lastValuationReminderAt: null,
    });

    await invalidateNetWorthCaches(userId);
    const createdDto = toAssetDTO(created, now);
    await auditService.record({
      userId,
      entity: 'asset',
      entityId: createdDto.id,
      entityLabel: createdDto.name,
      action: 'create',
      after: createdDto as unknown as Record<string, unknown>,
    });
    return createdDto;
  },

  async updateAsset(userId: string, id: string, input: UpdateAssetInput): Promise<AssetDTO> {
    if (input.restore) {
      const restored = await assetRepository.restoreById(userId, id);
      if (!restored) throw new NotFoundError('Asset not found');
      await invalidateNetWorthCaches(userId);
      const restoredDto = toAssetDTO(restored);
      await auditService.record({
        userId,
        entity: 'asset',
        entityId: restoredDto.id,
        entityLabel: restoredDto.name,
        action: 'restore',
        after: restoredDto as unknown as Record<string, unknown>,
      });
      return restoredDto;
    }

    const existing = await assetRepository.findByValidId(userId, id);
    if (!existing) throw new NotFoundError('Asset not found');

    const now = new Date();
    const setFields: Record<string, unknown> = {};
    if (input.name !== undefined) setFields.name = input.name;
    if (input.type !== undefined) setFields.type = input.type;
    if (input.currency !== undefined) setFields.currency = input.currency;
    if (input.purchaseDate !== undefined) setFields.purchaseDate = input.purchaseDate;
    if (input.purchaseValue !== undefined) setFields.purchaseValue = input.purchaseValue;
    if (input.depreciationRate !== undefined) setFields.depreciationRate = input.depreciationRate;
    if (input.appreciationRate !== undefined) setFields.appreciationRate = input.appreciationRate;
    if (input.notes !== undefined) setFields.notes = input.notes;
    if (input.aiValuationReminderEnabled !== undefined) {
      setFields.aiValuationReminderEnabled = input.aiValuationReminderEnabled;
    }
    if (input.documents !== undefined) {
      setFields.documents = input.documents.map((doc) => ({
        name: doc.name,
        url: doc.url,
        documentId: doc.documentId ?? null,
        mimeType: doc.mimeType,
        size: doc.size,
        uploadedAt: doc.uploadedAt ? new Date(doc.uploadedAt) : now,
      }));
    }

    const updateQuery: Record<string, unknown> = { $set: setFields };
    if (input.currentValue !== undefined && input.currentValue !== existing.currentValue) {
      setFields.currentValue = input.currentValue;
      setFields.lastValuedAt = now;
      updateQuery.$push = {
        valuationHistory: {
          $each: [
            {
              valueMinor: input.currentValue,
              valuedAt: now,
              source: 'manual',
              notes: input.valuationNote || 'Manual valuation update',
            },
          ],
          $slice: -NET_WORTH_LIMITS.MAX_VALUATION_HISTORY_ENTRIES,
        },
      };
    }

    const updated = await assetRepository.updateById(userId, id, updateQuery);
    if (!updated) throw new NotFoundError('Asset not found');

    await invalidateNetWorthCaches(userId);
    const updatedDto = toAssetDTO(updated, now);
    await auditService.record({
      userId,
      entity: 'asset',
      entityId: updatedDto.id,
      entityLabel: updatedDto.name,
      action: 'update',
      before: toAssetDTO(existing, now) as unknown as Record<string, unknown>,
      after: updatedDto as unknown as Record<string, unknown>,
    });
    return updatedDto;
  },

  async recordAssetValuation(
    userId: string,
    id: string,
    input: RecordAssetValuationInput,
  ): Promise<AssetDTO> {
    const existing = await assetRepository.findByValidId(userId, id);
    if (!existing) throw new NotFoundError('Asset not found');

    const valuedAt = input.valuedAt ?? new Date();
    const updated = await assetRepository.appendValuation(userId, id, {
      valueMinor: input.valueMinor,
      valuedAt,
      source: input.source,
      notes: input.notes ?? '',
    });
    if (!updated) throw new NotFoundError('Asset not found');

    await invalidateNetWorthCaches(userId);
    const updatedDto = toAssetDTO(updated);
    await auditService.record({
      userId,
      entity: 'asset',
      entityId: updatedDto.id,
      entityLabel: updatedDto.name,
      action: 'update',
      before: { currentValue: existing.currentValue, lastValuedAt: existing.lastValuedAt },
      after: { currentValue: updated.currentValue, lastValuedAt: updated.lastValuedAt },
    });
    return updatedDto;
  },

  async deleteAsset(userId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const existing = await assetRepository.findByValidId(userId, id);
    if (!existing) throw new NotFoundError('Asset not found');

    await assetRepository.softDeleteById(userId, id);
    await invalidateNetWorthCaches(userId);
    await auditService.record({
      userId,
      entity: 'asset',
      entityId: String(existing._id),
      entityLabel: existing.name,
      action: 'delete',
      before: toAssetDTO(existing) as unknown as Record<string, unknown>,
    });
    return { id: String(existing._id), deleted: true };
  },

  async generateAiValuationReview(
    userId: string,
    id: string,
  ): Promise<AssetAiValuationReviewDTO> {
    const doc = await assetRepository.findByValidId(userId, id);
    if (!doc) throw new NotFoundError('Asset not found');

    const now = new Date();
    const asset = toAssetDTO(doc, now);
    const cur = asset.currency;
    const typeMeta = PHYSICAL_ASSET_TYPE_META[asset.type];
    const sanitizedName = stripPiiForAi(asset.name);

    const context = {
      assetCategory: typeMeta.label,
      assetLabel: sanitizedName,
      purchaseYear: new Date(asset.purchaseDate).getUTCFullYear(),
      purchaseValue: formatMoney(asset.purchaseValue, { currency: cur }),
      recordedCurrentValue: formatMoney(asset.currentValue, { currency: cur }),
      configuredRateProjectedValue: formatMoney(asset.projectedValueMinor, { currency: cur }),
      depreciationRatePercent: asset.depreciationRate,
      appreciationRatePercent: asset.appreciationRate,
      daysSinceLastValuation: asset.daysSinceLastValuation,
      valuationHistoryCount: asset.valuationHistory.length,
    };

    try {
      const aiResp = await generateStructuredJson({
        systemInstruction:
          'You are a personal finance assistant helping a user review the book valuation of a non-market asset. ' +
          'NEVER invent or guess live market prices, local property rates, or gold prices. ' +
          'Use ONLY the exact figures given in the JSON context. ' +
          'Return valid JSON matching { "summary": string, "checklist": string[] } with a concise 2-sentence review and 3-5 practical steps the user should check before entering their next manual valuation.',
        userPrompt: `Asset context (PII removed):\n${JSON.stringify(context)}`,
        geminiSchema: {
          type: AiSchemaType.OBJECT,
          properties: {
            summary: { type: AiSchemaType.STRING },
            checklist: {
              type: AiSchemaType.ARRAY,
              items: { type: AiSchemaType.STRING },
            },
          },
          required: ['summary', 'checklist'],
        },
      });

      const parsed = JSON.parse(aiResp.text) as { summary?: unknown; checklist?: unknown };
      const summary =
        typeof parsed.summary === 'string' && parsed.summary.trim().length > 0
          ? parsed.summary.trim()
          : `Your ${typeMeta.shortLabel.toLowerCase()} was last valued ${asset.daysSinceLastValuation} days ago at ${formatMoney(asset.currentValue, { currency: cur })}.`;
      const checklist = Array.isArray(parsed.checklist)
        ? parsed.checklist
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 5)
        : [];

      return {
        assetId: asset.id,
        summary,
        checklist:
          checklist.length > 0
            ? checklist
            : [
                'Compare recent comparable sales or official dealer quotes for similar condition and age.',
                'Account for maintenance, insurance declared value (IDV), or transaction costs.',
                'Record a new manual valuation snapshot to keep your Net Worth trend accurate.',
              ],
        projectedValueMinor: asset.projectedValueMinor,
        disclaimer: NET_WORTH_LIMITS.EDUCATIONAL_DISCLAIMER,
        provider: aiResp.provider,
      };
    } catch {
      return {
        assetId: asset.id,
        summary: `This ${typeMeta.label.toLowerCase()} is currently recorded at ${formatMoney(asset.currentValue, { currency: cur })} (last updated ${asset.daysSinceLastValuation} days ago), compared to a rate-projected value of ${formatMoney(asset.projectedValueMinor, { currency: cur })}.`,
        checklist: [
          `Verify recent comparable values for ${typeMeta.shortLabel.toLowerCase()} items of similar age and condition.`,
          'Factor in depreciation, upkeep, or selling fees before updating your valuation.',
          'Attach updated appraisals, invoices, or insurance certificates to keep records auditable.',
        ],
        projectedValueMinor: asset.projectedValueMinor,
        disclaimer: NET_WORTH_LIMITS.EDUCATIONAL_DISCLAIMER,
        provider: 'deterministic-fallback',
      };
    }
  },

  async listLiabilities(
    userId: string,
    query: ListLiabilitiesQuery,
  ): Promise<PaginatedResult<LiabilityDTO>> {
    const filter: Record<string, unknown> = {};
    if (query.type) filter.type = query.type;

    const [result, borrowedLoans] = await Promise.all([
      liabilityRepository.findPaginated(userId, {
        page: query.page,
        limit: query.limit,
        search: query.search,
        searchFields: ['name', 'lenderName', 'notes'],
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        filter,
      }),
      loadBorrowedLoanBalances(userId, new Date()),
    ]);

    return {
      items: result.items.map((doc) => toLiabilityDTO(doc, borrowedLoans)),
      pagination: result.pagination,
    };
  },

  async getLiability(userId: string, id: string): Promise<LiabilityDTO> {
    const [doc, borrowedLoans] = await Promise.all([
      liabilityRepository.findByValidId(userId, id),
      loadBorrowedLoanBalances(userId, new Date()),
    ]);
    if (!doc) throw new NotFoundError('Liability not found');
    return toLiabilityDTO(doc, borrowedLoans);
  },

  async createLiability(userId: string, input: CreateLiabilityInput): Promise<LiabilityDTO> {
    const currency = input.currency ?? (await getUserCurrency(userId));

    if (input.linkedLoanId) {
      if (!mongoose.Types.ObjectId.isValid(input.linkedLoanId)) {
        throw new ValidationError('Invalid linked loan identifier');
      }
      const ownedLoan = await LoanModel.findOne({
        _id: input.linkedLoanId,
        userId,
        deletedAt: null,
        direction: 'borrowed',
      })
        .select('_id')
        .lean()
        .exec();
      if (!ownedLoan) {
        throw new ValidationError('Linked borrowed loan was not found in your workspace');
      }
    }

    const created = await liabilityRepository.create(userId, {
      name: input.name,
      type: input.type,
      currency,
      outstanding: input.outstanding,
      interestRate: input.interestRate ?? 0,
      emi: input.emi ?? 0,
      linkedLoanId: input.linkedLoanId ?? null,
      lenderName: input.lenderName ?? '',
      notes: input.notes ?? '',
    });

    await invalidateNetWorthCaches(userId);
    const borrowedLoans = await loadBorrowedLoanBalances(userId, new Date());
    const createdDto = toLiabilityDTO(created, borrowedLoans);
    await auditService.record({
      userId,
      entity: 'liability',
      entityId: createdDto.id,
      entityLabel: createdDto.name,
      action: 'create',
      after: createdDto as unknown as Record<string, unknown>,
    });
    return createdDto;
  },

  async updateLiability(
    userId: string,
    id: string,
    input: UpdateLiabilityInput,
  ): Promise<LiabilityDTO> {
    if (input.restore) {
      const restored = await liabilityRepository.restoreById(userId, id);
      if (!restored) throw new NotFoundError('Liability not found');
      await invalidateNetWorthCaches(userId);
      const borrowedLoans = await loadBorrowedLoanBalances(userId, new Date());
      const restoredDto = toLiabilityDTO(restored, borrowedLoans);
      await auditService.record({
        userId,
        entity: 'liability',
        entityId: restoredDto.id,
        entityLabel: restoredDto.name,
        action: 'restore',
        after: restoredDto as unknown as Record<string, unknown>,
      });
      return restoredDto;
    }

    const existing = await liabilityRepository.findByValidId(userId, id);
    if (!existing) throw new NotFoundError('Liability not found');

    if (input.linkedLoanId) {
      const ownedLoan = await LoanModel.findOne({
        _id: input.linkedLoanId,
        userId,
        deletedAt: null,
        direction: 'borrowed',
      })
        .select('_id')
        .lean()
        .exec();
      if (!ownedLoan) {
        throw new ValidationError('Linked borrowed loan was not found in your workspace');
      }
    }

    const setFields: Record<string, unknown> = {};
    if (input.name !== undefined) setFields.name = input.name;
    if (input.type !== undefined) setFields.type = input.type;
    if (input.currency !== undefined) setFields.currency = input.currency;
    if (input.outstanding !== undefined) setFields.outstanding = input.outstanding;
    if (input.interestRate !== undefined) setFields.interestRate = input.interestRate;
    if (input.emi !== undefined) setFields.emi = input.emi;
    if (input.linkedLoanId !== undefined) setFields.linkedLoanId = input.linkedLoanId;
    if (input.lenderName !== undefined) setFields.lenderName = input.lenderName;
    if (input.notes !== undefined) setFields.notes = input.notes;

    const updated = await liabilityRepository.updateById(userId, id, { $set: setFields });
    if (!updated) throw new NotFoundError('Liability not found');

    await invalidateNetWorthCaches(userId);
    const borrowedLoans = await loadBorrowedLoanBalances(userId, new Date());
    const updatedDto = toLiabilityDTO(updated, borrowedLoans);
    await auditService.record({
      userId,
      entity: 'liability',
      entityId: updatedDto.id,
      entityLabel: updatedDto.name,
      action: 'update',
      before: toLiabilityDTO(existing, borrowedLoans) as unknown as Record<string, unknown>,
      after: updatedDto as unknown as Record<string, unknown>,
    });
    return updatedDto;
  },

  async deleteLiability(userId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const existing = await liabilityRepository.findByValidId(userId, id);
    if (!existing) throw new NotFoundError('Liability not found');

    await liabilityRepository.softDeleteById(userId, id);
    await invalidateNetWorthCaches(userId);
    await auditService.record({
      userId,
      entity: 'liability',
      entityId: String(existing._id),
      entityLabel: existing.name,
      action: 'delete',
      before: {
        name: existing.name,
        type: existing.type,
        outstanding: existing.outstanding,
        interestRate: existing.interestRate,
        emi: existing.emi,
      },
    });
    return { id: String(existing._id), deleted: true };
  },
};
