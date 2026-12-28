'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Unlink,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorState } from '@/components/common/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  GOOGLE_SHEETS_SPREADSHEET_TITLE,
  GOOGLE_SHEETS_TAB_NAMES,
  type GoogleConnectionStatus,
  type GoogleSheetsSyncModule,
} from '@/constants/google-sheets';
import {
  useConnectGoogleSheetsMutation,
  useDisconnectGoogleSheetsMutation,
  useGoogleSheetsStatusQuery,
  useSyncGoogleSheetsMutation,
  useUpdateGooglePreferencesMutation,
} from '../hooks';
import type { GoogleBalanceCheckSummaryDTO } from '../schema';
import { GoogleSheetsDataDisclosure } from './google-sheets-data-disclosure';
import { GoogleSheetsModuleSelector } from './google-sheets-module-selector';
import { GoogleSignInSheetsButton } from './google-sign-in-sheets-button';

function getSafeGoogleSheetUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' && parsed.hostname === 'docs.google.com') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function getStatusBadge(status: GoogleConnectionStatus): {
  label: string;
  variant: 'gain' | 'loss' | 'warning' | 'accent' | 'neutral';
} {
  switch (status) {
    case 'connected':
      return { label: 'Connected', variant: 'gain' };
    case 'syncing':
      return { label: 'Syncing...', variant: 'accent' };
    case 'token_expired':
      return { label: 'Reconnect required', variant: 'warning' };
    case 'error':
      return { label: 'Sync error', variant: 'loss' };
    default:
      return { label: 'Not connected', variant: 'neutral' };
  }
}

