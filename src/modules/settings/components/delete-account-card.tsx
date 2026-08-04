'use client';

import { AlertTriangle, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ROUTES } from '@/constants/routes';
import {
  useConfirmAccountDeletionMutation,
  useRequestAccountDeletionMutation,
} from '../hooks';
import type { UserSettingsDTO } from '../schema';

interface DeleteAccountCardProps {
  settings: UserSettingsDTO;
}

export function DeleteAccountCard({ settings }: DeleteAccountCardProps) {
  const router = useRouter();
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  const requestDeletion = useRequestAccountDeletionMutation();
  const confirmDeletion = useConfirmAccountDeletionMutation();

  const handleRequestCode = (event: FormEvent) => {
    event.preventDefault();
    requestDeletion.mutate({
      emailConfirmation: emailInput.trim(),
      currentPassword: passwordInput || undefined,
    });
  };

  const handleFinalDelete = () => {
    confirmDeletion.mutate(
      {
        token: confirmCode.trim(),
        currentPassword: confirmPassword || undefined,
      },
      {
        onSuccess: () => {
          setDialogOpen(false);
          router.replace(ROUTES.LOGIN);
        },
      },
    );
  };

  const emailMatches = emailInput.trim().toLowerCase() === settings.profile.email.toLowerCase();

  return (
    <Card padding="lg" className="border-loss/35 space-y-5">
      <div className="flex items-start gap-3 border-b border-line pb-4">
        <div className="h-9 w-9 rounded-xl bg-loss-soft text-loss flex items-center justify-center shrink-0">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-fg">Delete Account</h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Permanently closes your FinFlow account, disconnects Google Sheets, revokes all active
            sessions, and archives financial records. Requires password + email confirmation.
          </p>
        </div>
      </div>

      <form onSubmit={handleRequestCode} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FieldWrapper
          label={`Type ${settings.profile.email} to confirm`}
          htmlFor="delete-account-email"
          required
        >
          <Input
            id="delete-account-email"
            type="email"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder={settings.profile.email}
            disabled={requestDeletion.isPending}
            required
          />
        </FieldWrapper>

        {settings.profile.hasPassword ? (
          <FieldWrapper label="Current Password" htmlFor="delete-account-password" required>
            <Input
              id="delete-account-password"
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              disabled={requestDeletion.isPending}
              required
            />
          </FieldWrapper>
        ) : (
          <div className="flex items-end pb-2.5 text-xs text-fg-muted">
            OAuth account — an email confirmation code will be sent to your verified inbox.
          </div>
        )}

        <div className="md:col-span-2 flex justify-end">
          <Button
            type="submit"
            variant="danger"
            size="sm"
            loading={requestDeletion.isPending}
            disabled={!emailMatches || (settings.profile.hasPassword && !passwordInput)}
          >
            Send deletion confirmation email
          </Button>
        </div>
      </form>

      {settings.security.pendingAccountDeletion ? (
        <div className="rounded-xl border border-loss/40 bg-loss-soft/20 p-4 space-y-3">
          <p className="text-xs text-fg">
            Step 2: Enter the single-use confirmation code emailed to{' '}
            <span className="font-semibold">{settings.profile.email}</span> to finalize deletion.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldWrapper label="Email Confirmation Code" htmlFor="delete-account-code" required>
              <Input
                id="delete-account-code"
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value.toUpperCase())}
                placeholder="e.g. F4A9C21B"
                className="font-mono uppercase"
                required
              />
            </FieldWrapper>
            {settings.profile.hasPassword ? (
              <FieldWrapper label="Re-enter Password" htmlFor="delete-account-confirm-pwd" required>
                <Input
                  id="delete-account-confirm-pwd"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </FieldWrapper>
            ) : null}
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="danger"
              leftIcon={<Trash2 className="h-4 w-4" />}
              disabled={
                confirmCode.trim().length < 6 ||
                (settings.profile.hasPassword && !confirmPassword)
              }
              onClick={() => setDialogOpen(true)}
            >
              Permanently delete my account
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onConfirm={handleFinalDelete}
        title="Delete your FinFlow account?"
        description="This immediately signs you out everywhere, disconnects integrations, and soft-deletes all accounts, transactions, loans, investments, and advisor history."
        confirmLabel="Delete account permanently"
        variant="danger"
        loading={confirmDeletion.isPending}
      />
    </Card>
  );
}
