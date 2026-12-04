'use client';

import { ArrowDownLeft, ArrowUpRight, ReceiptText } from 'lucide-react';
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
      side="right"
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
            <div key={rec.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-xl bg-surface-subtle flex items-center justify-center shrink-0">
                  {rec.kind === 'income' ? (
                    <ArrowDownLeft className="h-4 w-4 text-gain" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4 text-loss" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg truncate">{rec.title}</p>
                  <p className="text-xs text-fg-muted truncate">
                    {rec.category} · {rec.account} · {rec.date.slice(0, 10)}
                  </p>
                </div>
              </div>
              <span
                className={`text-sm font-semibold font-mono tabular-nums shrink-0 ${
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
