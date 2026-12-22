'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Mail, User } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { CURRENCIES, DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { AuthDivider } from '@/modules/auth/components/auth-divider';
import { AuthSubmitButton } from '@/modules/auth/components/auth-submit-button';
import { CountdownButton } from '@/modules/auth/components/countdown-button';
import { GoogleSignInButton } from '@/modules/auth/components/google-sign-in-button';
import { InlineAlert } from '@/modules/auth/components/inline-alert';
import { PasswordField } from '@/modules/auth/components/password-field';
import { SuccessState } from '@/modules/auth/components/success-state';
import { useResendVerificationMutation, useSignupMutation } from '@/modules/auth/hooks';
import { emailSchema, nameSchema, strongPasswordSchema } from '@/modules/auth/schema';

const signupClientSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    currency: z.enum(SUPPORTED_CURRENCY_CODES),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'Please accept the Terms of Service and Privacy Policy to continue',
    }),
    website: z.string().max(200).optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type SignupClientValues = z.infer<typeof signupClientSchema>;

const STEPS = [
  { id: 1, label: 'Account' },
  { id: 2, label: 'Preferences' },
] as const;

export function SignupForm() {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const signupMutation = useSignupMutation();
  const resendMutation = useResendVerificationMutation();

  const [step, setStep] = useState<1 | 2>(1);
  const [shakeKey, setShakeKey] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdEmail, setCreatedEmail] = useState<string | null>(null);

  const currencyOptions = useMemo(
    () =>
      SUPPORTED_CURRENCY_CODES.map((code) => ({
        value: code,
        label: `${CURRENCIES[code].symbol} ${code} — ${CURRENCIES[code].name}`,
      })),
    [],
  );

  const {
    control,
    handleSubmit,
    trigger,
    register,
    formState: { isSubmitting },
  } = useForm<SignupClientValues>({
    resolver: zodResolver(signupClientSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      currency: DEFAULT_CURRENCY,
      acceptTerms: false,
      website: '',
    },
  });

  const busy = isSubmitting || signupMutation.isPending;

  const handleNextStep = async () => {
    setFormError(null);
    const valid = await trigger(['name', 'email', 'password', 'confirmPassword'], {
      shouldFocus: true,
    });
    if (!valid) {
      setShakeKey((prev) => prev + 1);
      return;
    }
    setStep(2);
  };

  const onSubmit = async (values: SignupClientValues) => {
    setFormError(null);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await signupMutation.mutateAsync({
        name: values.name,
        email: values.email,
        password: values.password,
        confirmPassword: values.confirmPassword,
        currency: values.currency,
        timezone,
        website: values.website,
      });
      setCreatedEmail(values.email);
    } catch (error: unknown) {
      setShakeKey((prev) => prev + 1);
      setFormError(
        error instanceof Error ? error.message : 'Could not create your workspace. Please retry.',
      );
    }
  };

  const handleInvalidSubmit = () => {
    setShakeKey((prev) => prev + 1);
  };

  if (createdEmail) {
    return (
      <SuccessState
        illustration="mail"
        celebrate
        title="Check your email"
        description={
          <>
            We created your workspace and sent a 24-hour verification link to{' '}
            <strong className="text-fg">{createdEmail}</strong>. Confirm your email or jump right
            into guided setup.
          </>
        }
        actions={
          <>
            <Link
              href={ROUTES.ONBOARDING}
              className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}
            >
              Continue to Guided Setup
            </Link>
            <CountdownButton
              variant="secondary"
              size="md"
              className="w-full"
              startImmediately
              cooldownSeconds={60}
              loading={resendMutation.isPending}
              onAction={async () => {
                await resendMutation.mutateAsync({ email: createdEmail });
              }}
            >
              Resend verification email
            </CountdownButton>
            <Link
              href={ROUTES.DASHBOARD}
              className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'w-full')}
            >
              Go to Dashboard
            </Link>
          </>
        }
      />
    );
  }

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Step Progress Indicator */}
      <div className="flex items-center justify-between gap-3 border-b border-line/70 pb-1">
        <div className="flex items-center gap-2.5" aria-label="Registration steps">
          {STEPS.map((item) => {
            const isActive = step === item.id;
            const isDone = step > item.id;
            return (
              <div key={item.id} className="inline-flex items-center gap-2">
                <span
                  className={cn(
                    'h-2.5 w-2.5 rounded-full transition-all duration-200',
                    isActive
                      ? 'bg-accent ring-4 ring-accent/20'
                      : isDone
                        ? 'bg-gain'
                        : 'bg-line-strong',
                  )}
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    'text-xs font-medium transition-colors',
                    isActive ? 'text-fg' : isDone ? 'text-gain' : 'text-fg-muted',
                  )}
                >
                  {item.id}. {item.label}
                </span>
              </div>
            );
          })}
        </div>
        <span className="text-xs text-fg-muted tabular-nums">Step {step} of 2</span>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit, handleInvalidSubmit)}
        className="w-full min-w-0 space-y-4"
        noValidate
      >
        {/* Honeypot anti-bot field (display:none prevents browser/password-manager autofill) */}
        <input
          type="text"
          tabIndex={-1}
          autoComplete="new-password"
          data-1p-ignore="true"
          data-lpignore="true"
          aria-hidden="true"
          className="hidden"
          {...register('website')}
        />

        {formError ? <InlineAlert variant="error" message={formError} /> : null}

        <AnimatePresence mode="wait" initial={false}>
          {step === 1 ? (
            <motion.div
              key="signup-step-1"
              initial={prefersReduced ? false : { opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, x: -10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4"
            >
              <FormField
                control={control}
                name="name"
                label="Full name"
                required
                render={({ field, fieldState, hasError, id }) => (
                  <Input
                    {...field}
                    id={id}
                    autoComplete="name"
                    placeholder="Your full name"
                    leftSlot={<User className="h-4 w-4" />}
                    hasError={hasError}
                    isValid={fieldState.isTouched && !fieldState.invalid && Boolean(field.value)}
                    disabled={busy}
                  />
                )}
              />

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

              <FormField
                control={control}
                name="password"
                label="Password"
                required
                render={({ field, hasError, id }) => (
                  <PasswordField
                    {...field}
                    id={id}
                    autoComplete="new-password"
                    placeholder="Create a strong password"
                    hasError={hasError}
                    showStrength
                    disabled={busy}
                  />
                )}
              />

              <FormField
                control={control}
                name="confirmPassword"
                label="Confirm password"
                required
                render={({ field, fieldState, hasError, id }) => (
                  <PasswordField
                    {...field}
                    id={id}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    hasError={hasError}
                    isValid={fieldState.isTouched && !fieldState.invalid && Boolean(field.value)}
                    disabled={busy}
                  />
                )}
              />

              <Button
                type="button"
                onClick={handleNextStep}
                disabled={busy}
                rightIcon={<ArrowRight className="h-4 w-4" />}
                className="h-11 min-h-[44px] w-full bg-gradient-to-r from-accent to-accent-hover shadow-glow"
              >
                Continue
              </Button>
            </motion.div>
          ) : (
            <motion.div
              key="signup-step-2"
              initial={prefersReduced ? false : { opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, x: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4"
            >
              <FormField
                control={control}
                name="currency"
                label="Primary workspace currency"
                description="Used for your starter Cash wallet and consolidated net worth reports. You can add multi-currency accounts anytime."
                render={({ field, hasError, id }) => (
                  <Select
                    id={id}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    options={currencyOptions}
                    hasError={hasError}
                    disabled={busy}
                  />
                )}
              />

              <FormField
                control={control}
                name="acceptTerms"
                label="Legal acceptance"
                className="[&>label]:sr-only"
                render={({ field, id }) => (
                  <div className="space-y-1">
                    <Checkbox
                      id={id}
                      checked={field.value}
                      onChange={(event) => field.onChange(event.target.checked)}
                      disabled={busy}
                      label="I agree to the Terms of Service and Privacy Policy"
                    />
                    <p className="pl-8 text-xs text-fg-muted">
                      Read our{' '}
                      <Link href={ROUTES.TERMS} className="text-accent hover:underline">
                        Terms of Service
                      </Link>{' '}
                      and{' '}
                      <Link href={ROUTES.PRIVACY} className="text-accent hover:underline">
                        Privacy Policy
                      </Link>
                      .
                    </p>
                  </div>
                )}
              />

              <div className="flex flex-col-reverse items-stretch gap-2.5 pt-1 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setStep(1)}
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                  className="h-11 min-h-[44px] w-full sm:w-auto"
                >
                  Back
                </Button>
                <AuthSubmitButton loading={busy} shakeKey={shakeKey} className="flex-1">
                  Create Workspace
                </AuthSubmitButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AuthDivider />

        <GoogleSignInButton
          label="Sign up with Google"
          disabled={busy}
          onSuccess={() => {
            router.replace(ROUTES.DASHBOARD);
            router.refresh();
          }}
        />
      </form>
    </div>
  );
}
