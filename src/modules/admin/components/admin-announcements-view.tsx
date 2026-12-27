'use client';

import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type DataTableColumn } from '@/components/common/data-table';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { ANNOUNCEMENT_SEVERITIES, type AnnouncementSeverity } from '@/constants/admin';
import {
  useAdminAnnouncementsQuery,
  useCreateAnnouncementMutation,
  useDeleteAnnouncementMutation,
  useUpdateAnnouncementMutation,
} from '@/modules/admin/hooks';
import type { AnnouncementDTO } from '@/modules/admin/schema';

interface AnnouncementFormState {
  id: string | null;
  title: string;
  message: string;
  severity: AnnouncementSeverity;
  ctaLabel: string;
  ctaUrl: string;
  active: boolean;
  dismissible: boolean;
}

const EMPTY_FORM: AnnouncementFormState = {
  id: null,
  title: '',
  message: '',
  severity: 'info',
  ctaLabel: '',
  ctaUrl: '',
  active: true,
  dismissible: true,
};

export function AdminAnnouncementsView() {
  const { data, isLoading, isError, error, refetch } = useAdminAnnouncementsQuery();
  const createMutation = useCreateAnnouncementMutation();
  const updateMutation = useUpdateAnnouncementMutation();
  const deleteMutation = useDeleteAnnouncementMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<AnnouncementFormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementDTO | null>(null);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (item: AnnouncementDTO) => {
    setForm({
      id: item.id,
      title: item.title,
      message: item.message,
      severity: item.severity,
      ctaLabel: item.ctaLabel ?? '',
      ctaUrl: item.ctaUrl ?? '',
      active: item.active,
      dismissible: item.dismissible,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (form.title.trim().length < 3 || form.message.trim().length < 5) return;
    const payload = {
      title: form.title.trim(),
      message: form.message.trim(),
      severity: form.severity,
      ctaLabel: form.ctaLabel.trim() || null,
      ctaUrl: form.ctaUrl.trim() || null,
      active: form.active,
      dismissible: form.dismissible,
    };

    if (form.id) {
      await updateMutation.mutateAsync({ id: form.id, ...payload });
    } else {
      await createMutation.mutateAsync(payload);
    }
    setModalOpen(false);
  };

  const columns: DataTableColumn<AnnouncementDTO>[] = useMemo(
    () => [
      {
        id: 'title',
        header: 'Announcement',
        sortValue: (row) => row.title.toLowerCase(),
        accessor: (row) => (
          <div className="max-w-md min-w-0">
            <p className="truncate font-medium text-fg">{row.title}</p>
            <p className="truncate text-xs text-fg-muted">{row.message}</p>
          </div>
        ),
      },
      {
        id: 'severity',
        header: 'Severity',
        sortValue: (row) => row.severity,
        accessor: (row) => (
          <span
            className={
              row.severity === 'maintenance'
                ? 'text-xs font-semibold text-loss capitalize'
                : row.severity === 'warning'
                  ? 'text-xs font-semibold text-amber-400 capitalize'
                  : row.severity === 'success'
                    ? 'text-xs font-semibold text-gain capitalize'
                    : 'text-xs font-semibold text-accent capitalize'
            }
          >
            {row.severity}
          </span>
        ),
      },
      {
        id: 'live',
        header: 'Visibility',
        sortValue: (row) => (row.isLiveNow ? 1 : 0),
        accessor: (row) => (
          <span
            className={row.isLiveNow ? 'text-xs font-semibold text-gain' : 'text-xs text-fg-muted'}
          >
            {row.isLiveNow ? 'Live to all users' : row.active ? 'Scheduled' : 'Paused'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        hideOnMobileCard: true,
        accessor: (row) => (
          <div className="inline-flex items-center gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              disabled={updateMutation.isPending}
              onClick={() => updateMutation.mutate({ id: row.id, active: !row.active })}
            >
              {row.active ? 'Pause' : 'Publish'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => openEdit(row)}
              leftIcon={<Pencil className="h-3.5 w-3.5" />}
            >
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDeleteTarget(row)}
              aria-label={`Delete ${row.title}`}
            >
              <Trash2 className="h-3.5 w-3.5 text-loss" />
            </Button>
          </div>
        ),
      },
    ],
    [updateMutation],
  );

  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        description="Publish top-of-app banners for releases, scheduled maintenance, or important security updates."
        actions={
          <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
            New Announcement
          </Button>
        }
      />

      <DataTable
        data={data ?? []}
        columns={columns}
        rowKey={(row) => row.id}
        loading={isLoading}
        error={
          isError ? (error instanceof Error ? error.message : 'Unable to load announcements') : null
        }
        onRetry={() => void refetch()}
        searchPlaceholder="Search announcements..."
        searchPredicate={(row, q) =>
          row.title.toLowerCase().includes(q) || row.message.toLowerCase().includes(q)
        }
        emptyTitle="No announcements yet"
        emptyDescription="Create an announcement banner to notify all signed-in FinFlow members."
        emptyActionLabel="Create Announcement"
        onEmptyAction={openCreate}
        mobileCardTitle={(row) => row.title}
        mobileCardSubtitle={(row) => `${row.severity} · ${row.isLiveNow ? 'Live' : 'Paused'}`}
        mobileCardRight={(row) => (
          <Button size="sm" variant="ghost" onClick={() => openEdit(row)}>
            Edit
          </Button>
        )}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Announcement' : 'New Global Announcement'}
        description="Published banners appear immediately inside the authenticated FinFlow workspace."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              loading={saving}
              disabled={form.title.trim().length < 3 || form.message.trim().length < 5}
              onClick={() => void handleSave()}
              leftIcon={<Megaphone className="h-4 w-4" />}
            >
              {form.id ? 'Save Changes' : 'Publish Announcement'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="announcement-title"
              className="block text-xs font-medium text-fg-secondary"
            >
              Headline
            </label>
            <Input
              id="announcement-title"
              placeholder="e.g., FinFlow v1.12 is live"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              disabled={saving}
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="announcement-message"
              className="block text-xs font-medium text-fg-secondary"
            >
              Message
            </label>
            <Textarea
              id="announcement-message"
              rows={3}
              placeholder="Share concise details shown across all workspaces..."
              value={form.message}
              onChange={(e) => setForm((prev) => ({ ...prev, message: e.target.value }))}
              disabled={saving}
            />
          </div>
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-fg-secondary">Severity</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ANNOUNCEMENT_SEVERITIES.map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, severity: sev }))}
                  className={
                    form.severity === sev
                      ? 'h-9 cursor-pointer rounded-xl border border-accent bg-accent-soft text-xs font-semibold text-accent capitalize'
                      : 'h-9 cursor-pointer rounded-xl border border-line bg-surface text-xs font-medium text-fg-secondary capitalize hover:text-fg'
                  }
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="announcement-cta-label"
                className="block text-xs font-medium text-fg-secondary"
              >
                Optional CTA Label
              </label>
              <Input
                id="announcement-cta-label"
                placeholder="Read changelog"
                value={form.ctaLabel}
                onChange={(e) => setForm((prev) => ({ ...prev, ctaLabel: e.target.value }))}
                disabled={saving}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="announcement-cta-url"
                className="block text-xs font-medium text-fg-secondary"
              >
                Optional CTA URL
              </label>
              <Input
                id="announcement-cta-url"
                placeholder="/changelog or https://..."
                value={form.ctaUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, ctaUrl: e.target.value }))}
                disabled={saving}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-fg-secondary">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((prev) => ({ ...prev, active: e.target.checked }))}
                className="rounded accent-accent"
              />
              Active immediately
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.dismissible}
                onChange={(e) => setForm((prev) => ({ ...prev, dismissible: e.target.checked }))}
                className="rounded accent-accent"
              />
              Users can dismiss banner
            </label>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.title ?? 'announcement'}"?`}
        description="This removes the banner from all user workspaces immediately."
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
