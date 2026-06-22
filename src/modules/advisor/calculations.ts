import {
  ADVISOR_DISCLAIMER,
  ALLOWED_DEEP_LINK_PREFIXES,
  INSIGHT_CATEGORY_META,
  type InsightCategory,
  type InsightSeverity,
} from '@/constants/advisor';
import { CURRENCIES, type CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import type {
  AdvisorDeepLink,
  AdvisorStructuredAnswer,
  WhatIfMetric,
  WhatIfSeriesPoint,
  WhatIfSimulationInput,
} from './schema';

export interface GoalMetricsInput {
  targetMinor: number;
  effectiveCurrentMinor: number;
  monthlyContributionMinor: number;
  deadline: Date;
  now?: Date;
}

export interface GoalMetricsOutput {
  remainingMinor: number;
  progressPercent: number;
  monthsRemaining: number;
  requiredMonthlyMinor: number;
  onTrack: boolean;
}

/**
 * Computes deterministic goal completion metrics in integer minor units.
 */
export function calculateGoalMetrics(input: GoalMetricsInput): GoalMetricsOutput {
  const now = input.now ?? new Date();
  const target = Math.max(1, Math.round(input.targetMinor));
  const current = Math.max(0, Math.round(input.effectiveCurrentMinor));
  const remainingMinor = Math.max(0, target - current);
  const progressPercent = Math.min(100, Math.round((current / target) * 1000) / 10);

  const msRemaining = Math.max(0, input.deadline.getTime() - now.getTime());
  const monthsRemaining = Math.max(1, Math.ceil(msRemaining / (1000 * 60 * 60 * 24 * 30.4375)));
  const requiredMonthlyMinor =
    remainingMinor === 0 ? 0 : Math.ceil(remainingMinor / monthsRemaining);

  const onTrack =
    remainingMinor === 0 || input.monthlyContributionMinor >= requiredMonthlyMinor;

  return {
    remainingMinor,
    progressPercent,
    monthsRemaining,
    requiredMonthlyMinor,
    onTrack,
  };
}

function formatMinorCompact(amountMinor: number, currency: string): string {
  const cfg = CURRENCIES[(currency as CurrencyCode) in CURRENCIES ? (currency as CurrencyCode) : 'INR'];
  const major = amountMinor / cfg.minorUnitFactor;
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency: cfg.code,
      maximumFractionDigits: 0,
    }).format(major);
  } catch {
    return `${cfg.symbol}${Math.round(major).toLocaleString('en-IN')}`;
  }
}

/**
 * Runs deterministic financial projections for the What-If Simulator.
 * All monetary math stays in integer minor units (rounded at each compounding step).
 */
