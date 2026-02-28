'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { DataTable, FormField, PageHeader, type DataTableColumn } from '@/components/common';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { formatDateTime } from '@/lib/date';
import { PasswordInput } from '@/modules/auth/components/password-input';
import {
  useChangePasswordMutation,
  useCurrentUserQuery,
  useLoginHistoryQuery,
  useLogoutMutation,
  useRefreshSessionMutation,
} from '@/modules/auth/hooks';
import {
  changePasswordSchema,
  type ChangePasswordInput,
  type LoginHistoryEntry,
} from '@/modules/auth/schema';

export function SecuritySettingsPanel() {
  const router = useRouter();
  const userQuery = useCurrentUserQuery();
  const historyQuery = useLoginHistoryQuery(1, 20);
  const changePasswordMutation = useChangePasswordMutation();
  const refreshMutation = useRefreshSessionMutation();
  const logoutMutation = useLogoutMutation();

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
    },
  });

  const busy = isSubmitting || changePasswordMutation.isPending;

  const columns: DataTableColumn<LoginHistoryEntry>[] = useMemo(
    () => [
      {
        id: 'device',
        header: 'Device & Browser',
        accessor: (row) => (
          <div>
            <p className="font-medium text-fg">{row.deviceLabel}</p>
            <p className="text-xs text-fg-muted tabular-nums">{row.ipAddress}</p>
          </div>
        ),
        sortValue: (row) => row.deviceLabel,
      },
      {
        id: 'provider',
        header: 'Method',
        accessor: (row) => (
          <span className="capitalize text-fg-secondary">
            {row.provider === 'credentials' ? 'Password' : row.provider}
          </span>
        ),
        sortValue: (row) => row.provider,
      },
      {
        id: 'status',
        header: 'Outcome',
        accessor: (row) => (
          <Badge
            variant={
              row.status === 'success' ? 'gain' : row.status === 'locked' ? 'warning' : 'loss'
            }
          >
            {row.status === 'success' ? 'Success' : row.status === 'locked' ? 'Locked' : 'Failed'}
          </Badge>
        ),
        sortValue: (row) => row.status,
      },
      {
        id: 'createdAt',
        header: 'Timestamp',
        align: 'right',
        accessor: (row) => (
          <span className="text-fg-secondary tabular-nums whitespace-nowrap">
            {formatDateTime(row.createdAt, userQuery.data?.timezone)}
          </span>
        ),
        sortValue: (row) => new Date(row.createdAt).getTime(),
      },
    ],
    [userQuery.data?.timezone],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Account Settings"
        description="Manage your password, active sessions, and recent sign-in audit trail."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={refreshMutation.isPending}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => refreshMutation.mutate()}
            >
              Rotate Session
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={logoutMutation.isPending}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
              onClick={async () => {
                await logoutMutation.mutateAsync();
                router.replace(ROUTES.LOGIN);
                router.refresh();
              }}
            >
              Sign Out
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Change Password Card */}
        <Card variant="glass" padding="md" className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>
                Updating your password immediately revokes refresh tokens on all other devices.
              </CardDescription>
            </div>
            <span className="h-9 w-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
          </CardHeader>

          <CardContent>
            <form
              onSubmit={handleSubmit(async (values) => {
                await changePasswordMutation.mutateAsync(values);
                reset();
              })}
              className="space-y-4"
              noValidate
            >
              <FormField
                control={control}
                name="currentPassword"
                label="Current password"
                required
                render={({ field, hasError, id }) => (
                  <PasswordInput
                    {...field}
                    id={id}
                    autoComplete="current-password"
                    placeholder="Enter current password"
                    hasError={hasError}
                    disabled={busy}
                  />
                )}
              />

              <FormField
                control={control}
                name="newPassword"
                label="New password"
                required
                render={({ field, hasError, id }) => (
                  <PasswordInput
                    {...field}
                    id={id}
                    autoComplete="new-password"
                    placeholder="Create a new strong password"
                    hasError={hasError}
                    showStrength
                    disabled={busy}
                  />
                )}
              />

              <FormField
                control={control}
                name="confirmNewPassword"
                label="Confirm new password"
                required
                render={({ field, hasError, id }) => (
                  <PasswordInput
                    {...field}
                    id={id}
                    autoComplete="new-password"
                    placeholder="Re-enter your new password"
                    hasError={hasError}
                    disabled={busy}
                  />
                )}
              />

              <Button type="submit" loading={busy} className="w-full">
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Login History Audit Table */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="text-base font-semibold text-fg">Login History</h2>
            </div>
            {userQuery.data ? (
              <Badge variant={userQuery.data.emailVerified ? 'gain' : 'warning'}>
                {userQuery.data.emailVerified ? 'Email verified' : 'Email unverified'}
              </Badge>
            ) : null}
          </div>

          <DataTable
            data={historyQuery.data?.items ?? []}
            columns={columns}
            rowKey={(row) => row.id}
            loading={historyQuery.isLoading}
            error={historyQuery.error ? 'Could not load login history.' : null}
            onRetry={() => historyQuery.refetch()}
            searchPlaceholder="Filter by device, IP, or method..."
            searchPredicate={(row, q) =>
              row.deviceLabel.toLowerCase().includes(q) ||
              row.ipAddress.toLowerCase().includes(q) ||
              row.provider.toLowerCase().includes(q)
            }
            filterOptions={[
              { value: 'all', label: 'All' },
              { value: 'success', label: 'Success' },
              { value: 'failed', label: 'Failed' },
              { value: 'locked', label: 'Locked' },
            ]}
            filterPredicate={(row, filter) => row.status === filter}
            initialPageSize={5}
            emptyTitle="No sign-in activity yet"
            emptyDescription="Recent credential sign-ins, Google OAuth events, and session rotations appear here."
            mobileCardTitle={(row) => row.deviceLabel}
            mobileCardSubtitle={(row) =>
              `${row.ipAddress} · ${formatDateTime(row.createdAt, userQuery.data?.timezone)}`
            }
            mobileCardRight={(row) => (
              <Badge variant={row.status === 'success' ? 'gain' : 'loss'}>{row.status}</Badge>
            )}
          />
        </div>
      </div>
    </div>
  );
}
