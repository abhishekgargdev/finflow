'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import type { CurrencyCode } from '@/constants/currencies';
import { useOnlineStatus } from '@/hooks/use-online-status';
import {
  buildOfflineQueueItem,
  enqueueOfflineTransaction,
  listOfflineQueueItems,
  removeOfflineQueueItem,
  syncOfflineQueue,
  type OfflineExpensePayload,
  type OfflineIncomePayload,
  type OfflineQueueItem,
  type OfflineTransactionKind,
} from '@/lib/offline-queue';

const OFFLINE_QUEUE_EVENT = 'finflow:offline-queue-changed';

function notifyQueueListeners(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
  }
}

/**
 * Manages the IndexedDB offline transaction queue, Background Sync listener,
 * and automatic replay when network connectivity returns.
 */
export function useOfflineQueue() {
  const isOnline = useOnlineStatus();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [items, setItems] = useState<OfflineQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const syncingRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const next = await listOfflineQueueItems();
      setItems(next);
    } catch {
      // IndexedDB unavailable in private browsing or restricted sandbox
    }
  }, []);

  const invalidateFinanceQueries = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['expenses'] });
    queryClient.invalidateQueries({ queryKey: ['income'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['budgets'] });
  }, [queryClient]);

  const syncNow = useCallback(
    async (options: { includeFailed?: boolean; silent?: boolean } = {}) => {
      if (syncingRef.current || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return;
      }
      syncingRef.current = true;
      setIsSyncing(true);
      try {
        const result = await syncOfflineQueue({ includeFailed: options.includeFailed });
        await refresh();
        notifyQueueListeners();

        if (result.synced > 0) {
          invalidateFinanceQueries();
          toast({
            variant: 'success',
            title: `Synced ${result.synced} offline ${result.synced === 1 ? 'entry' : 'entries'}`,
            description:
              result.failed > 0
                ? `${result.failed} ${result.failed === 1 ? 'entry needs' : 'entries need'} attention.`
                : 'Your balances and ledger are now up to date.',
          });
        } else if (result.failed > 0 && !options.silent) {
          toast({
            variant: 'warning',
            title: `${result.failed} queued ${result.failed === 1 ? 'entry' : 'entries'} could not sync`,
            description: 'Open the offline queue to retry or discard rejected entries.',
          });
        }
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [invalidateFinanceQueries, refresh, toast],
  );

  const enqueue = useCallback(
    async (input: {
      kind: OfflineTransactionKind;
      payload: OfflineExpensePayload | OfflineIncomePayload;
      displayTitle: string;
      amountMinor: number;
      currency: CurrencyCode;
    }) => {
      const record = buildOfflineQueueItem(input);
      await enqueueOfflineTransaction(record);
      await refresh();
      notifyQueueListeners();
      return record;
    },
    [refresh],
  );

  const discardItem = useCallback(
    async (id: string) => {
      await removeOfflineQueueItem(id);
      await refresh();
      notifyQueueListeners();
    },
    [refresh],
  );

  useEffect(() => {
    let active = true;

    listOfflineQueueItems()
      .then((initial) => {
        if (!active) return;
        setItems(initial);
        const hasPending = initial.some((item) => item.status === 'pending');
        if (hasPending && typeof navigator !== 'undefined' && navigator.onLine) {
          void syncNow({ silent: true });
        }
      })
      .catch(() => {
        // IndexedDB unavailable
      });

    const onQueueChanged = () => {
      void refresh();
    };
    const onBrowserOnline = () => {
      void syncNow({ silent: true });
    };

    window.addEventListener(OFFLINE_QUEUE_EVENT, onQueueChanged);
    window.addEventListener('online', onBrowserOnline);

    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as
        | { type?: string; synced?: number; failed?: number }
        | undefined;
      if (data?.type === 'OFFLINE_QUEUE_SYNCED') {
        void refresh();
        if (data.synced && data.synced > 0) {
          invalidateFinanceQueries();
          toast({
            variant: 'success',
            title: `Background synced ${data.synced} ${data.synced === 1 ? 'transaction' : 'transactions'}`,
            description: 'Offline entries were saved to your ledger automatically.',
          });
        }
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    return () => {
      active = false;
      window.removeEventListener(OFFLINE_QUEUE_EVENT, onQueueChanged);
      window.removeEventListener('online', onBrowserOnline);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [invalidateFinanceQueries, refresh, syncNow, toast]);

  const pendingCount = items.filter((item) => item.status === 'pending').length;
  const failedCount = items.filter((item) => item.status === 'failed').length;

  return {
    items,
    pendingCount,
    failedCount,
    totalCount: items.length,
    isSyncing,
    isOnline,
    enqueue,
    syncNow,
    discardItem,
    refresh,
  };
}
