'use client';

import {
  CheckCircle2,
  Eye,
  LogOut,
  MailCheck,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type DataTableColumn } from '@/components/common/data-table';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { formatBytesHuman } from '@/modules/admin/calculations';
import {
  useAdminDeleteUserMutation,
  useAdminUserActionMutation,
  useAdminUserDetailQuery,
  useAdminUsersQuery,
} from '@/modules/admin/hooks';
import type { AdminUserListItemDTO } from '@/modules/admin/schema';

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Never';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function AdminUsersView() {
  const { data, isLoading, isError, error, refetch } = useAdminUsersQuery({ limit: 100 });
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [disableReason, setDisableReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminUserListItemDTO | null>(null);

  const detailQuery = useAdminUserDetailQuery(selectedUserId);
  const actionMutation = useAdminUserActionMutation();
  const deleteMutation = useAdminDeleteUserMutation();

  const columns: DataTableColumn<AdminUserListItemDTO>[] = useMemo(
    () => [
      {
        id: 'user',
        header: 'User',
        sortValue: (row) => row.name.toLowerCase(),
        accessor: (row) => (
          <div className="min-w-0">
            <p className="font-medium text-fg truncate">
              {row.name}
              {row.role === 'admin' ? (
                <span className="ml-2 text-[11px] font-semibold uppercase tracking-wide text-accent">
                  Admin
                </span>
              ) : null}
            </p>
            <p className="text-xs text-fg-muted truncate">{row.email}</p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        sortValue: (row) => (row.disabled ? 'disabled' : row.emailVerified ? 'active' : 'unverified'),
        accessor: (row) => (
          <span
            className={
              row.disabled
                ? 'text-xs font-medium text-loss'
                : row.emailVerified
                  ? 'text-xs font-medium text-gain'
                  : 'text-xs font-medium text-amber-400'
            }
          >
            {row.disabled ? 'Disabled' : row.emailVerified ? 'Active' : 'Unverified'}
          </span>
        ),
      },
      {
        id: 'currency',
        header: 'Currency',
        sortValue: (row) => row.currency,
        accessor: (row) => <span className="text-xs text-fg-secondary tabular-nums">{row.currency}</span>,
      },
      {
        id: 'lastLogin',
        header: 'Last Sign-in',
        sortValue: (row) => (row.lastLoginAt ? new Date(row.lastLoginAt).getTime() : 0),
        accessor: (row) => (
          <span className="text-xs text-fg-muted tabular-nums">{formatShortDate(row.lastLoginAt)}</span>
        ),
      },
      {
        id: 'joined',
        header: 'Joined',
        sortValue: (row) => new Date(row.createdAt).getTime(),
        accessor: (row) => (
          <span className="text-xs text-fg-muted tabular-nums">{formatShortDate(row.createdAt)}</span>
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
              onClick={() => {
                setDisableReason(row.disabledReason ?? '');
                setSelectedUserId(row.id);
              }}
              leftIcon={<Eye className="h-3.5 w-3.5" />}
            >
              Inspect
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const detail = detailQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Search accounts, review aggregate record counts, disable access, revoke sessions, or delete on user request."
      />

      {isLoading || !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Total Accounts"
            value={data.counts.total}
            format="number"
            subtitle={`${data.counts.admins} admin account${data.counts.admins === 1 ? '' : 's'}`}
            icon={<Users className="h-4 w-4" />}
          />
          <StatCard
            label="Active"
            value={data.counts.active}
            format="number"
            icon={<UserCheck className="h-4 w-4" />}
          />
          <StatCard
            label="Disabled"
            value={data.counts.disabled}
            format="number"
            icon={<UserX className="h-4 w-4" />}
          />
          <StatCard
            label="Unverified Email"
            value={data.counts.unverified}
            format="number"
            icon={<MailCheck className="h-4 w-4" />}
          />
        </div>
      )}

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        rowKey={(row) => row.id}
        loading={isLoading}
        error={isError ? (error instanceof Error ? error.message : 'Failed to load users') : null}
        onRetry={() => void refetch()}
        searchPlaceholder="Search by name or email..."
        searchPredicate={(row, q) =>
          row.name.toLowerCase().includes(q) || row.email.toLowerCase().includes(q)
        }
        filterOptions={[
          { value: 'all', label: 'All' },
          { value: 'active', label: 'Active' },
          { value: 'disabled', label: 'Disabled' },
          { value: 'unverified', label: 'Unverified' },
          { value: 'admin', label: 'Admins' },
        ]}
        filterPredicate={(row, filter) => {
          if (filter === 'active') return !row.disabled;
          if (filter === 'disabled') return row.disabled;
          if (filter === 'unverified') return !row.emailVerified;
          if (filter === 'admin') return row.role === 'admin';
          return true;
        }}
        mobileCardTitle={(row) => row.name}
        mobileCardSubtitle={(row) => `${row.email} · ${row.disabled ? 'Disabled' : 'Active'}`}
        mobileCardRight={(row) => (
          <Button size="sm" variant="ghost" onClick={() => setSelectedUserId(row.id)}>
            Inspect
          </Button>
        )}
      />

      <Drawer
        open={Boolean(selectedUserId)}
        onClose={() => setSelectedUserId(null)}
        title={detail ? detail.name : 'Account Summary'}
        description={detail ? `${detail.email} · ${detail.currency} · ${detail.timezone}` : 'Loading account...'}
      >
        {detailQuery.isLoading || !detail ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl border border-line bg-surface-subtle p-3.5 text-xs text-fg-secondary leading-relaxed">
              <div className="flex items-center gap-2 font-medium text-fg mb-1">
                <ShieldAlert className="h-4 w-4 text-accent" aria-hidden="true" />
                Privacy Boundary
              </div>
              {detail.privacyNotice}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-line p-3">
                <span className="text-fg-muted block">Status</span>
                <span className={detail.disabled ? 'font-semibold text-loss' : 'font-semibold text-gain'}>
                  {detail.disabled ? 'Disabled' : 'Active'}
                </span>
              </div>
              <div className="rounded-xl border border-line p-3">
                <span className="text-fg-muted block">Active Sessions</span>
                <span className="font-semibold text-fg tabular-nums">{detail.activeSessionsCount}</span>
              </div>
              <div className="rounded-xl border border-line p-3">
                <span className="text-fg-muted block">Vault Storage</span>
                <span className="font-semibold text-fg tabular-nums">
                  {formatBytesHuman(detail.storageBytes)}
                </span>
              </div>
              <div className="rounded-xl border border-line p-3">
                <span className="text-fg-muted block">Last Sign-in</span>
                <span className="font-semibold text-fg tabular-nums">
                  {formatShortDate(detail.lastLoginAt)}
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted mb-2">
                Aggregate Record Counts
              </h3>
              <div className="divide-y divide-line rounded-xl border border-line">
                {detail.moduleCounts.map((m) => (
                  <div key={m.module} className="flex items-center justify-between px-3.5 py-2 text-xs">
                    <span className="text-fg-secondary">{m.label}</span>
                    <span className="font-semibold text-fg tabular-nums">{m.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-line">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                Admin Controls
              </h3>

              {!detail.disabled ? (
                <Input
                  label="Disable reason (optional)"
                  placeholder="e.g., Requested freeze or abuse mitigation"
                  value={disableReason}
                  onChange={(e) => setDisableReason(e.target.value)}
                />
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {detail.disabled ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={actionMutation.isPending}
                    onClick={() =>
                      actionMutation.mutate({ userId: detail.id, action: 'enable' })
                    }
                    leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  >
                    Enable Account
                  </Button>
                ) : (
                  <Button
                    variant="danger"
                    size="sm"
                    loading={actionMutation.isPending}
                    onClick={() =>
                      actionMutation.mutate({
                        userId: detail.id,
                        action: 'disable',
                        reason: disableReason.trim() || undefined,
                      })
                    }
                    leftIcon={<UserX className="h-3.5 w-3.5" />}
                  >
                    Disable Account
                  </Button>
                )}

                <Button
                  variant="secondary"
                  size="sm"
                  loading={actionMutation.isPending}
                  onClick={() =>
                    actionMutation.mutate({ userId: detail.id, action: 'force_logout' })
                  }
                  leftIcon={<LogOut className="h-3.5 w-3.5" />}
                >
                  Force Logout
                </Button>

                {!detail.emailVerified ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={actionMutation.isPending}
                    onClick={() =>
                      actionMutation.mutate({ userId: detail.id, action: 'resend_verification' })
                    }
                    leftIcon={<MailCheck className="h-3.5 w-3.5" />}
                  >
                    Resend Verification
                  </Button>
                ) : null}

                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeleteTarget(detail)}
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                >
                  Delete on Request
                </Button>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.email ?? 'account'} on request?`}
        description="This soft-deletes the account, revokes all active refresh sessions, and writes an entry to the admin audit log."
        confirmLabel="Delete Account"
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
          setSelectedUserId(null);
        }}
      />
    </div>
  );
}
