'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminDailySignupPointDTO, AdminModuleRecordCountDTO } from '@/modules/admin/schema';

export function DailySignupsChart({ data }: { data: readonly AdminDailySignupPointDTO[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={[...data]} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="adminSignupsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.35} />
            <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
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
        <Area
          type="monotone"
          dataKey="count"
          name="New users"
          stroke="var(--accent)"
          strokeWidth={2}
          fill="url(#adminSignupsFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function RecordsByModuleChart({ data }: { data: readonly AdminModuleRecordCountDTO[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={[...data]} margin={{ top: 8, right: 12, left: -12, bottom: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          interval={0}
          angle={-22}
          textAnchor="end"
          height={48}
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
        <Bar dataKey="count" name="Records" fill="var(--accent)" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
