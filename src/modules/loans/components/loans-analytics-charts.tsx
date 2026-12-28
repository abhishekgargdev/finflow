'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '@/components/ui/card';
import type { CurrencyCode } from '@/constants/currencies';
import { fromMinor } from '@/lib/money';
import type { MonthlyLoanPendingPoint, TopCounterpartyItem } from '@/modules/loans/calculations';

export interface LoansAnalyticsChartsProps {
  currency: CurrencyCode;
  monthlyTrend: readonly MonthlyLoanPendingPoint[];
  comparison: ReadonlyArray<{
    group: string;
    totalMinor: number;
    returnedMinor: number;
    pendingMinor: number;
  }>;
  topBorrowers: readonly TopCounterpartyItem[];
  topLenders: readonly TopCounterpartyItem[];
}

export function LoansAnalyticsCharts({
  currency,
  monthlyTrend,
  comparison,
  topBorrowers,
  topLenders,
}: LoansAnalyticsChartsProps) {
  const trendData = monthlyTrend.map((p) => ({
    label: p.label,
    'Lent Pending': fromMinor(p.lentPendingMinor, currency),
    'Borrowed Pending': fromMinor(p.borrowedPendingMinor, currency),
  }));

  const comparisonData = comparison.map((c) => ({
    group: c.group,
    Total: fromMinor(c.totalMinor, currency),
    Returned: fromMinor(c.returnedMinor, currency),
    Pending: fromMinor(c.pendingMinor, currency),
  }));

  const topBorrowersData = topBorrowers.map((t) => ({
    name: t.name.length > 16 ? `${t.name.slice(0, 15)}…` : t.name,
    Pending: fromMinor(t.pendingMinor, currency),
  }));

  const topLendersData = topLenders.map((t) => ({
    name: t.name.length > 16 ? `${t.name.slice(0, 15)}…` : t.name,
    Pending: fromMinor(t.pendingMinor, currency),
  }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="space-y-3 p-5">
        <div>
          <h3 className="text-sm font-semibold text-fg">Monthly Pending Trend (12 Months)</h3>
          <p className="text-xs text-fg-muted">
            Historical outstanding balance for money lent vs borrowed.
          </p>
        </div>
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={58} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="Lent Pending"
                stroke="#10b981"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="Borrowed Pending"
                stroke="#f43f5e"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="space-y-3 p-5">
        <div>
          <h3 className="text-sm font-semibold text-fg">Lent vs Borrowed Summary</h3>
          <p className="text-xs text-fg-muted">
            Total principal compared with returned and pending amounts.
          </p>
        </div>
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
              <XAxis dataKey="group" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={58} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Total" fill="#38bdf8" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Returned" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Pending" fill="#f59e0b" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {topBorrowersData.length > 0 ? (
        <Card className="space-y-3 p-5">
          <div>
            <h3 className="text-sm font-semibold text-fg">Top Borrowers (Pending)</h3>
            <p className="text-xs text-fg-muted">People who currently owe you the most.</p>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topBorrowersData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="Pending" fill="#10b981" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      ) : null}

      {topLendersData.length > 0 ? (
        <Card className="space-y-3 p-5">
          <div>
            <h3 className="text-sm font-semibold text-fg">Top Lenders (Pending)</h3>
            <p className="text-xs text-fg-muted">People or lenders you currently owe the most.</p>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topLendersData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="Pending" fill="#f43f5e" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
