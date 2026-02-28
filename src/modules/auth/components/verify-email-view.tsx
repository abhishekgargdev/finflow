'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/common/form-field';
import { SectionLoader } from '@/components/loaders';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { AuthIllustration } from '@/modules/auth/components/auth-illustration';
import { AuthSubmitButton } from '@/modules/auth/components/auth-submit-button';
import { CountdownButton } from '@/modules/auth/components/countdown-button';
import { InlineAlert } from '@/modules/auth/components/inline-alert';
import { SuccessState } from '@/modules/auth/components/success-state';
import {
  useCurrentUserQuery,
  useResendVerificationMutation,
  useVerifyEmailMutation,
} from '@/modules/auth/hooks';
import {
  resendVerificationSchema,
  type ResendVerificationInput,
} from '@/modules/auth/schema';

type VerifyStatus = 'idle' | 'verifying' | 'verified' | 'error';

export function VerifyEmailView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const emailFromQuery = searchParams.get('email') ?? '';

  const sessionQuery = useCurrentUserQuery(!token);
  const verifyMutation = useVerifyEmailMutation();
  const resendMutation = useResendVerificationMutation();

  const [status, setStatus] = useState<VerifyStatus>(() => (token ? 'verifying' : 'idle'));
  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const triggeredRef = useRef(false);

  const knownEmail = emailFromQuery || sessionQuery.data?.email || '';

  const effectiveStatus: VerifyStatus =
    status === 'verified' || (!token && Boolean(sessionQuery.data?.emailVerified))
      ? 'verified'
      : status;

  useEffect(() => {
    if (!token || triggeredRef.current) return;
    triggeredRef.current = true;
    verifyMutation
      .mutateAsync({ token })
      .then(() => setStatus('verified'))
      .catch(() => setStatus('error'));
  }, [token, verifyMutation]);

  // Periodic background verification check when an active session exists without a token in URL
  useEffect(() => {
    if (token || effectiveStatus === 'verified' || !sessionQuery.data) return;

    const timer = window.setInterval(() => {
      void sessionQuery.refetch();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [token, effectiveStatus, sessionQuery]);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ResendVerificationInput>({
    resolver: zodResolver(resendVerificationSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: { email: knownEmail },
  });

  const busy = isSubmitting || resendMutation.isPending;

  if (effectiveStatus === 'verifying') {
    return (
      <SectionLoader label="Verifying your email link securely…" minHeightClass="min-h-[180px]" />
    );
  }

  if (effectiveStatus === 'verified') {
    return (
      <SuccessState
        illustration="check"
        celebrate
        title="Email verified"
        description="Your FinFlow email is confirmed. Let's personalize your currency, accounts, and savings goals."
        redirectSeconds={4}
        redirectLabel="Starting onboarding in"
        onRedirect={() => router.replace(ROUTES.ONBOARDING)}
        actions={
          <>
            <Link
              href={ROUTES.ONBOARDING}
              className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}
            >
              Start Guided Setup
            </Link>
            <Link
              href={ROUTES.DASHBOARD}
              className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full')}
            >
              Skip to Dashboard
            </Link>
          </>
        }
      />
    );
  }

  return (
    <div className="space-y-5 w-full min-w-0">
      <div className="text-center space-y-3">
        <AuthIllustration kind={status === 'error' ? 'alert' : 'envelopeCheck'} size="md" />
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-fg">
            {knownEmail ? 'Confirm your inbox' : 'Verify your email address'}
          </h3>
          <p className="text-sm text-fg-muted leading-relaxed">
            {knownEmail ? (
              <>
                We sent a 24-hour verification link to{' '}
                <strong className="text-fg">{knownEmail}</strong>.
              </>
            ) : (
              'Enter your email address below to receive a fresh 24-hour verification link.'
            )}
          </p>
        </div>
      </div>

      {status === 'error' ? (
        <InlineAlert
          variant="error"
          title="Verification link expired or invalid"
          message="Request a fresh 24-hour verification link below."
        />
      ) : null}

      {knownEmail && !showChangeEmail ? (
        <div className="space-y-2.5">
          <CountdownButton
            variant="primary"
            size="md"
            className="w-full h-11 min-h-[44px] bg-gradient-to-r from-accent to-accent-hover shadow-glow"
            cooldownSeconds={60}
            loading={resendMutation.isPending}
            onAction={async () => {
              await resendMutation.mutateAsync({ email: knownEmail });
            }}
          >
            Resend verification email
          </CountdownButton>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowChangeEmail(true)}
            className="w-full"
          >
            Use a different email address
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit(
            async (values) => {
              await resendMutation.mutateAsync(values);
            },
            () => setShakeKey((prev) => prev + 1),
          )}
          className="space-y-4"
          noValidate
        >
          <FormField
            control={control}
            name="email"
            label="Email address"
            required
            render={({ field, fieldState, hasError, id }) => (
              <Input
                {...field}
                id={id}
                type="email"
                autoComplete="email"
                placeholder="you@domain.com"
                leftSlot={<Mail className="h-4 w-4" />}
                hasError={hasError}
                isValid={fieldState.isTouched && !fieldState.invalid && Boolean(field.value)}
                disabled={busy}
              />
            )}
          />
          <AuthSubmitButton loading={busy} shakeKey={shakeKey}>
            Send Verification Link
          </AuthSubmitButton>
          {knownEmail ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowChangeEmail(false)}
              className="w-full"
            >
              Cancel
            </Button>
          ) : null}
        </form>
      )}
    </div>
  );
}
