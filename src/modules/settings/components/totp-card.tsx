'use client';

import Image from 'next/image';
import { Check, Copy, KeyRound, ShieldCheck, ShieldOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import {
  useDisableTotpMutation,
  useSetupTotpMutation,
  useVerifyTotpMutation,
} from '../hooks';
import type { TotpSetupDTO, UserSettingsDTO } from '../schema';

interface TotpCardProps {
  settings: UserSettingsDTO;
}

export function TotpCard({ settings }: TotpCardProps) {
  const { toast } = useToast();
  const [setupData, setSetupData] = useState<TotpSetupDTO | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const [showDisableForm, setShowDisableForm] = useState(false);
  const [disableCode, setDisableCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');

  const setupTotp = useSetupTotpMutation();
  const verifyTotp = useVerifyTotpMutation();
  const disableTotp = useDisableTotpMutation();

  const { twoFactorEnabled, twoFactorEnabledAt, backupCodesRemaining } = settings.security;

  const handleStartSetup = () => {
    setBackupCodes(null);
    setupTotp.mutate(undefined, {
      onSuccess: (data) => setSetupData(data),
    });
  };

  const handleVerifySetup = (event: FormEvent) => {
    event.preventDefault();
    verifyTotp.mutate(
      { code: verifyCode.trim() },
      {
        onSuccess: (data) => {
          setSetupData(null);
          setVerifyCode('');
          setBackupCodes(data.backupCodes);
        },
      },
    );
  };

  const handleDisable = (event: FormEvent) => {
    event.preventDefault();
    disableTotp.mutate(
      {
        code: disableCode.trim(),
        currentPassword: disablePassword || undefined,
      },
      {
        onSuccess: () => {
          setShowDisableForm(false);
          setDisableCode('');
          setDisablePassword('');
        },
      },
    );
  };

  const handleCopyBackupCodes = async () => {
    if (!backupCodes) return;
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'));
      setCopiedCodes(true);
      toast({ title: 'Backup codes copied to clipboard', variant: 'success' });
      setTimeout(() => setCopiedCodes(false), 2500);
    } catch {
      toast({ title: 'Could not copy backup codes', variant: 'error' });
    }
  };

  return (
    <Card padding="lg" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="text-base font-semibold text-fg flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-accent" aria-hidden="true" />
            Two-Factor Authentication (TOTP)
          </h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Protect your workspace with Google Authenticator, 1Password, or Authy 6-digit rotating codes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {twoFactorEnabled ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gain">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Active ({backupCodesRemaining} backup codes)
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={<ShieldOff className="h-4 w-4" />}
                onClick={() => setShowDisableForm((prev) => !prev)}
              >
                Disable
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={setupTotp.isPending}
              onClick={handleStartSetup}
            >
              Set up 2FA
            </Button>
          )}
        </div>
      </div>

      {twoFactorEnabled && twoFactorEnabledAt ? (
        <p className="text-xs text-fg-muted tabular-nums">
          Enabled on {new Date(twoFactorEnabledAt).toLocaleDateString()}. Secrets are encrypted at
          rest with AES-256-GCM.
        </p>
      ) : null}

      {setupData ? (
        <div className="rounded-xl border border-line bg-surface-subtle/50 p-4 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-5 items-center">
          <div className="mx-auto rounded-xl bg-white p-2 border border-line">
            <Image
              src={setupData.qrCodeDataUrl}
              alt="Scan this QR code with your authenticator app"
              width={184}
              height={184}
              referrerPolicy="no-referrer"
              className="rounded-lg"
            />
          </div>

          <form onSubmit={handleVerifySetup} className="space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-fg">1. Scan the QR code</p>
              <p className="text-xs text-fg-muted">
                Or enter this setup key manually:{' '}
                <code className="font-mono text-fg bg-surface px-1.5 py-0.5 rounded border border-line select-all">
                  {setupData.secret}
                </code>
              </p>
            </div>

            <FieldWrapper label="2. Enter 6-digit authenticator code" htmlFor="totp-verify-code" required>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Input
                  id="totp-verify-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="font-mono tracking-widest max-w-[180px]"
                  disabled={verifyTotp.isPending}
                  required
                />
                <Button
                  type="submit"
                  variant="primary"
                  loading={verifyTotp.isPending}
                  disabled={verifyCode.length !== 6}
                >
                  Verify & enable
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setSetupData(null)}
                  disabled={verifyTotp.isPending}
                >
                  Cancel
                </Button>
              </div>
            </FieldWrapper>
          </form>
        </div>
      ) : null}

      {backupCodes ? (
        <div className="rounded-xl border border-gain/40 bg-gain-soft/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-fg">Save your backup recovery codes</p>
              <p className="text-xs text-fg-muted">
                Shown once. Each single-use code lets you recover access if you lose your phone.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={copiedCodes ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              onClick={handleCopyBackupCodes}
            >
              {copiedCodes ? 'Copied' : 'Copy all'}
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {backupCodes.map((code) => (
              <code
                key={code}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-center font-mono text-xs text-fg tabular-nums"
              >
                {code}
              </code>
            ))}
          </div>
        </div>
      ) : null}

      {showDisableForm && twoFactorEnabled ? (
        <form
          onSubmit={handleDisable}
          className="rounded-xl border border-loss/30 bg-loss-soft/20 p-4 space-y-3"
        >
          <p className="text-xs text-fg-muted">
            Confirm with a 6-digit authenticator code (or one backup code) to turn off 2FA.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldWrapper label="Authenticator or Backup Code" htmlFor="totp-disable-code" required>
              <Input
                id="totp-disable-code"
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                placeholder="123456 or ABCD-EF12"
                className="font-mono"
                disabled={disableTotp.isPending}
                required
              />
            </FieldWrapper>
            {settings.profile.hasPassword ? (
              <FieldWrapper label="Current Password" htmlFor="totp-disable-password" required>
                <Input
                  id="totp-disable-password"
                  type="password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  disabled={disableTotp.isPending}
                  required
                />
              </FieldWrapper>
            ) : null}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowDisableForm(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              loading={disableTotp.isPending}
              disabled={disableCode.trim().length < 6}
            >
              Confirm disable 2FA
            </Button>
          </div>
        </form>
      ) : null}
    </Card>
  );
}
