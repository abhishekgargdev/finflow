'use client';

import { CloudOff, CloudUpload, Plus, RefreshCw, Trash2, WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useOfflineQueue } from '@/hooks/use-offline-queue';
import { formatMoney } from '@/lib/money';
import { fadeUp } from '@/lib/motion';

export interface OfflineIndicatorProps {
  onOpenQuickAdd?: () => void;
}

/**
 * Surfaces an offline connectivity banner with queued transaction count,
 * quick offline entry trigger, and a queue review modal for retrying or discarding items.
 */
export function OfflineIndicator({ onOpenQuickAdd }: OfflineIndicatorProps) {
  const { items, pendingCount, failedCount, totalCount, isOnline, isSyncing, syncNow, discardItem } =
    useOfflineQueue();
  const [queueOpen, setQueueOpen] = useState(false);

  const visible = !isOnline || totalCount > 0;

  return (
    <>
      <AnimatePresence>
        {visible ? (
          <motion.div
            role="status"
            aria-live="polite"
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed bottom-20 left-3 right-3 sm:right-auto sm:left-4 md:bottom-6 md:left-6 z-40 glass-elevated rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center gap-2.5 text-xs shadow-float max-w-md"
          >
            {!isOnline ? (
              <WifiOff className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            ) : (
              <CloudUpload className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            )}

            <div className="flex-1 min-w-0">
              <p className="font-medium text-fg leading-tight">
                {!isOnline
                  ? 'Offline mode'
                  : isSyncing
                    ? 'Syncing offline queue...'
                    : `${totalCount} queued ${totalCount === 1 ? 'entry' : 'entries'}`}
              </p>
              <p className="text-[11px] text-fg-muted truncate">
                {!isOnline
                  ? pendingCount > 0
                    ? `${pendingCount} pending — will sync automatically online`
                    : 'New income & expenses save to your offline queue'
                  : failedCount > 0
                    ? `${failedCount} failed — click Queue to review`
                    : 'Ready to sync with your FinFlow ledger'}
              </p>
            </div>

            {totalCount > 0 ? (
              <button
                type="button"
                onClick={() => setQueueOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle px-2 py-1 text-[11px] font-semibold text-fg hover:bg-accent-soft hover:text-accent transition-colors cursor-pointer"
              >
                <Badge variant={failedCount > 0 ? 'loss' : 'warning'}>{totalCount}</Badge>
                <span>Queue</span>
              </button>
            ) : null}

            {!isOnline && onOpenQuickAdd ? (
              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="inline-flex items-center gap-1 rounded-lg bg-accent-soft px-2.5 py-1.5 text-[11px] font-semibold text-accent hover:bg-accent hover:text-accent-fg transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                Add
              </button>
            ) : null}

            {isOnline && totalCount > 0 ? (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void syncNow({ includeFailed: true })}
                className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-fg hover:bg-accent-hover transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Sync
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <Modal
        open={queueOpen}
        onClose={() => setQueueOpen(false)}
        title="Offline Transaction Queue"
        description="Entries captured offline are stored locally in IndexedDB and synced automatically when online."
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setQueueOpen(false)}>
              Close
            </Button>
            {isOnline && totalCount > 0 ? (
              <Button
                variant="primary"
                size="sm"
                loading={isSyncing}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void syncNow({ includeFailed: true })}
              >
                Sync All Now
              </Button>
            ) : null}
          </>
        }
      >
        {items.length === 0 ? (
          <div className="py-8 text-center text-sm text-fg-muted flex flex-col items-center gap-2">
            <CloudOff className="h-5 w-5" aria-hidden="true" />
            <p>All offline transactions have synced.</p>
          </div>
        ) : (
          <ul className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-line bg-surface-subtle/60 p-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant={item.kind === 'income' ? 'gain' : 'loss'}>
                      {item.kind === 'income' ? 'Income' : 'Expense'}
                    </Badge>
                    <Badge variant={item.status === 'failed' ? 'loss' : 'warning'}>
                      {item.status === 'failed' ? 'Needs retry' : 'Pending sync'}
                    </Badge>
                  </div>
                  <p className="text-sm font-medium text-fg truncate">{item.displayTitle}</p>
                  <p className="text-xs text-fg-muted tabular-nums">
                    {formatMoney(item.amountMinor, { currency: item.currency })} ·{' '}
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                  {item.lastError ? (
                    <p className="text-xs text-loss">{item.lastError}</p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => void discardItem(item.id)}
                  aria-label={`Remove queued entry ${item.displayTitle}`}
                  className="h-9 w-9 shrink-0 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}
