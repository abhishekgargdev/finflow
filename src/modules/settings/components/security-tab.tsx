'use client';

import { History, Laptop, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useChangePasswordMutation, useLoginHistoryQuery } from '@/modules/auth/hooks';
import {
  useActiveSessionsQuery,
  useRevokeOtherSessionsMutation,
  useRevokeSessionMutation,
} from '../hooks';
import type { UserSettingsDTO } from '../schema';
import { DeleteAccountCard } from './delete-account-card';
import { TotpCard } from './totp-card';

interface SecurityTabProps {
  settings: UserSettingsDTO;
}

export function SecurityTab({ settings }: SecurityTabProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [revokeAllOpen, setRevokeAllOpen] = useState(false);

  const changePassword = useChangePasswordMutation();
  const sessionsQuery = useActiveSessionsQuery(true);
  const revokeSession = useRevokeSessionMutation();
  const revokeOthers = useRevokeOtherSessionsMutation();
  const loginHistoryQuery = useLoginHistoryQuery(1, 8);

  const sessions = sessionsQuery.data ?? [];
  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;
  const loginHistory = loginHistoryQuery.data?.items ?? [];

  const handlePasswordSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (newPassword !== confirmNewPassword) return;
    changePassword.mutate(
      {
        currentPassword,
        newPassword,
        confirmNewPassword,
      },
      {
        onSuccess: () => {
          setCurrentPassword('');
          setNewPassword('');
          setConfirmNewPassword('');
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-4">
        <div className="border-b border-line pb-4">
          <h2 className="text-base font-semibold text-fg flex items-center gap-2">
            <Lock className="h-4 w-4 text-accent" aria-hidden="true" />
            Change Password
          </h2>
          <p className="text-xs text-fg-muted mt-0.5">
            {settings.profile.hasPassword
              ? 'Use at least 8 characters with uppercase, lowercase, number, and symbol.'
              : 'Your account uses OAuth sign-in without a local password.'}
          </p>
        </div>

        {settings.profile.hasPassword ? (
          <form onSubmit={handlePasswordSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FieldWrapper label="Current Password" htmlFor="sec-current-pwd" required>
              <Input
                id="sec-current-pwd"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={changePassword.isPending}
                required
              />
            </FieldWrapper>
            <FieldWrapper label="New Password" htmlFor="sec-new-pwd" required>
              <Input
                id="sec-new-pwd"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={changePassword.isPending}
                minLength={8}
                required
              />
            </FieldWrapper>
            <FieldWrapper
              label="Confirm New Password"
              htmlFor="sec-confirm-pwd"
              error={
                confirmNewPassword && newPassword !== confirmNewPassword
                  ? 'Passwords do not match'
                  : undefined
              }
              required
            >
              <Input
                id="sec-confirm-pwd"
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                disabled={changePassword.isPending}
                hasError={Boolean(confirmNewPassword && newPassword !== confirmNewPassword)}
                required
              />
            </FieldWrapper>
            <div className="md:col-span-3 flex justify-end">
              <Button
                type="submit"
                variant="primary"
                loading={changePassword.isPending}
                disabled={
                  !currentPassword ||
                  newPassword.length < 8 ||
                  newPassword !== confirmNewPassword
                }
              >
                Update password
              </Button>
            </div>
          </form>
        ) : null}
      </Card>

      <TotpCard settings={settings} />

      <Card padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="text-base font-semibold text-fg flex items-center gap-2">
              <Laptop className="h-4 w-4 text-accent" aria-hidden="true" />
              Active Sessions
            </h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Devices currently holding an active FinFlow refresh session.
            </p>
          </div>
          {otherSessionsCount > 0 ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={() => setRevokeAllOpen(true)}
            >
              Sign out other devices ({otherSessionsCount})
            </Button>
          ) : null}
        </div>

        {sessionsQuery.isLoading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : sessions.length === 0 ? (
          <p className="text-xs text-fg-muted">No active refresh sessions recorded.</p>
        ) : (
          <div className="divide-y divide-line">
            {sessions.map((session) => (
              <div key={session.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium text-fg">
                    <span className="truncate">{session.deviceLabel}</span>
                    {session.isCurrent ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-gain">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Current
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-fg-muted tabular-nums mt-0.5">
                    IP {session.ipAddress} · Started{' '}
                    {new Date(session.createdAt).toLocaleString()} · Expires{' '}
                    {new Date(session.expiresAt).toLocaleDateString()}
                  </div>
                </div>
                {!session.isCurrent ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    loading={revokeSession.isPending}
                    onClick={() => revokeSession.mutate(session.id)}
                  >
                    Revoke
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card padding="lg" className="space-y-4">
        <div className="border-b border-line pb-4">
          <h2 className="text-base font-semibold text-fg flex items-center gap-2">
            <History className="h-4 w-4 text-accent" aria-hidden="true" />
            Login History
          </h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Recent sign-in attempts across credentials, OAuth, and token refreshes.
          </p>
        </div>

        {loginHistoryQuery.isLoading ? (
          <Skeleton className="h-28 w-full" />
        ) : loginHistory.length === 0 ? (
          <p className="text-xs text-fg-muted">No login events recorded yet.</p>
        ) : (
          <div className="divide-y divide-line">
            {loginHistory.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-fg truncate">{item.deviceLabel}</div>
                  <div className="text-fg-muted tabular-nums">
                    {item.ipAddress} · {item.provider}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={
                      item.status === 'success'
                        ? 'font-medium text-gain capitalize'
                        : 'font-medium text-loss capitalize'
                    }
                  >
                    {item.status}
                  </div>
                  <div className="text-fg-subtle tabular-nums">
                    {new Date(item.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <DeleteAccountCard settings={settings} />

      <ConfirmDialog
        open={revokeAllOpen}
        onClose={() => setRevokeAllOpen(false)}
        onConfirm={() =>
          revokeOthers.mutate(undefined, { onSuccess: () => setRevokeAllOpen(false) })
        }
        title="Sign out all other devices?"
        description="Every other browser or phone signed into your FinFlow account will require re-authentication."
        confirmLabel="Revoke other sessions"
        loading={revokeOthers.isPending}
      />
    </div>
  );
}
