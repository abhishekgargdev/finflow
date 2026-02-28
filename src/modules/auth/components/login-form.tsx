'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Mail } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { ROUTES } from '@/constants/routes';
import { stagger, staggerItem } from '@/lib/motion';
import { AuthDivider } from '@/modules/auth/components/auth-divider';
import { AuthSubmitButton } from '@/modules/auth/components/auth-submit-button';
import { CountdownButton } from '@/modules/auth/components/countdown-button';
import { GoogleSignInButton } from '@/modules/auth/components/google-sign-in-button';
import { InlineAlert } from '@/modules/auth/components/inline-alert';
import { PasswordField } from '@/modules/auth/components/password-field';
import {
  useLoginMutation,
  useRefreshSessionMutation,
  useResendVerificationMutation,
} from '@/modules/auth/hooks';
import { emailSchema, type LoginInput } from '@/modules/auth/schema';

const loginFormSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(128),
  rememberMe: z.boolean(),
});

function getSafeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return ROUTES.DASHBOARD;
  }
  return raw;
}

function extractRetrySeconds(error: unknown, message: string): number | undefined {
  if (
    typeof error === 'object' &&
    error !== null &&
    'details' in error &&
    typeof (error as { details?: { retryAfterSeconds?: unknown } }).details?.retryAfterSeconds ===
      'number'
  ) {
    return Number((error as { details: { retryAfterSeconds: number } }).details.retryAfterSeconds);
  }
  const secMatch = message.match(/(\d+)\s*s(?:ec|econds?)?/i);
  if (secMatch) return Number(secMatch[1]);
  const minMatch = message.match(/(\d+)\s*min(?:ute)?s?/i);
  if (minMatch) return Number(minMatch[1]) * 60;
  return undefined;
}

interface LoginNoticeState {
  kind: 'lockout' | 'unverified' | 'error';
  message: string;
  countdownSeconds?: number;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefersReduced = useReducedMotion();
  const redirectTarget = getSafeRedirect(searchParams.get('next') ?? searchParams.get('redirect'));
  const shouldAttemptRefresh = searchParams.get('refresh') === '1';
  const sessionExpiredReason =
    searchParams.get('reason') === 'expired' || searchParams.get('expired') === '1';

  const loginMutation = useLoginMutation();
  const refreshMutation = useRefreshSessionMutation();
  const resendVerificationMutation = useResendVerificationMutation();

