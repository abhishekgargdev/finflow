'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthSubmitButton } from '@/modules/auth/components/auth-submit-button';
import { CountdownButton } from '@/modules/auth/components/countdown-button';
import { InlineAlert } from '@/modules/auth/components/inline-alert';
import { SuccessState } from '@/modules/auth/components/success-state';
import { useForgotPasswordMutation } from '@/modules/auth/hooks';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@/modules/auth/schema';

export function ForgotPasswordForm() {
  const forgotMutation = useForgotPasswordMutation();
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: { email: '' },
  });

  const busy = isSubmitting || forgotMutation.isPending;

  const onSubmit = async (values: ForgotPasswordInput) => {
    setErrorMsg(null);
    try {
      await forgotMutation.mutateAsync(values);
      setSubmittedEmail(values.email);
    } catch (error: unknown) {
      setShakeKey((prev) => prev + 1);
      setErrorMsg(
        error instanceof Error ? error.message : 'Unable to send reset link. Please try again.',
      );
    }
  };

  if (submittedEmail) {
    return (
      <SuccessState
        illustration="mail"
        title="If an account exists, we sent a link"
        description={
          <>
            If <strong className="text-fg">{submittedEmail}</strong> is registered with FinFlow, a
            single-use password reset link valid for 30 minutes is on its way.
          </>
        }
        actions={
          <>
            <CountdownButton
              variant="secondary"
              size="md"
              className="w-full"
              startImmediately
              cooldownSeconds={60}
              loading={forgotMutation.isPending}
              onAction={async () => {
                await forgotMutation.mutateAsync({ email: submittedEmail });
              }}
            >
              Resend reset link
            </CountdownButton>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSubmittedEmail(null)}
              className="w-full"
            >
              Use a different email address
            </Button>
          </>
        }
      />
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit, () => setShakeKey((prev) => prev + 1))}
      className="space-y-4 w-full min-w-0"
      noValidate
    >
      {errorMsg ? <InlineAlert variant="error" message={errorMsg} /> : null}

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
        Send Reset Link
      </AuthSubmitButton>
    </form>
  );
}