export function runWhatIfSimulation(input: WhatIfSimulationInput): {
  summaryMetrics: WhatIfMetric[];
  series: WhatIfSeriesPoint[];
  disclaimer: string;
} {
  const {
    scenario,
    currency,
    initialAmountMinor,
    monthlyAmountMinor,
    annualRatePercent,
    years,
    annualStepUpPercent,
    baselineMonthlyMinor,
  } = input;

  const monthlyRate = annualRatePercent / 100 / 12;
  const series: WhatIfSeriesPoint[] = [];

  if (scenario === 'sip_wealth') {
    let corpus = initialAmountMinor;
    let contributed = initialAmountMinor;
    let currentSip = monthlyAmountMinor;

    series.push({
      periodIndex: 0,
      label: 'Now',
      contributedMinor: contributed,
      projectedMinor: corpus,
      baselineMinor: contributed,
    });

    for (let y = 1; y <= years; y += 1) {
      for (let m = 0; m < 12; m += 1) {
        corpus = Math.round((corpus + currentSip) * (1 + monthlyRate));
        contributed += currentSip;
      }
      series.push({
        periodIndex: y,
        label: `Yr ${y}`,
        contributedMinor: contributed,
        projectedMinor: corpus,
        baselineMinor: contributed,
      });
      if (annualStepUpPercent > 0) {
        currentSip = Math.round(currentSip * (1 + annualStepUpPercent / 100));
      }
    }

    const gains = Math.max(0, corpus - contributed);
    const multiple = contributed > 0 ? corpus / contributed : 0;

    return {
      summaryMetrics: [
        {
          label: `Projected Corpus (${years}Y)`,
          valueMinor: corpus,
          formattedValue: formatMinorCompact(corpus, currency),
          tone: 'gain',
        },
        {
          label: 'Total Contributed',
          valueMinor: contributed,
          formattedValue: formatMinorCompact(contributed, currency),
        },
        {
          label: 'Estimated Wealth Gain',
          valueMinor: gains,
          formattedValue: formatMinorCompact(gains, currency),
          tone: 'accent',
        },
        {
          label: 'Growth Multiple',
          formattedValue: `${multiple.toFixed(2)}x`,
        },
      ],
      series,
      disclaimer: ADVISOR_DISCLAIMER,
    };
  }

  if (scenario === 'lump_sum') {
    let corpus = initialAmountMinor;
    const contributed = initialAmountMinor;
    series.push({
      periodIndex: 0,
      label: 'Now',
      contributedMinor: contributed,
      projectedMinor: corpus,
      baselineMinor: contributed,
    });

    for (let y = 1; y <= years; y += 1) {
      corpus = Math.round(corpus * (1 + annualRatePercent / 100));
      series.push({
        periodIndex: y,
        label: `Yr ${y}`,
        contributedMinor: contributed,
        projectedMinor: corpus,
        baselineMinor: contributed,
      });
    }

    const gains = Math.max(0, corpus - contributed);
    return {
      summaryMetrics: [
        {
          label: `Illustrative Value (${years}Y)`,
          valueMinor: corpus,
          formattedValue: formatMinorCompact(corpus, currency),
          tone: 'gain',
        },
        {
          label: 'Initial Deployment',
          valueMinor: contributed,
          formattedValue: formatMinorCompact(contributed, currency),
        },
        {
          label: 'Compounded Gain',
          valueMinor: gains,
          formattedValue: formatMinorCompact(gains, currency),
          tone: 'accent',
        },
        {
          label: 'Assumed Annual Rate',
          formattedValue: `${annualRatePercent.toFixed(1)}%`,
        },
      ],
      series,
      disclaimer: ADVISOR_DISCLAIMER,
    };
  }

  if (scenario === 'loan_prepay') {
    const principal = Math.max(1, initialAmountMinor);
    const totalMonths = years * 12;
    const computedBaseEmi =
      baselineMonthlyMinor > 0
        ? baselineMonthlyMinor
        : monthlyRate === 0
          ? Math.ceil(principal / totalMonths)
          : Math.ceil(
              (principal * monthlyRate * Math.pow(1 + monthlyRate, totalMonths)) /
                (Math.pow(1 + monthlyRate, totalMonths) - 1),
            );

    let baseBal = principal;
    let prepayBal = principal;
    let baseInterest = 0;
    let prepayInterest = 0;
    let baseMonths = 0;
    let prepayMonths = 0;

    series.push({
      periodIndex: 0,
      label: 'Now',
      contributedMinor: 0,
      projectedMinor: prepayBal,
      baselineMinor: baseBal,
    });

    const maxSimMonths = Math.min(totalMonths + 120, 480);
    for (let m = 1; m <= maxSimMonths && (baseBal > 0 || prepayBal > 0); m += 1) {
      if (baseBal > 0) {
        const interest = Math.round(baseBal * monthlyRate);
        baseInterest += interest;
        const payment = Math.min(baseBal + interest, Math.max(computedBaseEmi, interest + 1));
        baseBal = Math.max(0, baseBal + interest - payment);
        baseMonths = m;
      }

      if (prepayBal > 0) {
        const interest = Math.round(prepayBal * monthlyRate);
        prepayInterest += interest;
        const payment = Math.min(
          prepayBal + interest,
          Math.max(computedBaseEmi + monthlyAmountMinor, interest + 1),
        );
        prepayBal = Math.max(0, prepayBal + interest - payment);
        prepayMonths = m;
      }

      if (m % 12 === 0 || (baseBal === 0 && prepayBal === 0)) {
        const yr = Math.ceil(m / 12);
        series.push({
          periodIndex: yr,
          label: `Yr ${yr}`,
          contributedMinor: prepayInterest,
          projectedMinor: prepayBal,
          baselineMinor: baseBal,
        });
      }
    }

    const interestSaved = Math.max(0, baseInterest - prepayInterest);
    const monthsSaved = Math.max(0, baseMonths - prepayMonths);

    return {
      summaryMetrics: [
        {
          label: 'Interest Saved',
          valueMinor: interestSaved,
          formattedValue: formatMinorCompact(interestSaved, currency),
          tone: 'gain',
        },
        {
          label: 'Tenure Reduced',
          formattedValue: `${monthsSaved} mo`,
          tone: 'accent',
        },
        {
          label: 'New Payoff Time',
          formattedValue: `${(prepayMonths / 12).toFixed(1)} yrs`,
        },
        {
          label: 'Baseline EMI',
          valueMinor: computedBaseEmi,
          formattedValue: formatMinorCompact(computedBaseEmi, currency),
        },
      ],
      series,
      disclaimer: ADVISOR_DISCLAIMER,
    };
  }

  if (scenario === 'emergency_runway') {
    const monthlyExpenses = Math.max(100, baselineMonthlyMinor || 50_000_00);
    const targetReserve = monthlyExpenses * 6;
    const monthlySave = Math.max(0, monthlyAmountMinor);
    let balance = initialAmountMinor;
    let monthsToTarget = balance >= targetReserve ? 0 : -1;

    const horizonMonths = Math.min(years * 12, 60);
    series.push({
      periodIndex: 0,
      label: 'Now',
      contributedMinor: balance,
      projectedMinor: balance,
      baselineMinor: targetReserve,
    });

    for (let m = 1; m <= horizonMonths; m += 1) {
      balance = Math.round((balance + monthlySave) * (1 + monthlyRate));
      if (monthsToTarget === -1 && balance >= targetReserve) {
        monthsToTarget = m;
      }
      if (m % 3 === 0 || m === horizonMonths) {
        series.push({
          periodIndex: m,
          label: `M${m}`,
          contributedMinor: initialAmountMinor + monthlySave * m,
          projectedMinor: balance,
          baselineMinor: targetReserve,
        });
      }
    }

    const currentRunwayMonths = monthlyExpenses > 0 ? initialAmountMinor / monthlyExpenses : 0;
    const gapMinor = Math.max(0, targetReserve - initialAmountMinor);

    return {
      summaryMetrics: [
        {
          label: '6-Month Target Reserve',
          valueMinor: targetReserve,
          formattedValue: formatMinorCompact(targetReserve, currency),
          tone: 'accent',
        },
        {
          label: 'Current Runway',
          formattedValue: `${currentRunwayMonths.toFixed(1)} mo`,
          tone: currentRunwayMonths >= 6 ? 'gain' : 'loss',
        },
        {
          label: 'Current Gap',
          valueMinor: gapMinor,
          formattedValue: formatMinorCompact(gapMinor, currency),
        },
        {
          label: 'Months to 6-Mo Target',
          formattedValue:
            monthsToTarget === 0
              ? 'Funded'
              : monthsToTarget > 0
                ? `${monthsToTarget} mo`
                : `>${horizonMonths} mo`,
          tone: monthsToTarget >= 0 && monthsToTarget <= 18 ? 'gain' : 'default',
        },
      ],
      series,
      disclaimer: ADVISOR_DISCLAIMER,
    };
  }

  // savings_boost
  let invested = initialAmountMinor;
  let uninvested = initialAmountMinor;
  series.push({
    periodIndex: 0,
    label: 'Now',
    contributedMinor: uninvested,
    projectedMinor: invested,
    baselineMinor: uninvested,
  });

  for (let y = 1; y <= years; y += 1) {
    for (let m = 0; m < 12; m += 1) {
      invested = Math.round((invested + monthlyAmountMinor) * (1 + monthlyRate));
      uninvested += monthlyAmountMinor;
    }
    series.push({
      periodIndex: y,
      label: `Yr ${y}`,
      contributedMinor: uninvested,
      projectedMinor: invested,
      baselineMinor: uninvested,
    });
  }

  const annualBoost = monthlyAmountMinor * 12;
  const compoundingBonus = Math.max(0, invested - uninvested);

  return {
    summaryMetrics: [
      {
        label: 'Annual Savings Boost',
        valueMinor: annualBoost,
        formattedValue: formatMinorCompact(annualBoost, currency),
        tone: 'accent',
      },
      {
        label: `Projected Reserve (${years}Y)`,
        valueMinor: invested,
        formattedValue: formatMinorCompact(invested, currency),
        tone: 'gain',
      },
      {
        label: 'Raw Cash Saved',
        valueMinor: uninvested,
        formattedValue: formatMinorCompact(uninvested, currency),
      },
      {
        label: 'Compounding Bonus',
        valueMinor: compoundingBonus,
        formattedValue: formatMinorCompact(compoundingBonus, currency),
        tone: 'gain',
      },
    ],
    series,
    disclaimer: ADVISOR_DISCLAIMER,
  };
}

