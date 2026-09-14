import { Suspense } from 'react';
import { NewsletterTokenAction } from '@/components/public/newsletter-token-action';
import { ROUTES } from '@/constants/routes';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Unsubscribe from Newsletter',
    description: 'Manage your FinFlow newsletter preference.',
    path: ROUTES.NEWSLETTER_UNSUBSCRIBE,
    noIndex: true,
  });
}

export default function NewsletterUnsubscribePage() {
  return (
    <Suspense fallback={<div className="py-24 text-center text-sm text-fg-muted">Updating...</div>}>
      <NewsletterTokenAction mode="unsubscribe" />
    </Suspense>
  );
}
