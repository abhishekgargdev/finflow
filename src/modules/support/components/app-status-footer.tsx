'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Wifi, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { SUPPORT_STORAGE_KEYS } from '@/constants/support';
import { useOfflineQueue } from '@/hooks/use-offline-queue';
import { cn } from '@/lib/utils';

export interface AppStatusFooterProps {
  onOpenWhatsNew: () => void;
  onOpenFeedback: () => void;
}

function formatSyncTime(date: Date | null): string {
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function AppStatusFooter({ onOpenWhatsNew, onOpenFeedback }: AppStatusFooterProps) {
  const queryClient = useQueryClient();
  const { isOnline, isSyncing, pendingCount } = useOfflineQueue();
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);

  useEffect(() => {
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.query.state.status === 'success') {
        const now = new Date();
        setLastSyncAt(now);
        try {
          window.localStorage.setItem(SUPPORT_STORAGE_KEYS.LAST_SYNC_AT, now.toISOString());
        } catch {
          // Ignore storage quota errors
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [queryClient]);

  return (
    <footer
      aria-label="Application status and version"
      className="w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 pb-24 md:pb-6 pt-3"
    >
      <div className="border-t border-line pt-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-fg-muted">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
          <button
            type="button"
            onClick={onOpenWhatsNew}
            className="font-medium text-fg-secondary hover:text-accent transition-colors cursor-pointer"
          >
            {APP_CONFIG.NAME} v{APP_CONFIG.VERSION}
          </button>
          <span aria-hidden="true">·</span>
          <span>
            {isSyncing ? 'Syncing…' : `Last sync ${formatSyncTime(lastSyncAt)}`}
            {pendingCount > 0 ? ` (${pendingCount} queued)` : ''}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 font-medium',
              isOnline ? 'text-gain' : 'text-amber-500',
            )}
          >
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{isOnline ? 'Online' : 'Offline'}</span>
          </span>
        </div>

        <nav aria-label="Support links" className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href={ROUTES.HELP} className="hover:text-fg transition-colors">
            Help Center
          </Link>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenFeedback}
            className="hover:text-fg transition-colors cursor-pointer"
          >
            Send Feedback
          </button>
          <span aria-hidden="true">·</span>
          <Link href={ROUTES.CHANGELOG} className="hover:text-fg transition-colors">
            Changelog
          </Link>
        </nav>
      </div>
    </footer>
  );
}