/**
 * Validates that a deep link points to an allowed internal FinFlow path.
 * Blocks protocol-relative, external, or script URLs.
 */
export function sanitizeInternalHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return null;
  }
  const basePath = trimmed.split('?')[0]?.split('#')[0] ?? '';
  const allowed = ALLOWED_DEEP_LINK_PREFIXES.some(
    (prefix) => basePath === prefix || (prefix !== '/' && basePath.startsWith(`${prefix}/`)),
  );
  return allowed ? trimmed : null;
}

function inferModuleFromHref(href: string): string {
  const path = href.split('?')[0] ?? '/';
  if (path.startsWith(ROUTES.BUDGETS)) return 'Budgets';
  if (path.startsWith(ROUTES.EXPENSES)) return 'Expenses';
  if (path.startsWith(ROUTES.INCOME)) return 'Income';
  if (path.startsWith(ROUTES.ACCOUNTS)) return 'Accounts';
  if (path.startsWith(ROUTES.LOANS)) return 'Lending';
  if (path.startsWith(ROUTES.INVESTMENTS)) return 'Investments';
  if (path.startsWith(ROUTES.GROUPS)) return 'Groups';
  if (path.startsWith(ROUTES.AI_ADVISOR)) return 'AI Advisor';
  if (path.startsWith(ROUTES.SETTINGS)) return 'Settings';
  return 'Dashboard';
}