function formatLastSynced(iso: string | null): string {
  if (!iso) return 'Never synced yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Never synced yet';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function GoogleSheetsConnectionCard() {
  const prefersReducedMotion = useReducedMotion();
  const statusQuery = useGoogleSheetsStatusQuery();
  const connectMutation = useConnectGoogleSheetsMutation();
  const syncMutation = useSyncGoogleSheetsMutation();
  const disconnectMutation = useDisconnectGoogleSheetsMutation();
  const prefsMutation = useUpdateGooglePreferencesMutation();

  const [syncConfirmOpen, setSyncConfirmOpen] = useState(false);
  const [disconnectConfirmOpen, setDisconnectConfirmOpen] = useState(false);
  const [reconcileBalances, setReconcileBalances] = useState(true);
  const [lastBalanceCheck, setLastBalanceCheck] = useState<GoogleBalanceCheckSummaryDTO | null>(
    null,
  );

  if (statusQuery.isLoading) {
    return (
      <Card className="space-y-5 p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3.5 w-72 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </Card>
    );
  }

  if (statusQuery.isError || !statusQuery.data) {
    return (
      <Card className="p-6">
        <ErrorState
          title="Could not load Google Sheets status"
          message={
            statusQuery.error instanceof Error
              ? statusQuery.error.message
              : 'Unable to reach the Google Sheets status endpoint.'
          }
          onRetry={() => void statusQuery.refetch()}
        />
      </Card>
    );
  }

  const data = statusQuery.data;
  const badge = getStatusBadge(syncMutation.isPending ? 'syncing' : data.status);
  const safeSheetUrl = getSafeGoogleSheetUrl(data.spreadsheetUrl);
  const isBusy =
    connectMutation.isPending || syncMutation.isPending || disconnectMutation.isPending;

  const preferredConnectMode: 'oauth_offline' | 'workspace_popup' = data.oauthServerConfigured
    ? 'oauth_offline'
    : 'workspace_popup';

  const handleToggleModule = (moduleId: GoogleSheetsSyncModule) => {
    const exists = data.selectedModules.includes(moduleId);
    const next = exists
      ? data.selectedModules.filter((m) => m !== moduleId)
      : [...data.selectedModules, moduleId];
    if (next.length === 0) return;
    prefsMutation.mutate({ selectedModules: next });
  };

  const handleConfirmSync = () => {
    setSyncConfirmOpen(false);
    syncMutation.mutate(
      {
        modules: data.selectedModules,
        reconcileBalances,
        hasOfflineRefreshToken: data.hasOfflineRefreshToken,
        workspacePopupAvailable: data.workspacePopupAvailable,
      },
      {
        onSuccess: (result) => {
          setLastBalanceCheck(result.balanceCheck ?? null);
        },
      },
    );
  };

  const handleConfirmDisconnect = () => {
    disconnectMutation.mutate(undefined, {
      onSettled: () => setDisconnectConfirmOpen(false),
    });
  };

  const selectedTabNames = data.selectedModules.map((m) => GOOGLE_SHEETS_TAB_NAMES[m]).join(', ');

  return (
    <>
      <Card className="space-y-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gain-soft text-gain">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-fg">Google Sheets Sync</h2>
                <Badge variant={badge.variant}>{badge.label}</Badge>
              </div>
              <p className="mt-1 text-sm text-fg-muted">
                Sync your entire FinFlow workspace into one formatted Google Spreadsheet (
                {GOOGLE_SHEETS_SPREADSHEET_TITLE}) with live Summary formulas and a chart.
              </p>
            </div>
          </div>

          {data.connected && safeSheetUrl ? (
            <a
              href={safeSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="border-border-strong inline-flex min-h-[44px] items-center gap-2 rounded-xl border bg-surface-elevated px-3.5 py-2 text-sm font-medium text-fg transition hover:border-accent/60 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            >
              <span>Open Google Sheet</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : null}
        </div>

        {(data.status === 'token_expired' || data.status === 'error') && data.lastError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-loss/40 bg-loss-soft/50 p-4"
          >
            <div className="flex items-start gap-2.5 text-sm text-fg">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-loss" aria-hidden="true" />
              <div>
                <p className="font-medium">
                  {data.status === 'token_expired'
                    ? 'Google authorization expired or revoked'
                    : 'Last sync encountered an issue'}
                </p>
                <p className="mt-0.5 text-xs text-fg-muted">{data.lastError}</p>
              </div>
            </div>
            {data.status === 'token_expired' ? (
              <GoogleSignInSheetsButton
                label="Reconnect Google"
                loading={connectMutation.isPending}
                onClick={() => connectMutation.mutate(preferredConnectMode)}
              />
            ) : null}
          </div>
        ) : null}

        {data.connected ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="border-border bg-surface-muted/40 rounded-xl border p-3.5">
              <p className="text-xs text-fg-muted">Connected Account</p>
              <p className="mt-1 flex items-center gap-1.5 truncate text-sm font-medium text-fg">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-gain" aria-hidden="true" />
                <span className="truncate">{data.email ?? 'Google Account'}</span>
              </p>
            </div>
            <div className="border-border bg-surface-muted/40 rounded-xl border p-3.5">
              <p className="text-xs text-fg-muted">Last Synced</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-fg">
                <Clock className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>{formatLastSynced(data.lastSyncedAt)}</span>
              </p>
            </div>
            <div className="border-border bg-surface-muted/40 rounded-xl border p-3.5">
              <p className="text-xs text-fg-muted">Last Sync Volume</p>
              <p className="mt-1 text-sm font-medium text-fg">
                {data.lastSyncSummary
                  ? `${data.lastSyncSummary.rowsWritten.toLocaleString()} rows · ${data.lastSyncSummary.tabsSynced.length} tabs`
                  : 'Ready for first sync'}
              </p>
            </div>
          </div>
        ) : null}

        {syncMutation.isPending ? (
          <div className="space-y-2.5 rounded-xl border border-accent/40 bg-accent-soft/30 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-fg">
              <span className="flex items-center gap-2">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
                Syncing selected modules in 5,000-row batches &amp; updating Summary chart...
              </span>
              <span className="text-fg-muted">In progress</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-elevated">
              <motion.div
                className="h-full w-1/2 rounded-full bg-accent"
                initial={{ x: '-100%' }}
                animate={prefersReducedMotion ? { x: '0%', width: '100%' } : { x: '200%' }}
                transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
              />
            </div>
          </div>
        ) : null}

        {data.connected ? (
          <div className="space-y-4">
            <GoogleSheetsModuleSelector
              selectedModules={data.selectedModules}
              autoDailySync={data.autoDailySync}
              hasOfflineRefreshToken={data.hasOfflineRefreshToken}
              monthlySyncTarget={data.monthlySyncTarget}
              monthlySyncCount={data.monthlySyncCount}
              monthlySyncRemaining={data.monthlySyncRemaining}
              daysLeftInMonth={data.daysLeftInMonth}
              disabled={isBusy}
              onToggleModule={handleToggleModule}
              onToggleAutoDailySync={(enabled) => prefsMutation.mutate({ autoDailySync: enabled })}
              onChangeMonthlySyncTarget={(target) =>
                prefsMutation.mutate({ monthlySyncTarget: target })
              }
            />

            <label
              htmlFor="google-sheets-reconcile-balances"
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-surface-subtle/60 p-3.5 text-xs"
            >
              <input
                id="google-sheets-reconcile-balances"
                type="checkbox"
                checked={reconcileBalances}
                onChange={(e) => setReconcileBalances(e.target.checked)}
                disabled={isBusy}
                className="mt-0.5 shrink-0 rounded border-line accent-accent"
              />
              <span className="space-y-0.5">
                <span className="block font-semibold text-fg">
                  Confirm &amp; auto-reconcile account balances before syncing
                </span>
                <span className="block text-fg-muted">
                  Reads existing balances from your Google Sheet <code>Accounts</code> /{' '}
                  <code>Bank Accounts</code> tab and compares them with FinFlow. If any balance does
                  not match, FinFlow automatically adds a reconciling Income or Expense entry (or
                  creates the missing account) so everything matches exactly.
                </span>
              </span>
            </label>
          </div>
        ) : null}

        {lastBalanceCheck ? (
          <div className="space-y-3 rounded-xl border border-line bg-surface-subtle/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-gain" aria-hidden="true" />
                <p className="text-xs font-semibold text-fg">Balance Confirmation Summary</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <Badge variant="gain">{lastBalanceCheck.matchedCount} matched</Badge>
                {lastBalanceCheck.adjustmentsAdded > 0 ? (
                  <Badge variant="warning">{lastBalanceCheck.adjustmentsAdded} auto-adjusted</Badge>
                ) : null}
                {lastBalanceCheck.accountsCreated > 0 ? (
                  <Badge variant="accent">
                    {lastBalanceCheck.accountsCreated} account
                    {lastBalanceCheck.accountsCreated === 1 ? '' : 's'} created
                  </Badge>
                ) : null}
              </div>
            </div>

            {lastBalanceCheck.items.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-line bg-surface-subtle">
                    <tr>
                      <th className="px-3 py-2 font-medium text-fg-muted">Account</th>
                      <th className="px-3 py-2 text-right font-medium text-fg-muted">Sheet</th>
                      <th className="px-3 py-2 text-right font-medium text-fg-muted">Ledger</th>
                      <th className="px-3 py-2 text-right font-medium text-fg-muted">Final</th>
                      <th className="px-3 py-2 font-medium text-fg-muted">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {lastBalanceCheck.items.map((item) => (
                      <tr key={item.accountId}>
                        <td className="px-3 py-2 font-medium whitespace-nowrap text-fg">
                          {item.accountName}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap text-fg-secondary tabular-nums">
                          {item.sheetBalance !== null
                            ? `${item.currency} ${item.sheetBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap text-fg-secondary tabular-nums">
                          {item.currency}{' '}
                          {item.ledgerBalance.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="px-3 py-2 text-right font-medium whitespace-nowrap text-fg tabular-nums">
                          {item.currency}{' '}
                          {item.finalBalance.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {item.action === 'add_income' ? (
                            <span className="font-medium text-gain tabular-nums">
                              + Income ({item.currency}{' '}
                              {Math.abs(item.delta).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                              )
                            </span>
                          ) : item.action === 'add_expense' ? (
                            <span className="font-medium text-loss tabular-nums">
                              + Expense ({item.currency}{' '}
                              {Math.abs(item.delta).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                              )
                            </span>
                          ) : item.action === 'create_account' ? (
                            <span className="font-medium text-accent">Created from sheet</span>
                          ) : (
                            <span className="text-fg-muted">Matched</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {data.connected ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                loading={syncMutation.isPending}
                disabled={isBusy}
                onClick={() => setSyncConfirmOpen(true)}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Sync now
              </Button>
              <Button
                variant="danger"
                disabled={isBusy}
                onClick={() => setDisconnectConfirmOpen(true)}
              >
                <Unlink className="h-4 w-4" aria-hidden="true" />
                Disconnect
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <GoogleSignInSheetsButton
                label="Connect Google Sheets"
                loading={connectMutation.isPending}
                disabled={!data.oauthServerConfigured && !data.workspacePopupAvailable}
                onClick={() => connectMutation.mutate(preferredConnectMode)}
              />
              {data.oauthServerConfigured && data.workspacePopupAvailable ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => connectMutation.mutate('workspace_popup')}
                >
                  Quick preview connect
                </Button>
              ) : null}
            </div>
          )}

          {!data.oauthServerConfigured && !data.workspacePopupAvailable ? (
            <p className="text-xs text-fg-muted">
              Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and ENCRYPTION_KEY to enable Google Sheets
              sync.
            </p>
          ) : null}
        </div>

        <GoogleSheetsDataDisclosure />
      </Card>

      <ConfirmDialog
        open={syncConfirmOpen}
        onClose={() => setSyncConfirmOpen(false)}
        onConfirm={handleConfirmSync}
        variant="primary"
        loading={syncMutation.isPending}
        title={
          data.spreadsheetId
            ? `Overwrite ${data.selectedModules.length} tab(s) in "${GOOGLE_SHEETS_SPREADSHEET_TITLE}"?`
            : `Create and sync "${GOOGLE_SHEETS_SPREADSHEET_TITLE}" in Google Sheets?`
        }
        description={
          data.spreadsheetId
            ? `${reconcileBalances ? 'FinFlow will first confirm your account balances against the Google Sheet and auto-add adjustment Income/Expense entries if any balance does not match. ' : ''}Then it will clear and update ${selectedTabNames} (plus the Summary tab & chart) so there are no duplicate rows. Continue?`
            : `This will create a new "${GOOGLE_SHEETS_SPREADSHEET_TITLE}" spreadsheet in your Google Drive${reconcileBalances ? ', verify your account balances against the ledger,' : ''} and write ${selectedTabNames} plus a Summary tab with formulas and a chart. Continue?`
        }
        confirmLabel="Sync to Google Sheets"
      />

      <ConfirmDialog
        open={disconnectConfirmOpen}
        onClose={() => setDisconnectConfirmOpen(false)}
        onConfirm={handleConfirmDisconnect}
        variant="danger"
        loading={disconnectMutation.isPending}
        title="Disconnect Google Sheets?"
        description='FinFlow will revoke its saved access token and pause automatic daily syncs. Your existing "FinFlow Data" spreadsheet will remain untouched in your Google Drive.'
        confirmLabel="Disconnect"
      />
    </>
  );
}
