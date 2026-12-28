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
  monthlySyncTarget?: number;
  monthlySyncCount?: number;
  monthlySyncRemaining?: number;
  daysLeftInMonth?: number;
  disabled?: boolean;
  onToggleModule: (moduleId: GoogleSheetsSyncModule) => void;
  onToggleAutoDailySync: (enabled: boolean) => void;
  onChangeMonthlySyncTarget?: (target: number) => void;
}

export function GoogleSheetsModuleSelector({
  selectedModules,
  autoDailySync,
  hasOfflineRefreshToken,
  monthlySyncTarget = 1,
  monthlySyncCount = 0,
  monthlySyncRemaining = 1,
  daysLeftInMonth = 0,
  disabled = false,
  onToggleModule,
  onToggleAutoDailySync,
  onChangeMonthlySyncTarget,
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
                'flex min-h-[56px] items-start gap-2.5 rounded-xl border p-3 text-left transition focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
                checked
                  ? 'border-accent/60 bg-accent-soft/40 text-fg'
                  : 'border-border bg-surface-muted/30 hover:border-border-strong text-fg-muted',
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

      <div className="border-border/80 bg-surface-muted/30 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
        <div className="flex items-start gap-3">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-fg">
              Monthly sync reminder ({monthlySyncRemaining} left this month)
            </p>
            <p className="text-xs text-fg-muted">
              {monthlySyncCount} of {monthlySyncTarget} sync{monthlySyncTarget === 1 ? '' : 's'}{' '}
              completed · {daysLeftInMonth} day{daysLeftInMonth === 1 ? '' : 's'} remaining in
              month.
            </p>
          </div>
        </div>
        {onChangeMonthlySyncTarget ? (
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="monthly-sync-target" className="whitespace-nowrap text-fg-muted">
              Syncs / month
            </label>
            <input
              id="monthly-sync-target"
              type="number"
              min={1}
              max={31}
              disabled={disabled}
              value={monthlySyncTarget}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (Number.isInteger(val) && val >= 1 && val <= 31) {
                  onChangeMonthlySyncTarget(val);
                }
              }}
              className="h-9 w-16 rounded-lg border border-line bg-surface px-2 text-center text-xs font-medium text-fg tabular-nums focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none"
            />
          </div>
        ) : null}
      </div>

      <div className="border-border/80 bg-surface-muted/30 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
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
            'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
            autoDailySync ? 'bg-accent' : 'border-border-strong border bg-surface-elevated',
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
