'use client';

import { useQueryClient } from '@tanstack/react-query';
import { DatabaseBackup, Download, ShieldAlert, Upload } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { FileDropzone } from '@/components/common/file-dropzone';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { IMPORT_LIMITS, type RestoreMode } from '@/constants/import-export';
import { cn } from '@/lib/utils';
import { useExportDataMutation, useRestoreBackupMutation } from '../hooks';
import { normalizeFlexibleJsonToBackupEnvelope } from '../json';
import type { JsonBackupEnvelope } from '../schema';

export function JsonBackupPanel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const exportMutation = useExportDataMutation();
  const restoreMutation = useRestoreBackupMutation({ silent: true });

  const [parsedBackup, setParsedBackup] = useState<{
    fileName: string;
    envelope: JsonBackupEnvelope;
    unitMode: 'minor' | 'major';
  } | null>(null);
  const [lastWarnings, setLastWarnings] = useState<string[]>([]);
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{
    label: string;
    completedChunks: number;
    totalChunks: number;
  } | null>(null);

  const handleJsonFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (file.size > IMPORT_LIMITS.MAX_JSON_BACKUP_BYTES) {
      toast({
        title: 'JSON file too large',
        description: 'JSON files must be 10 MB or smaller.',
        variant: 'error',
      });
      return;
    }

    try {
      const rawText = (await file.text()).replace(/^\uFEFF/, '');
      const rawJson: unknown = JSON.parse(rawText);
      const normalized = normalizeFlexibleJsonToBackupEnvelope(rawJson, 'expenses');
      setParsedBackup({
        fileName: file.name,
        envelope: normalized.envelope,
        unitMode: normalized.unitMode,
      });
      setLastWarnings([]);
      toast({
        title: 'JSON file verified',
        description: `${file.name} is ready to import (${normalized.unitMode}-unit values detected).`,
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Invalid JSON file',
        description:
          error instanceof Error
            ? error.message
            : 'Ensure you selected a valid FinFlow or module .json file.',
        variant: 'error',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!parsedBackup) return;
    const { envelope, fileName, unitMode } = parsedBackup;
    const hasFullAccountsSnapshot = envelope.data.accounts.length > 0;
    const CHUNK_SIZE = 150;

    // Build client-side ID -> Name / natural-key maps so cross-batch foreign keys
    // always resolve cleanly to the exact created/existing records across separate HTTP requests.
    const accountNameByOldId = new Map<string, string>();
    for (const acc of envelope.data.accounts) {
      const id = typeof acc.id === 'string' ? acc.id : '';
      const name = typeof acc.name === 'string' ? acc.name.trim() : '';
      if (id && name) accountNameByOldId.set(id, name);
    }
    const categoryNameByOldId = new Map<string, string>();
    for (const cat of envelope.data.categories) {
      const id = typeof cat.id === 'string' ? cat.id : '';
      const name = typeof cat.name === 'string' ? cat.name.trim() : '';
      if (id && name) categoryNameByOldId.set(id, name);
    }
    const billNameByOldId = new Map<string, string>();
    for (const bill of envelope.data.bills ?? []) {
      const id = typeof bill.id === 'string' ? bill.id : '';
      const name = typeof bill.name === 'string' ? bill.name.trim() : '';
      if (id && name) billNameByOldId.set(id, name);
    }
    const loanHintByOldId = new Map<
      string,
      { counterpartyName: string; direction?: string; startDate?: string }
    >();
    for (const loan of envelope.data.loans) {
      const id = typeof loan.id === 'string' ? loan.id : '';
      const cp =
        loan.counterparty && typeof loan.counterparty === 'object'
          ? (loan.counterparty as Record<string, unknown>)
          : null;
      const cpName =
        typeof cp?.name === 'string'
          ? cp.name.trim()
          : typeof loan.counterpartyName === 'string'
            ? loan.counterpartyName.trim()
            : '';
      if (id && cpName) {
        loanHintByOldId.set(id, {
          counterpartyName: cpName,
          direction: typeof loan.direction === 'string' ? loan.direction : undefined,
          startDate: typeof loan.startDate === 'string' ? loan.startDate : undefined,
        });
      }
    }
    const holdingHintByOldId = new Map<string, { symbol: string; assetType?: string }>();
    for (const holding of envelope.data.holdings) {
      const id = typeof holding.id === 'string' ? holding.id : '';
      const symbol = typeof holding.symbol === 'string' ? holding.symbol.trim().toUpperCase() : '';
      if (id && symbol) {
        holdingHintByOldId.set(id, {
          symbol,
          assetType: typeof holding.assetType === 'string' ? holding.assetType : undefined,
        });
      }
    }

    const enrichForeignKeyNames = (
      key: keyof JsonBackupEnvelope['data'],
      row: Record<string, unknown>,
    ): Record<string, unknown> => {
      const next = { ...row };
      if (typeof row.accountId === 'string' && !next.account) {
        const mapped = accountNameByOldId.get(row.accountId);
        if (mapped) {
          next.account = mapped;
          delete next.accountId;
        }
      }
      if (typeof row.fromAccountId === 'string' && !next.fromAccount) {
        const mapped = accountNameByOldId.get(row.fromAccountId);
        if (mapped) {
          next.fromAccount = mapped;
          delete next.fromAccountId;
        }
      }
      if (typeof row.toAccountId === 'string' && !next.toAccount) {
        const mapped = accountNameByOldId.get(row.toAccountId);
        if (mapped) {
          next.toAccount = mapped;
          delete next.toAccountId;
        }
      }
      if (typeof row.linkedAccountId === 'string' && !next.linkedAccount) {
        const mapped = accountNameByOldId.get(row.linkedAccountId);
        if (mapped) {
          next.linkedAccount = mapped;
          delete next.linkedAccountId;
        }
      }
      if (typeof row.categoryId === 'string' && !next.category) {
        const mapped = categoryNameByOldId.get(row.categoryId);
        if (mapped) {
          next.category = mapped;
          delete next.categoryId;
        }
      }
      if (typeof row.subCategoryId === 'string' && !next.subCategory) {
        const mapped = categoryNameByOldId.get(row.subCategoryId);
        if (mapped) {
          next.subCategory = mapped;
          delete next.subCategoryId;
        }
      }
      if (typeof row.parentId === 'string' && !next.parentCategory) {
        const mapped = categoryNameByOldId.get(row.parentId);
        if (mapped) {
          next.parentCategory = mapped;
          delete next.parentId;
        }
      }
      if (key === 'billPayments' && typeof row.billId === 'string' && !next._billName) {
        const mapped = billNameByOldId.get(row.billId);
        if (mapped) next._billName = mapped;
      }
      if (
        (key === 'loanPayments' || key === 'liabilities') &&
        typeof (row.loanId ?? row.linkedLoanId) === 'string' &&
        !next._loanCounterpartyName
      ) {
        const refId = String(row.loanId ?? row.linkedLoanId);
        const hint = loanHintByOldId.get(refId);
        if (hint) {
          next._loanCounterpartyName = hint.counterpartyName;
          if (hint.direction) next._loanDirection = hint.direction;
          if (hint.startDate) next._loanStartDate = hint.startDate;
        }
      }
      if (
        key === 'investmentTransactions' &&
        typeof row.holdingId === 'string' &&
        !next._holdingSymbol
      ) {
        const hint = holdingHintByOldId.get(row.holdingId);
        if (hint) {
          next._holdingSymbol = hint.symbol;
          if (hint.assetType) next._holdingAssetType = hint.assetType;
        }
      }
      if (key === 'holdings' && row.sip && typeof row.sip === 'object' && !Array.isArray(row.sip)) {
        const sip = { ...(row.sip as Record<string, unknown>) };
        if (typeof sip.autoPostAccountId === 'string' && !sip.autoPostAccount) {
          const mapped = accountNameByOldId.get(sip.autoPostAccountId);
          if (mapped) {
            sip.autoPostAccount = mapped;
            delete sip.autoPostAccountId;
          }
        }
        next.sip = sip;
      }
      return next;
    };

    // Process modules in strict foreign-key dependency order so requests never time out
    const orderedKeys: Array<keyof JsonBackupEnvelope['data']> = [
      'accounts',
      'categories',
      'tags',
      'transfers',
      'balanceAdjustments',
      'budgets',
      'income',
      'expenses',
      'bills',
      'billPayments',
      'loans',
      'loanPayments',
      'holdings',
      'investmentTransactions',
      'watchlist',
      'assets',
      'liabilities',
      'netWorthSnapshots',
      'goals',
    ];

    const tasks: Array<{
      key: keyof JsonBackupEnvelope['data'];
      rows: Array<Record<string, unknown>>;
      batchNum: number;
      batchTotal: number;
    }> = [];

    for (const key of orderedKeys) {
      const list = (envelope.data[key] ?? []).map((row) => enrichForeignKeyNames(key, row));
      if (list.length === 0) continue;
      const totalForKey = Math.ceil(list.length / CHUNK_SIZE);
      for (let i = 0; i < totalForKey; i += 1) {
        tasks.push({
          key,
          rows: list.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
          batchNum: i + 1,
          batchTotal: totalForKey,
        });
      }
    }

    const totalChunks = Math.max(1, tasks.length);
    const warnings: string[] = [];
    let totalImported = 0;
    let totalSkipped = 0;

    try {
      for (let idx = 0; idx < tasks.length; idx += 1) {
        const task = tasks[idx];
        setRestoreProgress({
          label: `${task.key} (batch ${task.batchNum}/${task.batchTotal})`,
          completedChunks: idx,
          totalChunks,
        });

        const chunkData: JsonBackupEnvelope['data'] = {
          accounts: [],
          transfers: [],
          balanceAdjustments: [],
          categories: [],
          tags: [],
          income: [],
          expenses: [],
          budgets: [],
          bills: [],
          billPayments: [],
          loans: [],
          loanPayments: [],
          holdings: [],
          investmentTransactions: [],
          watchlist: [],
          assets: [],
          liabilities: [],
          netWorthSnapshots: [],
          goals: [],
          [task.key]: task.rows,
        };

        const res = await restoreMutation.mutateAsync({
          fileName,
          // Only apply 'replace' on the very first chunk so subsequent batches never wipe earlier data
          mode: idx === 0 ? mode : 'merge',
          unitMode,
          applyBalanceDeltas: !hasFullAccountsSnapshot,
          backup: {
            ...envelope,
            data: chunkData,
          },
        });

        totalImported +=
          res.counts.accounts +
          res.counts.transfers +
          res.counts.balanceAdjustments +
          res.counts.categories +
          res.counts.tags +
          res.counts.income +
          res.counts.expenses +
          res.counts.budgets +
          res.counts.bills +
          res.counts.billPayments +
          res.counts.loans +
          res.counts.loanPayments +
          res.counts.holdings +
          res.counts.investmentTransactions +
          res.counts.watchlist +
          res.counts.assets +
          res.counts.liabilities +
          res.counts.netWorthSnapshots +
          res.counts.goals;
        totalSkipped += res.counts.skipped;
        if (res.warnings?.length) warnings.push(...res.warnings);

        setRestoreProgress({
          label: `${task.key} (batch ${task.batchNum}/${task.batchTotal})`,
          completedChunks: idx + 1,
          totalChunks,
        });
      }

      setLastWarnings(warnings.slice(0, 25));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['import-export'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['categories'] }),
        queryClient.invalidateQueries({ queryKey: ['income'] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['budgets'] }),
        queryClient.invalidateQueries({ queryKey: ['loans'] }),
        queryClient.invalidateQueries({ queryKey: ['investments'] }),
        queryClient.invalidateQueries({ queryKey: ['bills'] }),
        queryClient.invalidateQueries({ queryKey: ['net-worth'] }),
        queryClient.invalidateQueries({ queryKey: ['advisor'] }),
      ]);
      toast({
        title: 'Backup restored',
        description: `${totalImported} records restored across ${totalChunks} batch${totalChunks === 1 ? '' : 'es'}${totalSkipped > 0 ? ` · ${totalSkipped} skipped` : ''}.`,
        variant: warnings.length > 0 ? 'warning' : 'success',
      });
      setConfirmOpen(false);
      setParsedBackup(null);
    } catch (error) {
      toast({
        title: 'Batched restore stopped',
        description:
          error instanceof Error
            ? error.message
            : 'A restore batch failed. Already-committed batches are saved in Import History.',
        variant: 'error',
      });
    } finally {
      setRestoreProgress(null);
    }
  };

  const counts = parsedBackup?.envelope.data
    ? [
        ['Accounts', parsedBackup.envelope.data.accounts.length],
        ['Transfers', parsedBackup.envelope.data.transfers.length],
        ['Balance Adj.', parsedBackup.envelope.data.balanceAdjustments.length],
        ['Categories', parsedBackup.envelope.data.categories.length],
        ['Tags', parsedBackup.envelope.data.tags.length],
        ['Income', parsedBackup.envelope.data.income.length],
        ['Expenses', parsedBackup.envelope.data.expenses.length],
        ['Budgets', parsedBackup.envelope.data.budgets.length],
        ['Bills', parsedBackup.envelope.data.bills.length],
        ['Bill Payments', parsedBackup.envelope.data.billPayments.length],
        ['Loans', parsedBackup.envelope.data.loans.length],
        ['Loan Payments', parsedBackup.envelope.data.loanPayments.length],
        ['Investments', parsedBackup.envelope.data.holdings.length],
        ['Inv. Txns', parsedBackup.envelope.data.investmentTransactions.length],
        ['Watchlist', parsedBackup.envelope.data.watchlist.length],
        ['Assets', parsedBackup.envelope.data.assets.length],
        ['Liabilities', parsedBackup.envelope.data.liabilities.length],
        ['Snapshots', parsedBackup.envelope.data.netWorthSnapshots.length],
        ['Goals', parsedBackup.envelope.data.goals.length],
      ]
    : [];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex-col items-stretch gap-1">
          <CardTitle className="flex items-center gap-2">
            <DatabaseBackup className="h-5 w-5 text-accent" aria-hidden="true" />
            Download Full JSON Backup
          </CardTitle>
          <CardDescription>
            Export a complete, portable snapshot of your workspace (accounts, transfers, balance
            adjustments, categories, tags, income, expenses, budgets, bills & payments, loans &
            payments, investments, transactions & watchlist, assets, liabilities, net worth
            snapshots, and goals) in versioned JSON format.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="list-disc space-y-1.5 pl-4 text-xs text-fg-muted">
            <li>Preserves exact integer minor-unit amounts and UTC timestamps.</li>
            <li>Scoped exclusively to your account; excludes passwords and auth tokens.</li>
            <li>Can be restored later in Merge or Replace mode.</li>
          </ul>
          <Button
            loading={exportMutation.isPending}
            onClick={() => exportMutation.mutate({ type: 'backup', format: 'json' })}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download JSON Backup
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-col items-stretch gap-1">
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-accent" aria-hidden="true" />
            Restore from JSON Backup
          </CardTitle>
          <CardDescription>
            Upload a FinFlow full backup, multi-module JSON bundle, or single-module JSON export.
            Missing accounts/categories are auto-created and malformed rows are safely skipped.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <FileDropzone
            accept=".json,application/json"
            maxSizeMb={10}
            disabled={restoreMutation.isPending}
            onFilesSelected={handleJsonFile}
            helperText="Drop any FinFlow backup, multi-module bundle, or single-module .json file (max 10 MB)"
          />

          {lastWarnings.length > 0 ? (
            <div className="space-y-1.5 rounded-xl border border-warning/40 bg-warning-soft/15 p-3.5">
              <p className="text-xs font-semibold text-warning">
                Completed with {lastWarnings.length} skipped row notice
                {lastWarnings.length === 1 ? '' : 's'}
              </p>
              <ul className="max-h-28 list-disc space-y-0.5 overflow-y-auto pl-4 text-[11px] text-fg-muted">
                {lastWarnings.map((w, idx) => (
                  <li key={`${idx}-${w.slice(0, 20)}`}>{w}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {parsedBackup ? (
            <div className="space-y-4 rounded-xl border border-line bg-surface-subtle/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-fg">{parsedBackup.fileName}</span>
                <span className="shrink-0 text-fg-muted tabular-nums">
                  {parsedBackup.unitMode} units · v{parsedBackup.envelope.schemaVersion} ·{' '}
                  {parsedBackup.envelope.exportedAt.slice(0, 10)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {counts.map(([label, count]) => (
                  <div
                    key={String(label)}
                    className="rounded-lg border border-line bg-surface px-2.5 py-2"
                  >
                    <p className="text-[11px] text-fg-muted">{label}</p>
                    <p className="text-sm font-semibold text-fg tabular-nums">{count}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    [
                      'merge',
                      'Merge (Safe)',
                      'Keep existing records and add items from the backup.',
                    ],
                    [
                      'replace',
                      'Replace workspace',
                      'Soft-delete current records before restoring backup.',
                    ],
                  ] as const
                ).map(([value, title, desc]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setMode(value)}
                    className={cn(
                      'cursor-pointer rounded-xl border p-3 text-left transition-colors',
                      mode === value
                        ? 'border-accent bg-accent-soft/20'
                        : 'border-line bg-surface hover:border-fg-muted/40',
                    )}
                  >
                    <p className="text-xs font-semibold text-fg">{title}</p>
                    <p className="mt-1 text-[11px] text-fg-muted">{desc}</p>
                  </button>
                ))}
              </div>

              {mode === 'replace' ? (
                <div className="flex items-start gap-2 text-xs text-warning">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Replace mode soft-deletes your current records before restoring. You can still
                    undo the restored batch later from Import History.
                  </span>
                </div>
              ) : null}

              {restoreProgress ? (
                <div className="space-y-2 rounded-xl border border-line bg-surface p-3.5">
                  <div className="flex items-center justify-between text-xs font-medium text-fg">
                    <span>Restoring {restoreProgress.label}...</span>
                    <span className="text-fg-muted tabular-nums">
                      {restoreProgress.completedChunks} / {restoreProgress.totalChunks}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className="h-full rounded-full bg-accent transition-all duration-300"
                      style={{
                        width: `${Math.max(
                          4,
                          Math.round(
                            (restoreProgress.completedChunks /
                              Math.max(1, restoreProgress.totalChunks)) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={Boolean(restoreProgress)}
                  onClick={() => setParsedBackup(null)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  loading={Boolean(restoreProgress)}
                  variant={mode === 'replace' ? 'danger' : 'primary'}
                  onClick={() => setConfirmOpen(true)}
                >
                  Restore backup ({mode})
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmRestore}
        loading={restoreMutation.isPending}
        variant={mode === 'replace' ? 'danger' : 'primary'}
        title={mode === 'replace' ? 'Replace workspace data?' : 'Restore backup in merge mode?'}
        description={
          mode === 'replace'
            ? 'Your existing active accounts, categories, transactions, budgets, loans, investments, and goals will be soft-deleted and replaced with this backup snapshot.'
            : 'Records from this backup file will be merged into your workspace inside a single atomic transaction.'
        }
        confirmLabel={mode === 'replace' ? 'Replace & Restore' : 'Restore Backup'}
      />
    </div>
  );
}
