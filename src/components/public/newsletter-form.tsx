'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useNewsletterSubscribeMutation } from '@/modules/marketing/hooks';
import { newsletterSubscribeSchema, type NewsletterSubscribeInput } from '@/modules/marketing/schema';
import { z } from 'zod';

const newsletterFormSchema = z.object({
  email: newsletterSubscribeSchema.shape.email,
  website: z.string().max(200),
});

type NewsletterFormValues = z.infer<typeof newsletterFormSchema>;

export interface NewsletterFormProps {
  source?: 'footer' | 'landing' | 'blog';
  compact?: boolean;
  className?: string;
}

export function NewsletterForm({
  source = 'footer',
  compact = false,
  className,
}: NewsletterFormProps) {
  const subscribeMutation = useNewsletterSubscribeMutation();
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<NewsletterFormValues>({
    resolver: zodResolver(newsletterFormSchema),
    defaultValues: { email: '', website: '' },
  });

  const busy = isSubmitting || subscribeMutation.isPending;

  const onSubmit = async (values: NewsletterFormValues) => {
    const payload: NewsletterSubscribeInput = {
      email: values.email,
      source,
      website: values.website,
    };
    const result = await subscribeMutation.mutateAsync(payload);
    setConfirmationMessage(result.message);
    reset();
  };

  if (confirmationMessage) {
    return (
      <div
        role="status"
        className={cn(
          'rounded-xl border border-gain/30 bg-gain-soft/60 px-4 py-3 text-sm text-fg flex items-start gap-2.5',
          className,
        )}
      >
        <CheckCircle2 className="h-4 w-4 text-gain shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">{confirmationMessage}</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className={cn('space-y-2', className)}
    >
      {/* Hidden honeypot input for automated spam bots */}
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
        {...register('website')}
      />

      <div className={cn('flex gap-2', compact ? 'flex-col sm:flex-row' : 'flex-col sm:flex-row')}>
        <div className="flex-1 min-w-0">
          <label htmlFor={`newsletter-email-${source}`} className="sr-only">
            Email address
          </label>
          <Input
            id={`newsletter-email-${source}`}
            type="email"
            autoComplete="email"
            placeholder="you@domain.com"
            leftSlot={<Mail className="h-4 w-4" />}
            hasError={Boolean(errors.email)}
            disabled={busy}
            {...register('email')}
          />
        </div>
        <Button type="submit" variant="primary" loading={busy} className="shrink-0">
          Subscribe
        </Button>
      </div>

      {errors.email?.message ? (
        <p className="text-xs text-loss" role="alert">
          {errors.email.message}
        </p>
      ) : (
        <p className="text-xs text-fg-muted">
          Double opt-in release notes &amp; finance guides. Unsubscribe in one click.
        </p>
      )}
    </form>
  );
}
