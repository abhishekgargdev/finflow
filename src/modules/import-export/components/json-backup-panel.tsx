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
import { jsonBackupEnvelopeSchema, type JsonBackupEnvelope } from '../schema';

export function JsonBackupPanel() {
  const { toast } = useToast();
  const exportMutation = useExportDataMutation();
  const restoreMutation = useRestoreBackupMutation();

  const [parsedBackup, setParsedBackup] = useState<{
    fileName: string;
    envelope: JsonBackupEnvelope;
  } | null>(null);
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleJsonFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (file.size > IMPORT_LIMITS.MAX_JSON_BACKUP_BYTES) {
      toast({
        title: 'Backup file too large',
        description: 'JSON backup files must be 10 MB or smaller.',
        variant: 'error',
      });
      return;
    }

    try {
      const rawText = await file.text();
      const rawJson: unknown = JSON.parse(rawText);
      const parsed = jsonBackupEnvelopeSchema.safeParse(rawJson);
      if (!parsed.success) {
        toast({
          title: 'Invalid FinFlow backup file',
          description: parsed.error.issues[0]?.message ?? 'Schema mismatch',
          variant: 'error',
        });
        return;
      }
      setParsedBackup({ fileName: file.name, envelope: parsed.data });
      toast({
        title: 'Backup verified',
        description: `${file.name} is ready to restore.`,
        variant: 'success',
      });
    } catch {
      toast({
        title: 'Invalid JSON file',
        description: 'Ensure you selected an unmodified FinFlow .json backup.',
        variant: 'error',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!parsedBackup) return;
    await restoreMutation.mutateAsync({
      fileName: parsedBackup.fileName,
      mode,
      backup: parsedBackup.envelope,
    });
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
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
          <ul className="text-xs text-fg-muted space-y-1.5 list-disc pl-4">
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
            Upload a previously exported FinFlow JSON backup to restore records inside a single
            atomic transaction. Every restore is recorded in Import History and can be undone.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <FileDropzone
            accept=".json,application/json"
            maxSizeMb={10}
            disabled={restoreMutation.isPending}
            onFilesSelected={handleJsonFile}
            helperText="Drop a FinFlow .json backup file (max 10 MB)"
          />

          {parsedBackup ? (
            <div className="space-y-4 rounded-xl border border-line bg-surface-subtle/60 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-fg truncate">{parsedBackup.fileName}</span>
                <span className="text-fg-muted tabular-nums shrink-0">
                  v{parsedBackup.envelope.schemaVersion} ·{' '}
                  {parsedBackup.envelope.exportedAt.slice(0, 10)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                      'text-left rounded-xl border p-3 transition-colors cursor-pointer',
                      mode === value
                        ? 'border-accent bg-accent-soft/20'
                        : 'border-line bg-surface hover:border-fg-muted/40',
                    )}
                  >
                    <p className="text-xs font-semibold text-fg">{title}</p>
                    <p className="text-[11px] text-fg-muted mt-1">{desc}</p>
                  </button>
                ))}
              </div>

              {mode === 'replace' ? (
                <div className="flex items-start gap-2 text-xs text-warning">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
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
