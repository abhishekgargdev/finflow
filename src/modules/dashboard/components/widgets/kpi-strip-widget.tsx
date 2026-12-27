'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Percent,
  PiggyBank,
  Wallet,
} from 'lucide-react';
import { StatCard } from '@/components/common/stat-card';
import type { CurrencyCode } from '@/constants/currencies';
import type { DashboardKpiSummaryDTO } from '@/modules/dashboard/schema';

export interface KpiStripWidgetProps {
  kpis: DashboardKpiSummaryDTO;
  currency: CurrencyCode;
  comparisonLabel: string;
}

export function KpiStripWidget({ kpis, currency, comparisonLabel }: KpiStripWidgetProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
      <StatCard
        label="Net Worth"
        value={kpis.netWorth.value}
        format="currency"
        currency={currency}
        deltaPercent={kpis.netWorth.deltaPercent ?? undefined}
        deltaLabel={comparisonLabel}
        icon={<Landmark className="h-4 w-4 text-accent" />}
      />
      <StatCard
        label="Total Balance"
        value={kpis.totalBalance.value}
        format="currency"
        currency={currency}
        deltaPercent={kpis.totalBalance.deltaPercent ?? undefined}
        deltaLabel={comparisonLabel}
        icon={<Wallet className="h-4 w-4 text-accent" />}
      />
      <StatCard
        label="Income"
        value={kpis.income.value}
        format="currency"
        currency={currency}
        deltaPercent={kpis.income.deltaPercent ?? undefined}
        deltaLabel={comparisonLabel}
        icon={<ArrowDownLeft className="h-4 w-4 text-gain" />}
      />
      <StatCard
        label="Expenses"
        value={kpis.expenses.value}
        format="currency"
        currency={currency}
        deltaPercent={kpis.expenses.deltaPercent ?? undefined}
        deltaLabel={comparisonLabel}
        invertDeltaColor
        icon={<ArrowUpRight className="h-4 w-4 text-loss" />}
      />
      <StatCard
        label="Net Savings"
        value={kpis.savings.value}
        format="currency"
        currency={currency}
        deltaPercent={kpis.savings.deltaPercent ?? undefined}
        deltaLabel={comparisonLabel}
        icon={<PiggyBank className="h-4 w-4 text-gain" />}
      />
      <StatCard
        label="Savings Rate"
        value={kpis.savingsRate.value}
        format="percent"
        deltaPercent={kpis.savingsRate.deltaPoints ?? undefined}
        deltaLabel={comparisonLabel}
        icon={<Percent className="h-4 w-4 text-accent" />}
      />
    </div>
  );
}
