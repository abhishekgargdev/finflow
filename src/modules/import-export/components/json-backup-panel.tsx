'use client';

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
  const exportMutation = useExportDataMutation();
  const restoreMutation = useRestoreBackupMutation();

  const [parsedBackup, setParsedBackup] = useState<{
    fileName: string;
    envelope: JsonBackupEnvelope;
    unitMode: 'minor' | 'major';
  } | null>(null);
  const [lastWarnings, setLastWarnings] = useState<string[]>([]);
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [confirmOpen, setConfirmOpen] = useState(false);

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
    const res = await restoreMutation.mutateAsync({
      fileName: parsedBackup.fileName,
      mode,
      unitMode: parsedBackup.unitMode,
      backup: parsedBackup.envelope,
    });
    setLastWarnings(res.warnings ?? []);
    setConfirmOpen(false);
    setParsedBackup(null);
  };

  const counts = parsedBackup?.envelope.data
    ? [
        ['Accounts', parsedBackup.envelope.data.accounts.length],
        ['Categories', parsedBackup.envelope.data.categories.length],
        ['Income', parsedBackup.envelope.data.income.length],
        ['Expenses', parsedBackup.envelope.data.expenses.length],
        ['Budgets', parsedBackup.envelope.data.budgets.length],
        ['Loans', parsedBackup.envelope.data.loans.length],
        ['Investments', parsedBackup.envelope.data.holdings.length],
        ['Goals', parsedBackup.envelope.data.goals.length],
      ]
    : [];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DatabaseBackup className="h-5 w-5 text-accent" aria-hidden="true" />
            Download Full JSON Backup
          </CardTitle>
          <CardDescription>
            Export a complete, portable snapshot of your workspace (accounts, categories, income,
            expenses, budgets, loans, investments, and goals) in versioned JSON format.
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
        <CardHeader>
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

              <div className="flex items-center justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setParsedBackup(null)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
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
