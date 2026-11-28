'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminProviderUsageDTO } from '@/modules/admin/schema';

export function ProviderCallsChart({ data }: { data: readonly AdminProviderUsageDTO[] }) {
  const chartData = data.map((p) => ({
    name: p.provider.toUpperCase(),
    calls: p.calls,
    cached: p.cachedCalls,
    failures: p.failures,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fill: 'var(--fg-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--line)',
            borderRadius: '12px',
            color: 'var(--fg)',
            fontSize: '12px',
          }}
        />
        <Legend wrapperStyle={{ fontSize: '12px' }} />
        <Bar dataKey="calls" name="Total Calls" fill="var(--accent)" radius={[6, 6, 0, 0]} />
        <Bar dataKey="cached" name="Cache Hits" fill="#10b981" radius={[6, 6, 0, 0]} />
        <Bar dataKey="failures" name="Failures" fill="#f43f5e" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
