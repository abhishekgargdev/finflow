'use client';

import { CalendarClock, Check } from 'lucide-react';
import {
  GOOGLE_SHEETS_MODULE_DESCRIPTORS,
  type GoogleSheetsSyncModule,
} from '@/constants/google-sheets';
import { cn } from '@/lib/utils';

export interface GoogleSheetsModuleSelectorProps {
  selectedModules: readonly GoogleSheetsSyncModule[];
  autoDailySync: boolean;
  hasOfflineRefreshToken: boolean;
  disabled?: boolean;
  onToggleModule: (moduleId: GoogleSheetsSyncModule) => void;
  onToggleAutoDailySync: (enabled: boolean) => void;
}

export function GoogleSheetsModuleSelector({
  selectedModules,
  autoDailySync,
  hasOfflineRefreshToken,
  disabled = false,
  onToggleModule,
  onToggleAutoDailySync,
}: GoogleSheetsModuleSelectorProps) {
  const selectedSet = new Set(selectedModules);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-fg">Tabs to sync</p>
          <p className="text-xs text-fg-muted">
            The Summary tab (formulas + chart) is always updated alongside your selected tabs.
          </p>
        </div>
        <span className="text-xs font-medium text-fg-muted">
          {selectedModules.length} of {GOOGLE_SHEETS_MODULE_DESCRIPTORS.length} selected
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {GOOGLE_SHEETS_MODULE_DESCRIPTORS.map((mod) => {
          const checked = selectedSet.has(mod.id);
          const isLastSelected = checked && selectedModules.length === 1;
          return (
            <button
              key={mod.id}
              type="button"
              role="checkbox"
              aria-checked={checked}
              disabled={disabled || isLastSelected}
              onClick={() => onToggleModule(mod.id)}
              className={cn(
                'flex min-h-[56px] items-start gap-2.5 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                checked
                  ? 'border-accent/60 bg-accent-soft/40 text-fg'
                  : 'border-border bg-surface-muted/30 text-fg-muted hover:border-border-strong',
                (disabled || isLastSelected) && 'cursor-not-allowed opacity-70',
              )}
            >
              <span
                className={cn(
                  'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                  checked
                    ? 'border-accent bg-accent text-white'
                    : 'border-border-strong bg-transparent',
                )}
              >
                {checked ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-fg">{mod.tabName}</span>
                <span className="block truncate text-[11px] text-fg-muted">{mod.description}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface-muted/30 px-4 py-3">
        <div className="flex items-start gap-3">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-fg">Automatic daily sync (02:00 UTC)</p>
            <p className="text-xs text-fg-muted">
              {hasOfflineRefreshToken
                ? 'Runs automatically every day via Vercel Cron using your encrypted offline refresh token.'
                : 'Requires connecting with server OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) to store an offline refresh token.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={autoDailySync}
          aria-label="Enable automatic daily Google Sheets sync"
          disabled={disabled || !hasOfflineRefreshToken}
          onClick={() => onToggleAutoDailySync(!autoDailySync)}
          className={cn(
            'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            autoDailySync ? 'bg-accent' : 'bg-surface-elevated border border-border-strong',
            (disabled || !hasOfflineRefreshToken) && 'cursor-not-allowed opacity-50',
          )}
        >
          <span
            className={cn(
              'inline-block h-4 w-4 transform rounded-full bg-white shadow transition',
              autoDailySync ? 'translate-x-6' : 'translate-x-1',
            )}
          />
        </button>
      </div>
    </div>
  );
}
