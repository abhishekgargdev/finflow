'use client';

import { Plus, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { QuickAddDrawer } from '@/components/layout/quick-add-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useOfflineQueue } from '@/hooks/use-offline-queue';
import { formatMoney } from '@/lib/money';

export default function OfflinePage() {
  const { items, totalCount, isOnline, isSyncing, syncNow, discardItem } = useOfflineQueue();
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  return (
    <main className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-canvas">
      <Card variant="glass" padding="lg" className="max-w-lg w-full space-y-6">
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <IllustrationFrame size="sm" tone={isOnline ? 'gain' : 'warning'}>
              <Illustration name={isOnline ? 'successCheck' : 'offline'} size="sm" decorative />
            </IllustrationFrame>
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold text-fg">
              {isOnline ? 'Connection restored' : "You're currently offline"}
            </h1>
            <p className="text-sm text-fg-muted leading-relaxed">
              {isOnline
                ? 'You are back online. Sync queued entries or return to your FinFlow workspace.'
                : 'You can still record income and expenses into your offline queue — FinFlow will sync them automatically once connectivity returns.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setQuickAddOpen(true)}
          >
            Add Offline Entry
          </Button>
          {isOnline && totalCount > 0 ? (
            <Button
              variant="secondary"
              loading={isSyncing}
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void syncNow({ includeFailed: true })}
            >
              Sync {totalCount} Queued
            </Button>
          ) : null}
          <Button
            variant="ghost"
            leftIcon={<RotateCcw className="h-4 w-4" />}
            onClick={() => window.location.assign('/dashboard')}
          >
            Open Dashboard
          </Button>
        </div>

        {items.length > 0 ? (
          <div className="pt-4 border-t border-line space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                Pending Offline Queue
              </h2>
              <Badge variant="warning">{items.length}</Badge>
            </div>
            <ul className="space-y-2 max-h-64 overflow-y-auto">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-line bg-surface-subtle/60 px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant={item.kind === 'income' ? 'gain' : 'loss'}>
                        {item.kind === 'income' ? 'Income' : 'Expense'}
                      </Badge>
                      <span className="text-sm font-medium text-fg truncate">
                        {item.displayTitle}
                      </span>
                    </div>
                    <p className="text-xs text-fg-muted mt-0.5 tabular-nums">
                      {formatMoney(item.amountMinor, { currency: item.currency })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void discardItem(item.id)}
                    aria-label={`Discard ${item.displayTitle}`}
                    className="h-9 w-9 shrink-0 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      <QuickAddDrawer
        open={quickAddOpen}
        defaultType="expense"
        onClose={() => setQuickAddOpen(false)}
      />
    </main>
  );
}
