'use client';

import { KeyRound, ShieldCheck } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ROUTES } from '@/constants/routes';
import { AuthSubmitButton } from '@/modules/auth/components/auth-submit-button';
import { InlineAlert } from '@/modules/auth/components/inline-alert';
import { OtpInput } from '@/modules/auth/components/otp-input';
import { useTwoFactorChallengeMutation } from '@/modules/auth/hooks';

function getSafeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return ROUTES.DASHBOARD;
  }
  return raw;
}

export function TwoFactorChallengeForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNext(searchParams.get('next'));
  const challengeMutation = useTwoFactorChallengeMutation();

  const [mode, setMode] = useState<'totp' | 'backup'>('totp');
  const [totpCode, setTotpCode] = useState('');
  const [backupCode, setBackupCode] = useState('');
  const [trustDevice, setTrustDevice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [succeeded, setSucceeded] = useState(false);

  const busy = challengeMutation.isPending;

  const submitVerification = async (rawCode: string, activeMode: 'totp' | 'backup') => {
    const trimmed = rawCode.trim();
    if (activeMode === 'totp' && !/^\d{6}$/.test(trimmed)) {
      setErrorMsg('Enter the full 6-digit code from your authenticator app.');
      setShakeKey((prev) => prev + 1);
      return;
    }
    if (activeMode === 'backup' && trimmed.length < 6) {
      setErrorMsg('Enter a valid single-use backup recovery code.');
      setShakeKey((prev) => prev + 1);
      return;
    }

    setErrorMsg(null);
    try {
      await challengeMutation.mutateAsync({
        code: trimmed,
        mode: activeMode,
        trustDevice,
      });
      setSucceeded(true);
      window.setTimeout(() => {
        router.replace(nextPath);
        router.refresh();
      }, 360);
    } catch (error: unknown) {
      setShakeKey((prev) => prev + 1);
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Invalid or expired verification code. Please try again.',
      );
    }
  };

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await submitVerification(mode === 'totp' ? totpCode : backupCode, mode);
  };

  const toggleMode = () => {
    setErrorMsg(null);
    setMode((prev) => (prev === 'totp' ? 'backup' : 'totp'));
  };

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4 w-full min-w-0" noValidate>
      {errorMsg ? <InlineAlert variant="error" message={errorMsg} /> : null}

      <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5 flex items-center gap-3 text-xs text-fg-secondary">
        <ShieldCheck className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
        <span>
          {mode === 'totp'
            ? 'Open Google Authenticator, 1Password, or Authy and enter the 6-digit code.'
            : 'Enter one of the single-use recovery codes saved when you enabled 2FA.'}
        </span>
      </div>

      {mode === 'totp' ? (
        <FieldWrapper
          label="6-digit verification code"
          htmlFor="otp-digit-0"
          required
          error={undefined}
        >
          <OtpInput
            value={totpCode}
            onChange={(next) => {
              setTotpCode(next);
              if (errorMsg) setErrorMsg(null);
            }}
            onComplete={(completedCode) => {
              void submitVerification(completedCode, 'totp');
            }}
            disabled={busy || succeeded}
            hasError={Boolean(errorMsg)}
            shakeKey={shakeKey}
          />
        </FieldWrapper>
      ) : (
        <FieldWrapper label="Backup recovery code" htmlFor="backup-code-input" required>
          <Input
            id="backup-code-input"
            value={backupCode}
            onChange={(event) => {
              setBackupCode(event.target.value.toUpperCase());
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="XXXX-XXXX"
            autoComplete="off"
            leftSlot={<KeyRound className="h-4 w-4" />}
            hasError={Boolean(errorMsg)}
            disabled={busy || succeeded}
            className="uppercase tracking-widest font-medium"
          />
        </FieldWrapper>
      )}

      <Checkbox
        id="trust-device-30d"
        checked={trustDevice}
        onChange={(event) => setTrustDevice(event.target.checked)}
        disabled={busy || succeeded}
        label="Trust this device for 30 days"
      />

      <AuthSubmitButton loading={busy} succeeded={succeeded} shakeKey={shakeKey}>
        Verify &amp; Continue
      </AuthSubmitButton>

      <div className="flex items-center justify-center pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy || succeeded}
          onClick={toggleMode}
        >
          {mode === 'totp' ? 'Use a backup recovery code' : 'Use 6-digit authenticator code'}
        </Button>
      </div>
    </form>
  );
}
