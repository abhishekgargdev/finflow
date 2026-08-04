'use client';

import { CheckCircle2, Mail, Phone, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { AvatarUploader } from '@/components/media';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  useConfirmEmailChangeMutation,
  useRemoveAvatarMutation,
  useRequestEmailChangeMutation,
  useSetAvatarFromMediaMutation,
  useUpdateSettingsMutation,
} from '../hooks';
import type { UserSettingsDTO } from '../schema';

interface ProfileTabProps {
  settings: UserSettingsDTO;
}

export function ProfileTab({ settings }: ProfileTabProps) {
  const [name, setName] = useState(settings.profile.name);
  const [phone, setPhone] = useState(settings.profile.phone ?? '');
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');

  const updateSettings = useUpdateSettingsMutation();
  const setAvatarFromMedia = useSetAvatarFromMediaMutation();
  const removeAvatar = useRemoveAvatarMutation();
  const requestEmailChange = useRequestEmailChangeMutation();
  const confirmEmailChange = useConfirmEmailChangeMutation();

  const profileDirty =
    name.trim() !== settings.profile.name || (phone.trim() || null) !== settings.profile.phone;

  const handleSaveProfile = (event: FormEvent) => {
    event.preventDefault();
    updateSettings.mutate({
      profile: {
        name: name.trim(),
        phone: phone.trim() ? phone.trim() : null,
      },
    });
  };

  const handleEmailChangeRequest = (event: FormEvent) => {
    event.preventDefault();
    if (!newEmail.trim()) return;
    requestEmailChange.mutate(
      {
        newEmail: newEmail.trim(),
        currentPassword: emailPassword || undefined,
      },
      {
        onSuccess: () => {
          setNewEmail('');
          setEmailPassword('');
        },
      },
    );
  };

  const handleConfirmEmailChange = (event: FormEvent) => {
    event.preventDefault();
    if (!verificationCode.trim()) return;
    confirmEmailChange.mutate(
      { token: verificationCode.trim() },
      {
        onSuccess: () => setVerificationCode(''),
      },
    );
  };

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-6">
        <div className="space-y-4 border-b border-line pb-5">
          <div>
            <h2 className="text-base font-semibold text-fg">Profile Identity</h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Used across workspace headers, shared groups, and account security logs.
            </p>
          </div>
          <AvatarUploader
            currentAvatar={settings.profile.avatar}
            displayName={settings.profile.name}
            onUploaded={async (asset) => {
              await setAvatarFromMedia.mutateAsync(asset.id);
            }}
            onRemove={async () => {
              await removeAvatar.mutateAsync();
            }}
            disabled={setAvatarFromMedia.isPending || removeAvatar.isPending}
          />
        </div>

        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FieldWrapper label="Full Name" htmlFor="settings-name" required>
            <Input
              id="settings-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              leftSlot={<User className="h-4 w-4" />}
              disabled={updateSettings.isPending}
              required
              minLength={2}
              maxLength={60}
            />
          </FieldWrapper>

          <FieldWrapper
            label="Phone Number"
            htmlFor="settings-phone"
            hint="Optional — formatted with country code (e.g. +91 98765 43210)"
          >
            <Input
              id="settings-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              leftSlot={<Phone className="h-4 w-4" />}
              placeholder="+91 98765 43210"
              disabled={updateSettings.isPending}
              maxLength={24}
            />
          </FieldWrapper>

          <div className="md:col-span-2 flex justify-end pt-1">
            <Button
              type="submit"
              variant="primary"
              loading={updateSettings.isPending}
              disabled={!profileDirty || name.trim().length < 2}
            >
              Save profile
            </Button>
          </div>
        </form>
      </Card>

      <Card padding="lg" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line pb-4">
          <div>
            <h2 className="text-base font-semibold text-fg">Email Address & Re-verification</h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Changing your email requires entering a single-use code sent to the new address.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
            <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            <span className="font-medium text-fg">{settings.profile.email}</span>
          </div>
        </div>

        <form onSubmit={handleEmailChangeRequest} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FieldWrapper label="New Email Address" htmlFor="settings-new-email" required>
            <Input
              id="settings-new-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              leftSlot={<Mail className="h-4 w-4" />}
              placeholder="new-email@domain.com"
              disabled={requestEmailChange.isPending}
              required
            />
          </FieldWrapper>

          {settings.profile.hasPassword ? (
            <FieldWrapper label="Current Password" htmlFor="settings-email-password" required>
              <Input
                id="settings-email-password"
                type="password"
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                placeholder="Confirm with your password"
                disabled={requestEmailChange.isPending}
                required
              />
            </FieldWrapper>
          ) : (
            <div className="flex items-end pb-2.5 text-xs text-fg-muted">
              Signed in via OAuth — verification code will be sent directly to the new address.
            </div>
          )}

          <div className="md:col-span-2 flex justify-end">
            <Button
              type="submit"
              variant="secondary"
              loading={requestEmailChange.isPending}
              disabled={!newEmail.trim()}
            >
              Send verification code
            </Button>
          </div>
        </form>

        {settings.profile.pendingEmail ? (
          <form
            onSubmit={handleConfirmEmailChange}
            className="rounded-xl border border-line bg-surface-subtle/60 p-4 space-y-3"
          >
            <div className="text-xs text-fg-muted">
              Pending change to{' '}
              <span className="font-semibold text-fg">{settings.profile.pendingEmail}</span>. Enter
              the 8-character verification code from that inbox.
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Input
                aria-label="Email verification code"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.toUpperCase())}
                placeholder="e.g. A1B2C3D4"
                className="font-mono uppercase tracking-wider"
                disabled={confirmEmailChange.isPending}
                required
              />
              <Button
                type="submit"
                variant="primary"
                loading={confirmEmailChange.isPending}
                disabled={verificationCode.trim().length < 6}
                className="shrink-0"
              >
                Verify & switch email
              </Button>
            </div>
          </form>
        ) : null}
      </Card>
    </div>
  );
}
