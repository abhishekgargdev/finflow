import { Suspense } from 'react';
import { NewsletterTokenAction } from '@/components/public/newsletter-token-action';
import { ROUTES } from '@/constants/routes';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Confirm Newsletter Subscription',
    description: 'Complete double opt-in confirmation for FinFlow updates.',
    path: ROUTES.NEWSLETTER_CONFIRM,
    noIndex: true,
  });
}

export default function NewsletterConfirmPage() {
  return (
    <Suspense fallback={<div className="py-24 text-center text-sm text-fg-muted">Confirming...</div>}>
      <NewsletterTokenAction mode="confirm" />
    </Suspense>
  );
}