  const [refreshing, setRefreshing] = useState(shouldAttemptRefresh);
  const [authNotice, setAuthNotice] = useState<LoginNoticeState | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [succeeded, setSucceeded] = useState(false);
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (!shouldAttemptRefresh || attemptedRef.current) return;
    attemptedRef.current = true;
    refreshMutation
      .mutateAsync()
      .then(() => {
        router.replace(redirectTarget);
        router.refresh();
      })
      .catch(() => {
        setRefreshing(false);
      });
  }, [shouldAttemptRefresh, redirectTarget, refreshMutation, router]);

  const {
    control,
    handleSubmit,
    getValues,
    formState: { isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginFormSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      email: '',
      password: '',
      rememberMe: false,
    },
  });

  const busy = isSubmitting || loginMutation.isPending;

  const onSubmit = async (values: LoginInput) => {
    setAuthNotice(null);
    try {
      await loginMutation.mutateAsync(values);
      setSucceeded(true);
      window.setTimeout(() => {
        router.replace(redirectTarget);
        router.refresh();
      }, 360);
    } catch (error: unknown) {
      const status =
        typeof error === 'object' && error !== null && 'status' in error
          ? Number((error as { status?: unknown }).status)
          : 0;
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to sign in. Please check your credentials and try again.';

      const isThrottle =
        status === 429 || status === 423 || /locked|too many|rate limit/i.test(message);
      const isUnverified = /verify|unverified/i.test(message);

      setShakeKey((prev) => prev + 1);
      setAuthNotice({
        kind: isThrottle ? 'lockout' : isUnverified ? 'unverified' : 'error',
        message,
        countdownSeconds: isThrottle ? (extractRetrySeconds(error, message) ?? 60) : undefined,
      });
    }
  };

  const handleInvalidSubmit = () => {
    setShakeKey((prev) => prev + 1);
  };

  if (refreshing) {
    return (
      <div className="py-10 flex flex-col items-center justify-center gap-3 text-sm text-fg-muted">
        <Loader2 className="h-6 w-6 animate-spin text-accent" aria-hidden="true" />
        <span>Restoring your encrypted FinFlow session…</span>
      </div>
    );
  }

  return (
    <motion.form
      onSubmit={handleSubmit(onSubmit, handleInvalidSubmit)}
      variants={stagger}
      initial={prefersReduced ? false : 'hidden'}
      animate="visible"
      className="space-y-4 w-full min-w-0"
      noValidate
    >
      {sessionExpiredReason && !authNotice ? (
        <InlineAlert
          variant="warning"
          title="Session expired"
          message="Your previous session timed out for your security. Sign in again to continue."
        />
      ) : null}

      {authNotice ? (
        <InlineAlert
          variant={authNotice.kind === 'error' ? 'error' : 'warning'}
          title={
            authNotice.kind === 'lockout'
              ? 'Temporarily locked for security'
              : authNotice.kind === 'unverified'
                ? 'Email verification required'
                : 'Sign-in failed'
          }
          message={authNotice.message}
          countdownSeconds={authNotice.countdownSeconds}
          action={
            authNotice.kind === 'lockout' ? (
              <Link
                href={ROUTES.ACCOUNT_LOCKED}
                className="font-medium underline underline-offset-2 hover:opacity-80"
              >
                View lockout help
              </Link>
            ) : authNotice.kind === 'unverified' ? (
              <CountdownButton
                variant="secondary"
                size="sm"
                cooldownSeconds={60}
                loading={resendVerificationMutation.isPending}
                onAction={async () => {
                  const email = getValues('email').trim();
                  if (email) {
                    await resendVerificationMutation.mutateAsync({ email });
                  }
                }}
              >
                Resend verification link
              </CountdownButton>
            ) : undefined
          }
        />
      ) : null}

      <motion.div variants={staggerItem}>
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
              disabled={busy || succeeded}
            />
          )}
        />
      </motion.div>

      <motion.div variants={staggerItem} className="space-y-1.5">
        <FormField
          control={control}
          name="password"
          label="Password"
          required
          render={({ field, hasError, id }) => (
            <PasswordField
              {...field}
              id={id}
              autoComplete="current-password"
              placeholder="Enter your password"
              hasError={hasError}
              disabled={busy || succeeded}
            />
          )}
        />
        <div className="flex justify-end">
          <Link
            href={ROUTES.FORGOT_PASSWORD}
            className="inline-flex items-center min-h-[36px] text-xs font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md px-1"
          >
            Forgot password?
          </Link>
        </div>
      </motion.div>

      <motion.div variants={staggerItem}>
        <FormField
          control={control}
          name="rememberMe"
          label="Session persistence"
          className="[&>label]:sr-only"
          render={({ field, id }) => (
            <Checkbox
              id={id}
              checked={field.value}
              onChange={(event) => field.onChange(event.target.checked)}
              disabled={busy || succeeded}
              label="Remember me for 30 days"
            />
          )}
        />
      </motion.div>

      <motion.div variants={staggerItem}>
        <AuthSubmitButton loading={busy} succeeded={succeeded} shakeKey={shakeKey}>
          Sign In
        </AuthSubmitButton>
      </motion.div>

      <motion.div variants={staggerItem}>
        <AuthDivider />
      </motion.div>

      <motion.div variants={staggerItem}>
        <GoogleSignInButton
          disabled={busy || succeeded}
          onSuccess={() => {
            router.replace(redirectTarget);
            router.refresh();
          }}
        />
      </motion.div>
    </motion.form>
  );
}
