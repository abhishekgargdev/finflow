'use client';

import {
  ArrowRight,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  History,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { FieldWrapper } from '@/components/common/form-field';
import { StorageUsageCard } from '@/components/media';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ROUTES } from '@/constants/routes';
import { useExportDataMutation } from '@/modules/import-export/hooks';
import { PrivacyDataRightsCard } from '@/modules/privacy/components/privacy-data-rights-card';
import { useDeleteAllDataMutation } from '../hooks';
import type { UserSettingsDTO } from '../schema';

interface DataTabProps {
  settings: UserSettingsDTO;
}

export function DataTab({ settings }: DataTabProps) {
  const [phrase, setPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const exportMutation = useExportDataMutation();
  const deleteAllMutation = useDeleteAllDataMutation();

  const canDelete =
    phrase === 'DELETE ALL DATA' && (!settings.profile.hasPassword || password.length > 0);

  const handleConfirmDeleteAll = () => {
    deleteAllMutation.mutate(
      {
        confirmationPhrase: 'DELETE ALL DATA',
        currentPassword: password || undefined,
      },
      {
        onSuccess: () => {
          setConfirmOpen(false);
          setPhrase('');
          setPassword('');
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <StorageUsageCard />
      <PrivacyDataRightsCard userEmail={settings.profile.email} />

      <Card padding="lg" className="space-y-5">
        <div className="border-b border-line pb-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
            <Download className="h-4 w-4 text-accent" aria-hidden="true" />
            Export Full Workspace Backup
          </h2>
          <p className="mt-0.5 text-xs text-fg-muted">
            Download all your Income, Expenses, Accounts, Categories, Loans, Investments, Groups,
            and Budgets anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button
            type="button"
            variant="secondary"
            leftIcon={<FileSpreadsheet className="h-4 w-4 text-gain" />}
            loading={exportMutation.isPending}
            onClick={() => exportMutation.mutate({ type: 'all', format: 'xlsx' })}
            className="h-auto justify-start px-4 py-3.5"
          >
            <span className="text-left">
              <span className="block text-sm font-semibold text-fg">
                Excel Full Workbook (.xlsx)
              </span>
              <span className="block text-xs font-normal text-fg-muted">
                Styled multi-sheet workbook with totals and summary tab
              </span>
            </span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            leftIcon={<FileJson className="h-4 w-4 text-accent" />}
            loading={exportMutation.isPending}
            onClick={() => exportMutation.mutate({ type: 'backup', format: 'json' })}
            className="h-auto justify-start px-4 py-3.5"
          >
            <span className="text-left">
              <span className="block text-sm font-semibold text-fg">
                Complete JSON Snapshot (.json)
              </span>
              <span className="block text-xs font-normal text-fg-muted">
                Machine-readable archive compatible with one-click restore
              </span>
            </span>
          </Button>
        </div>
      </Card>

      <Card
        padding="lg"
        className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <History className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-fg">Import History & Restore</h2>
            <p className="mt-0.5 text-xs text-fg-muted">
              Review previous spreadsheet imports, download error reports, undo an import batch, or
              restore a JSON backup.
            </p>
          </div>
        </div>
        <Link
          href={ROUTES.IMPORT_EXPORT}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-line bg-surface-subtle/60 px-4 text-sm font-medium text-fg transition-colors hover:border-line-strong"
        >
          Open Import / Export
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </Card>

      <Card padding="lg" className="space-y-4 border-loss/35">
        <div className="flex items-start gap-3 border-b border-line pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-loss-soft text-loss">
            <Database className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-fg">Delete All Financial Data</h2>
            <p className="mt-0.5 text-xs text-fg-muted">
              Soft-deletes all accounts, income, expenses, budgets, loans, investments, and AI
              conversations while keeping your FinFlow login and preferences.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FieldWrapper label="Type DELETE ALL DATA to unlock" htmlFor="data-reset-phrase" required>
            <Input
              id="data-reset-phrase"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder="DELETE ALL DATA"
              className="font-mono"
            />
          </FieldWrapper>

          {settings.profile.hasPassword ? (
            <FieldWrapper label="Current Password" htmlFor="data-reset-password" required>
              <Input
                id="data-reset-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </FieldWrapper>
          ) : null}
        </div>

        <div className="flex justify-end">
          <Button
            type="button"
            variant="danger"
            leftIcon={<Trash2 className="h-4 w-4" />}
            disabled={!canDelete}
            loading={deleteAllMutation.isPending}
            onClick={() => setConfirmOpen(true)}
          >
            Delete all workspace data
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Delete all financial records?"
        description="Export a backup first if you might need these records later. Your account login, security settings, and preferences will remain active."
        confirmLabel="Yes, clear all data"
        variant="danger"
        loading={deleteAllMutation.isPending}
      />
    </div>
  );
}