/**
 * Parses a streaming Markdown response into the structured WHAT / WHY / WHERE sections
 * and extracts validated FinFlow deep links.
 */
export function parseThreeSectionAnswer(markdown: string): AdvisorStructuredAnswer {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  const sectionRegex = /^##\s+(WHAT|WHY|WHERE)\b[^\n]*$/gim;
  const matches = Array.from(normalized.matchAll(sectionRegex));

  let what = '';
  let why = '';
  let whereRaw = '';

  if (matches.length === 0) {
    what = normalized.slice(0, 1500);
    why = 'Based on your aggregated FinFlow account and cash-flow snapshot.';
  } else {
    for (let i = 0; i < matches.length; i += 1) {
      const current = matches[i];
      const next = matches[i + 1];
      const label = (current[1] ?? '').toUpperCase();
      const startIdx = (current.index ?? 0) + current[0].length;
      const endIdx = next?.index ?? normalized.length;
      const body = normalized
        .slice(startIdx, endIdx)
        .replace(new RegExp(ADVISOR_DISCLAIMER.replace('.', '\\.'), 'gi'), '')
        .trim();

      if (label === 'WHAT') what = body;
      else if (label === 'WHY') why = body;
      else if (label === 'WHERE') whereRaw = body;
    }
  }

  const linkRegex = /\[([^\]]{2,80})\]\(([^)\s]{1,200})\)/g;
  const where: AdvisorDeepLink[] = [];
  const seen = new Set<string>();

  for (const linkMatch of whereRaw.matchAll(linkRegex)) {
    const label = linkMatch[1]?.trim() ?? '';
    const href = sanitizeInternalHref(linkMatch[2] ?? '');
    if (label && href && !seen.has(href)) {
      seen.add(href);
      where.push({
        label,
        href,
        module: inferModuleFromHref(href),
      });
    }
  }

  if (where.length === 0) {
    where.push({
      label: 'Open Financial Overview',
      href: ROUTES.DASHBOARD,
      module: 'Dashboard',
    });
  }

  return {
    what: what || normalized.slice(0, 600),
    why: why || 'Grounded in your current FinFlow balances, budgets, and cash flow.',
    where: where.slice(0, 4),
  };
}

