'use client';

import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { ListItemSkeleton } from '@/components/skeletons';
import { Drawer } from '@/components/ui/drawer';
import { formatMoney } from '@/lib/money';
import type { DrillDownResultDTO } from '@/modules/insights/schema';

interface DrillDownDrawerProps {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  data: DrillDownResultDTO | null;
}

export function DrillDownDrawer({ open, onClose, loading, data }: DrillDownDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={data ? `Records: ${data.dimensionValue}` : 'Underlying Transactions'}
      description={
        data
          ? `${data.records.length} matching records · Total ${formatMoney(data.totalMinor, { currency: data.currency })}`
          : 'Inspect records behind the selected chart bucket.'
      }
    >
      {loading ? (
        <div className="space-y-2.5">
          <ListItemSkeleton />
          <ListItemSkeleton />
          <ListItemSkeleton />
          <ListItemSkeleton />
        </div>
      ) : !data || data.records.length === 0 ? (
        <EmptyState
          illustration="documents"
          illustrationTone="info"
          title="No underlying transactions"
          description="This data source or bucket does not have individual transaction rows to display."
        />
      ) : (
        <div className="divide-y divide-line">
          {data.records.map((rec) => (
            <div key={rec.id} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-subtle">
                  {rec.kind === 'income' ? (
                    <ArrowDownLeft className="h-4 w-4 text-gain" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4 text-loss" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-fg">{rec.title}</p>
                  <p className="truncate text-xs text-fg-muted">
                    {rec.category} · {rec.account} · {rec.date.slice(0, 10)}
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                  rec.kind === 'income' ? 'text-gain' : 'text-loss'
                }`}
              >
                {rec.kind === 'income' ? '+' : '-'}
                {formatMoney(rec.amountMinor, { currency: rec.currency })}
              </span>
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}
