'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/common/form-field';
import { buttonVariants } from '@/components/ui/button';
import { FormSkeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { AuthIllustration } from '@/modules/auth/components/auth-illustration';
import { AuthSubmitButton } from '@/modules/auth/components/auth-submit-button';
import { InlineAlert } from '@/modules/auth/components/inline-alert';
import { PasswordField } from '@/modules/auth/components/password-field';
import { SuccessState } from '@/modules/auth/components/success-state';
import {
  useResetPasswordMutation,
  useValidateResetTokenQuery,
} from '@/modules/auth/hooks';
import { resetPasswordSchema, type ResetPasswordInput } from '@/modules/auth/schema';

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get('token') ?? '';

  const tokenCheck = useValidateResetTokenQuery(tokenFromUrl);
  const resetMutation = useResetPasswordMutation();

  const [completed, setCompleted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      token: tokenFromUrl,
      password: '',
      confirmPassword: '',
    },
  });

  const busy = isSubmitting || resetMutation.isPending;

  const onSubmit = async (values: ResetPasswordInput) => {
    setSubmitError(null);
    try {
      await resetMutation.mutateAsync(values);
      setCompleted(true);
    } catch (error: unknown) {
      setShakeKey((prev) => prev + 1);
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'This reset link is invalid or expired. Please request a new one.',
      );
    }
  };

  if (completed) {
    return (
      <SuccessState
        illustration="check"
        title="Password updated"
        description="Your new password is active and all prior sessions were revoked."
        redirectSeconds={5}
        redirectLabel="Returning to sign in in"
        onRedirect={() => router.replace(ROUTES.LOGIN)}
        actions={
          <Link
            href={ROUTES.LOGIN}
            className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}
          >
            Continue to Sign In
          </Link>
        }
      />
    );
  }

  if (!tokenFromUrl) {
    return (
      <div className="text-center space-y-4 py-2">
        <AuthIllustration kind="alert" size="md" />
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-fg">Missing reset link</h3>
          <p className="text-sm text-fg-muted leading-relaxed">
            Open the password reset link directly from your email, or request a fresh 30-minute
            link.
          </p>
        </div>
        <Link
          href={ROUTES.FORGOT_PASSWORD}
          className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}
        >
          Request New Reset Link
        </Link>
      </div>
    );
  }

  if (tokenCheck.isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Validating reset link">
        <FormSkeleton fields={2} />
      </div>
    );
  }

  if (tokenCheck.data && !tokenCheck.data.valid) {
    const isExpired = tokenCheck.data.reason === 'expired';
    return (
      <div className="text-center space-y-4 py-2">
        <AuthIllustration kind="alert" size="md" />
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-fg">
            {isExpired ? 'This reset link has expired' : 'Invalid or already used link'}
          </h3>
          <p className="text-sm text-fg-muted leading-relaxed">
            {isExpired
              ? 'Password reset links expire after 30 minutes for security. Request a fresh link to continue.'
              : 'This link may have already been redeemed or replaced by a newer request.'}
          </p>
        </div>
        <Link
          href={ROUTES.FORGOT_PASSWORD}
          className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}
        >
          Request Fresh Reset Link
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit, () => setShakeKey((prev) => prev + 1))}
      className="space-y-4 w-full min-w-0"
      noValidate
    >
      {submitError ? <InlineAlert variant="error" message={submitError} /> : null}

      <FormField
        control={control}
        name="password"
        label="New password"
        required
        render={({ field, hasError, id }) => (
          <PasswordField
            {...field}
            id={id}
            autoComplete="new-password"
            placeholder="Enter a strong new password"
            hasError={hasError}
            showStrength
            disabled={busy}
          />
        )}
      />

      <FormField
        control={control}
        name="confirmPassword"
        label="Confirm new password"
        required
        render={({ field, fieldState, hasError, id }) => (
          <PasswordField
            {...field}
            id={id}
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            hasError={hasError}
            isValid={fieldState.isTouched && !fieldState.invalid && Boolean(field.value)}
            disabled={busy}
          />
        )}
      />

      <AuthSubmitButton loading={busy} shakeKey={shakeKey}>
        Update Password
      </AuthSubmitButton>
    </form>
  );
}