export interface DeterministicInsightInput {
  currency: string;
  monthlyIncomeMinor: number;
  monthlyExpenseMinor: number;
  savingsRatePercent: number;
  liquidCashMinor: number;
  investedValueMinor: number;
  subscriptionMonthlyMinor: number;
  subscriptionCount: number;
  overBudgetCategories: Array<{ name: string; percentUsed: number }>;
  highInterestBorrowedLoans: Array<{
    counterpartyName: string;
    interestRate: number;
    outstandingMinor: number;
    overdue: boolean;
  }>;
  topHoldingWeightPercent: number;
  topHoldingSymbol: string | null;
  topAssetClassWeightPercent: number;
  topAssetClassName: string | null;
  healthScore: number;
}

export interface DetectedInsightDraft {
  category: InsightCategory;
  severity: InsightSeverity;
  title: string;
  summary: string;
  what: string;
  why: string;
  actionLabel: string;
  actionHref: string;
}

/**
 * Pure rule-based financial insight detector covering all 7 FinFlow Advisor signals:
 * overspending, subscription creep, unused cash, high-interest debt, emergency fund gap,
 * savings rate, and investment concentration risk.
 */
export function detectDeterministicInsights(
  input: DeterministicInsightInput,
): DetectedInsightDraft[] {
  const drafts: DetectedInsightDraft[] = [];

  // 1. Overspending
  if (input.overBudgetCategories.length > 0) {
    const worst = [...input.overBudgetCategories].sort((a, b) => b.percentUsed - a.percentUsed)[0];
    drafts.push({
      category: 'overspending',
      severity: worst.percentUsed >= 100 ? 'critical' : 'warning',
      title: `${worst.name} budget at ${Math.round(worst.percentUsed)}%`,
      summary: `${input.overBudgetCategories.length} budget ${input.overBudgetCategories.length === 1 ? 'category is' : 'categories are'} near or over limit this month.`,
      what: `Pause non-essential ${worst.name} spending or rebalance your monthly budget cap.`,
      why: `${worst.name} has reached ${Math.round(worst.percentUsed)}% of its monthly target.`,
      actionLabel: `Adjust ${worst.name} Budget`,
      actionHref: `${ROUTES.BUDGETS}?category=${encodeURIComponent(worst.name)}`,
    });
  } else if (input.monthlyExpenseMinor > input.monthlyIncomeMinor && input.monthlyExpenseMinor > 0) {
    const deficit = input.monthlyExpenseMinor - input.monthlyIncomeMinor;
    drafts.push({
      category: 'overspending',
      severity: 'critical',
      title: 'Monthly expenses exceed income',
      summary: `Spending outpaced income by ${formatMinorCompact(deficit, input.currency)} in the current period.`,
      what: 'Set category budgets for your top 2 discretionary buckets to stop cash burn.',
      why: `Current outflow (${formatMinorCompact(input.monthlyExpenseMinor, input.currency)}) is higher than inflow (${formatMinorCompact(input.monthlyIncomeMinor, input.currency)}).`,
      actionLabel: INSIGHT_CATEGORY_META.overspending.defaultActionLabel,
      actionHref: INSIGHT_CATEGORY_META.overspending.defaultHref,
    });
  }

  // 2. Subscription creep
  const subShare =
    input.monthlyExpenseMinor > 0
      ? (input.subscriptionMonthlyMinor / input.monthlyExpenseMinor) * 100
      : 0;
  if (input.subscriptionCount >= 4 || (input.subscriptionMonthlyMinor > 0 && subShare >= 12)) {
    drafts.push({
      category: 'subscription_creep',
      severity: subShare >= 20 ? 'warning' : 'info',
      title: `${input.subscriptionCount} recurring subscriptions costing ${formatMinorCompact(input.subscriptionMonthlyMinor, input.currency)}/mo`,
      summary: `Recurring bills represent ${subShare.toFixed(1)}% of your monthly spending.`,
      what: 'Audit recurring subscriptions and cancel 1–2 low-usage renewals before next billing.',
      why: `Recurring outflows total ${formatMinorCompact(input.subscriptionMonthlyMinor, input.currency)} per month (${formatMinorCompact(input.subscriptionMonthlyMinor * 12, input.currency)}/year).`,
      actionLabel: INSIGHT_CATEGORY_META.subscription_creep.defaultActionLabel,
      actionHref: INSIGHT_CATEGORY_META.subscription_creep.defaultHref,
    });
  }

  // 3. Emergency fund gap vs 4. Unused cash
  if (input.monthlyExpenseMinor > 0) {
    const runwayMonths = input.liquidCashMinor / input.monthlyExpenseMinor;
    if (runwayMonths < 6) {
      const targetReserve = input.monthlyExpenseMinor * 6;
      const gap = Math.max(0, targetReserve - input.liquidCashMinor);
      drafts.push({
        category: 'emergency_fund_gap',
        severity: runwayMonths < 3 ? 'critical' : 'warning',
        title: `Emergency fund covers ${runwayMonths.toFixed(1)} of 6 target months`,
        summary: `You need ${formatMinorCompact(gap, input.currency)} more in liquid accounts to reach a 6-month buffer.`,
        what: 'Automate a dedicated monthly transfer into a liquid savings goal until you hit 6 months.',
        why: `Liquid cash (${formatMinorCompact(input.liquidCashMinor, input.currency)}) divided by monthly expenses (${formatMinorCompact(input.monthlyExpenseMinor, input.currency)}) equals ${runwayMonths.toFixed(1)} months.`,
        actionLabel: INSIGHT_CATEGORY_META.emergency_fund_gap.defaultActionLabel,
        actionHref: INSIGHT_CATEGORY_META.emergency_fund_gap.defaultHref,
      });
    } else if (runwayMonths > 10 && input.liquidCashMinor > input.investedValueMinor) {
      const excessCash = input.liquidCashMinor - input.monthlyExpenseMinor * 6;
      drafts.push({
        category: 'unused_cash',
        severity: 'info',
        title: `${formatMinorCompact(excessCash, input.currency)} in idle cash above 6-month buffer`,
        summary: `Your liquid cash covers ${runwayMonths.toFixed(1)} months of expenses, leaving surplus cash uninvested.`,
        what: 'Model staggering surplus cash via a systematic investment plan aligned with your goals.',
        why: `Holding ${runwayMonths.toFixed(1)} months in low-yield cash can drag long-term purchasing power.`,
        actionLabel: 'Simulate Deployment',
        actionHref: `${ROUTES.AI_ADVISOR}?tab=simulator`,
      });
    }
  }

  // 5. High-interest debt
  if (input.highInterestBorrowedLoans.length > 0) {
    const topLoan = [...input.highInterestBorrowedLoans].sort(
      (a, b) => Number(b.overdue) - Number(a.overdue) || b.interestRate - a.interestRate,
    )[0];
    drafts.push({
      category: 'high_interest_debt',
      severity: topLoan.overdue || topLoan.interestRate >= 14 ? 'critical' : 'warning',
      title: topLoan.overdue
        ? `Overdue loan balance (${formatMinorCompact(topLoan.outstandingMinor, input.currency)})`
        : `High-interest borrowing at ${topLoan.interestRate.toFixed(1)}% APR`,
      summary: `Active borrowing of ${formatMinorCompact(topLoan.outstandingMinor, input.currency)} is costing ongoing interest.`,
      what: 'Direct extra monthly surplus toward the highest-interest or overdue loan first.',
      why: `Paying down ${topLoan.interestRate.toFixed(1)}% debt delivers a guaranteed interest cost reduction.`,
      actionLabel: INSIGHT_CATEGORY_META.high_interest_debt.defaultActionLabel,
      actionHref: INSIGHT_CATEGORY_META.high_interest_debt.defaultHref,
    });
  }

  // 6. Savings rate
  if (input.monthlyIncomeMinor > 0) {
    if (input.savingsRatePercent < 15) {
      drafts.push({
        category: 'savings_rate',
        severity: input.savingsRatePercent < 5 ? 'critical' : 'warning',
        title: `Savings rate is ${input.savingsRatePercent.toFixed(1)}% (below 20% target)`,
        summary: 'Increasing monthly savings toward 20% strengthens emergency resilience and goal timelines.',
        what: 'Target a 5% trim across your top two discretionary categories next month.',
        why: `At ${input.savingsRatePercent.toFixed(1)}%, surplus accumulation lags standard long-term wealth benchmarks.`,
        actionLabel: INSIGHT_CATEGORY_META.savings_rate.defaultActionLabel,
        actionHref: INSIGHT_CATEGORY_META.savings_rate.defaultHref,
      });
    } else if (input.savingsRatePercent >= 30) {
      drafts.push({
        category: 'savings_rate',
        severity: 'positive',
        title: `Strong ${input.savingsRatePercent.toFixed(1)}% savings rate this period`,
        summary: 'You are retaining well above the 20% savings benchmark.',
        what: 'Channel part of this surplus toward an active goal or diversified long-term holdings.',
        why: `Sustaining ${input.savingsRatePercent.toFixed(1)}% savings accelerates goal completion significantly.`,
        actionLabel: 'Assign to a Goal',
        actionHref: `${ROUTES.AI_ADVISOR}?tab=goals`,
      });
    }
  }

  // 7. Investment concentration risk
  if (input.investedValueMinor > 0) {
    if (input.topHoldingSymbol && input.topHoldingWeightPercent >= 40) {
      drafts.push({
        category: 'investment_concentration',
        severity: input.topHoldingWeightPercent >= 60 ? 'warning' : 'info',
        title: `${input.topHoldingSymbol} makes up ${input.topHoldingWeightPercent.toFixed(1)}% of portfolio`,
        summary: 'Heavy single-holding concentration increases portfolio volatility.',
        what: 'Direct future contributions into diversified assets to gradually reduce single-name weight.',
        why: `A single position at ${input.topHoldingWeightPercent.toFixed(1)}% drives an outsized share of portfolio drawdowns.`,
        actionLabel: INSIGHT_CATEGORY_META.investment_concentration.defaultActionLabel,
        actionHref: INSIGHT_CATEGORY_META.investment_concentration.defaultHref,
      });
    } else if (input.topAssetClassName && input.topAssetClassWeightPercent >= 80) {
      drafts.push({
        category: 'investment_concentration',
        severity: 'info',
        title: `${input.topAssetClassWeightPercent.toFixed(0)}% allocated to ${input.topAssetClassName}`,
        summary: 'Consider balancing across asset classes aligned with your time horizon.',
        what: 'Review your allocation split across equity, fixed-return, and defensive holdings.',
        why: `Having ${input.topAssetClassWeightPercent.toFixed(0)}% in one asset type increases correlation risk.`,
        actionLabel: INSIGHT_CATEGORY_META.investment_concentration.defaultActionLabel,
        actionHref: INSIGHT_CATEGORY_META.investment_concentration.defaultHref,
      });
    }
  }

  // Fallback health score card when ledger is brand new or very clean
  if (drafts.length === 0) {
    drafts.push({
      category: 'health_score',
      severity: input.healthScore >= 70 ? 'positive' : 'info',
      title: `Financial health score is ${input.healthScore}/100`,
      summary: 'Keep logging income, expenses, budgets, and goals so FinFlow can surface deeper patterns.',
      what: 'Create a savings goal or set monthly budgets to unlock tailored weekly optimizations.',
      why: 'Consistent transaction and budget tracking improves forecasting accuracy.',
      actionLabel: 'Create a Goal',
      actionHref: `${ROUTES.AI_ADVISOR}?tab=goals`,
    });
  }

  return drafts;
}
