'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Mail, MessageSquare, Send, User } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FieldWrapper, FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useContactMutation } from '@/modules/marketing/hooks';
import { contactMessageSchema, type ContactMessageInput } from '@/modules/marketing/schema';
import { z } from 'zod';

const contactFormSchema = z.object({
  name: contactMessageSchema.shape.name,
  email: contactMessageSchema.shape.email,
  subject: contactMessageSchema.shape.subject,
  message: contactMessageSchema.shape.message,
  website: z.string().max(200),
});

type ContactFormValues = z.infer<typeof contactFormSchema>;

export function ContactForm() {
  const contactMutation = useContactMutation();
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: {
      name: '',
      email: '',
      subject: '',
      message: '',
      website: '',
    },
  });

  const busy = isSubmitting || contactMutation.isPending;

  const onSubmit = async (values: ContactFormValues) => {
    setServerError(null);
    try {
      const payload: ContactMessageInput = values;
      const result = await contactMutation.mutateAsync(payload);
      setSubmittedMessage(result.message);
      reset();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to submit your inquiry right now. Please try again later.';
      setServerError(msg);
    }
  };

  if (submittedMessage) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-gain/30 bg-surface p-8 text-center space-y-4"
      >
        <div className="mx-auto h-12 w-12 rounded-2xl bg-gain-soft text-gain flex items-center justify-center">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-lg font-semibold text-fg">Inquiry received</h3>
          <p className="text-sm text-fg-secondary leading-relaxed max-w-md mx-auto">
            {submittedMessage}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setSubmittedMessage(null)}
        >
          Send another message
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="rounded-2xl border border-line bg-surface/85 p-6 sm:p-8 space-y-5"
    >
      {/* Hidden honeypot input for bot filtering */}
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
        {...register('website')}
      />

      {serverError ? (
        <div
          role="alert"
          className="rounded-xl bg-loss-soft px-4 py-3 text-xs text-loss flex items-start gap-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={control}
          name="name"
          label="Full name"
          required
          render={({ field, hasError, id }) => (
            <Input
              {...field}
              id={id}
              autoComplete="name"
              placeholder="Aarav Sharma"
              leftSlot={<User className="h-4 w-4" />}
              hasError={hasError}
              disabled={busy}
            />
          )}
        />

        <FormField
          control={control}
          name="email"
          label="Email address"
          required
          render={({ field, hasError, id }) => (
            <Input
              {...field}
              id={id}
              type="email"
              autoComplete="email"
              placeholder="you@domain.com"
              leftSlot={<Mail className="h-4 w-4" />}
              hasError={hasError}
              disabled={busy}
            />
          )}
        />
      </div>

      <FormField
        control={control}
        name="subject"
        label="Subject"
        required
        render={({ field, hasError, id }) => (
          <Input
            {...field}
            id={id}
            placeholder="Google Sheets sync, security question, or partnership"
            leftSlot={<MessageSquare className="h-4 w-4" />}
            hasError={hasError}
            disabled={busy}
          />
        )}
      />

      <FormField
        control={control}
        name="message"
        label="Message"
        required
        hint="Please avoid sharing account numbers or passwords."
        render={({ field, hasError, id }) => (
          <FieldWrapper label="" htmlFor={id} className="[&>label]:hidden">
            <textarea
              {...field}
              id={id}
              rows={5}
              disabled={busy}
              placeholder="Tell us how we can help..."
              className={`w-full rounded-xl bg-surface px-3.5 py-2.5 text-sm text-fg border placeholder:text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 resize-y ${
                hasError ? 'border-loss' : 'border-line'
              }`}
            />
          </FieldWrapper>
        )}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
        <p className="text-xs text-fg-muted">
          Protected by Upstash rate limiting (3 submissions/hour per IP).
        </p>
        <Button
          type="submit"
          variant="primary"
          size="md"
          loading={busy}
          leftIcon={<Send className="h-4 w-4" />}
        >
          Send message
        </Button>
      </div>
    </form>
  );
}
