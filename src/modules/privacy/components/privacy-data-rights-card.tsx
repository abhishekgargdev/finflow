'use client';

import {
  Archive,
  Clock,
  FileJson,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { TypedConfirmDialog } from '@/components/common/typed-confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import {
  useAccountDeletionStatusQuery,
  useCancelAccountDeletionMutation,
  useConsentsQuery,
  useDownloadPersonalDataZipMutation,
  useRestoreBackupMutation,
  useScheduleAccountDeletionMutation,
} from '@/modules/privacy/hooks';
import type { RestoreBackupPayload } from '@/modules/privacy/schema';

export interface PrivacyDataRightsCardProps {
  userEmail: string;
}

/**
 * Self-service Privacy & Data Rights panel rendered inside Settings -> Data.
 * Provides: ZIP export (JSON + Excel), JSON backup/restore with TypedConfirmDialog,
 * versioned consent history, and 7-day grace-period account deletion scheduling/cancellation.
 */
export function PrivacyDataRightsCard({ userEmail }: PrivacyDataRightsCardProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [pendingBackupPayload, setPendingBackupPayload] = useState<Omit<
    RestoreBackupPayload,
    'confirmPhrase'
  > | null>(null);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const deletionStatus = useAccountDeletionStatusQuery();
  const consentsQuery = useConsentsQuery();

  const exportZipMutation = useDownloadPersonalDataZipMutation();
  const restoreBackupMutation = useRestoreBackupMutation();
  const scheduleDeletionMutation = useScheduleAccountDeletionMutation();
  const cancelDeletionMutation = useCancelAccountDeletionMutation();

  const handleDownloadJsonBackup = async () => {
    setDownloadingBackup(true);
    try {
      const result = await http.downloadBlob(API_ROUTES.PRIVACY_BACKUP, {
        fallbackFilename: 'finflow-backup.json',
      });
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast({
        variant: 'success',
        title: 'JSON backup downloaded',
        description: result.filename,
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Backup download failed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleBackupFileSelected = async (file: File | undefined) => {
    if (!file) return;
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as Omit<RestoreBackupPayload, 'confirmPhrase'>;
      setPendingBackupPayload(parsed);
      setRestoreConfirmOpen(true);
    } catch {
      toast({
        variant: 'error',
        title: 'Invalid backup file',
        description: 'Please choose a valid FinFlow JSON backup snapshot.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const activeDeletion = deletionStatus.data?.pending ? deletionStatus.data : null;

  return (
    <Card padding="lg" className="space-y-6">
      <div className="border-b border-line pb-4">
        <h2 className="text-base font-semibold text-fg flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
          Privacy, Data Rights & Disaster Recovery
        </h2>
        <p className="text-xs text-fg-muted mt-0.5">
          Download a complete ZIP archive (JSON + Excel), restore an app-level JSON backup, review
          recorded policy consents, or schedule account deletion with a 7-day grace period.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Button
          type="button"
          variant="secondary"
          leftIcon={<Archive className="h-4 w-4 text-accent" />}
          loading={exportZipMutation.isPending}
          onClick={() => exportZipMutation.mutate()}
          className="justify-start h-auto py-3 px-4"
        >
          <span className="text-left">
            <span className="block text-sm font-semibold text-fg">Personal Data ZIP</span>
            <span className="block text-xs text-fg-muted font-normal">
              JSON + styled Excel archive
            </span>
          </span>
        </Button>

        <Button
          type="button"
          variant="secondary"
          leftIcon={<FileJson className="h-4 w-4 text-gain" />}
          loading={downloadingBackup}
          onClick={() => void handleDownloadJsonBackup()}
          className="justify-start h-auto py-3 px-4"
        >
          <span className="text-left">
            <span className="block text-sm font-semibold text-fg">JSON Backup Snapshot</span>
            <span className="block text-xs text-fg-muted font-normal">
              Portable workspace snapshot
            </span>
          </span>
        </Button>

        <Button
          type="button"
          variant="secondary"
          leftIcon={<Upload className="h-4 w-4 text-info" />}
          loading={restoreBackupMutation.isPending}
          onClick={() => fileInputRef.current?.click()}
          className="justify-start h-auto py-3 px-4"
        >
          <span className="text-left">
            <span className="block text-sm font-semibold text-fg">Restore JSON Backup</span>
            <span className="block text-xs text-fg-muted font-normal">
              Re-import from snapshot file
            </span>
          </span>
        </Button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void handleBackupFileSelected(e.target.files?.[0])}
        />
      </div>

      {consentsQuery.data && consentsQuery.data.length > 0 ? (
        <div className="rounded-xl border border-line bg-surface-subtle/50 p-4 space-y-2">
          <p className="text-xs font-semibold text-fg">Recorded Policy Consents</p>
          <div className="space-y-1.5">
            {consentsQuery.data.slice(0, 4).map((record) => (
              <div
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-secondary"
              >
                <span className="font-medium capitalize">
                  {record.documentType} (v{record.version})
                </span>
                <span className="tabular-nums text-fg-muted">
                  {record.accepted ? 'Accepted' : 'Essential only'} ·{' '}
                  {new Date(record.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="rounded-xl border border-loss/30 bg-loss-soft/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-fg flex items-center gap-2">
            <Clock className="h-4 w-4 text-loss shrink-0" aria-hidden="true" />
            {activeDeletion
              ? `Account deletion scheduled (${activeDeletion.daysRemaining} day(s) remaining)`
              : '7-Day Grace-Period Account Deletion'}
          </p>
          <p className="text-xs text-fg-muted leading-relaxed">
            {activeDeletion && activeDeletion.scheduledPurgeAt
              ? `Scheduled for permanent purge on ${new Date(activeDeletion.scheduledPurgeAt).toLocaleString()}. You can cancel anytime before the deadline.`
              : 'Schedule permanent account removal with a 7-day safety window and a cancellation link emailed to you.'}
          </p>
        </div>

        {activeDeletion ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            loading={cancelDeletionMutation.isPending}
            onClick={() => cancelDeletionMutation.mutate(undefined)}
            className="shrink-0"
          >
            Cancel deletion
          </Button>
        ) : (
          <Button
            type="button"
            variant="danger"
            size="sm"
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            onClick={() => setDeleteConfirmOpen(true)}
            className="shrink-0"
          >
            Schedule deletion
          </Button>
        )}
      </div>

      <TypedConfirmDialog
        open={restoreConfirmOpen}
        onClose={() => {
          setRestoreConfirmOpen(false);
          setPendingBackupPayload(null);
        }}
        onConfirm={async () => {
          if (!pendingBackupPayload) return;
          await restoreBackupMutation.mutateAsync({
            ...pendingBackupPayload,
            confirmPhrase: 'RESTORE',
          });
          setRestoreConfirmOpen(false);
          setPendingBackupPayload(null);
        }}
        title="Restore workspace from JSON backup?"
        description="Restoring writes records from the selected backup snapshot into your workspace."
        confirmPhrase="RESTORE"
        confirmLabel="Restore backup"
        consequences={[
          'Matching records will be added without modifying your authentication credentials.',
          'Download a fresh backup first if you want a rollback point.',
        ]}
        loading={restoreBackupMutation.isPending}
      />

      <TypedConfirmDialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={async () => {
          await scheduleDeletionMutation.mutateAsync({
            confirmPhrase: 'DELETE',
            emailConfirmation: userEmail,
            reason: 'User self-service privacy deletion request',
          });
          setDeleteConfirmOpen(false);
        }}
        title="Schedule permanent account deletion?"
        description="Your account enters a 7-day grace period before permanent removal. We will email you a cancellation link right away."
        confirmPhrase="DELETE"
        confirmLabel="Schedule deletion"
        consequences={[
          'After 7 days, all accounts, transactions, reports, and personal records are permanently purged.',
          'You can cancel anytime during the 7-day grace window from Settings or your email.',
        ]}
        loading={scheduleDeletionMutation.isPending}
      />
    </Card>
  );
}
