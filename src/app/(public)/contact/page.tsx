import { Clock, Mail, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { ContactForm, SectionHeader } from '@/components/public';
import { ROUTES } from '@/constants/routes';
import { SITE_META } from '@/content/site';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Contact FinFlow',
    description:
      'Reach the FinFlow team with questions about features, Google Sheets sync, security, or partnerships.',
    path: ROUTES.CONTACT,
    ogSection: 'Contact',
  });
}

export default function ContactPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-12">
      <SectionHeader
        as="h1"
        kicker="Get in Touch"
        title="Questions, feedback, or security inquiries."
        description="Send a message below and we will email an instant confirmation along with a follow-up from our team."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8">
          <ContactForm />
        </div>

        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-line bg-surface/80 p-6 space-y-5">
            <div className="flex items-start gap-3">
              <Mail className="h-5 w-5 text-accent shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-fg">Direct Email</h2>
                <p className="text-xs text-fg-secondary">{SITE_META.supportEmail}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-4 border-t border-line">
              <Clock className="h-5 w-5 text-accent shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-fg">Response Window</h2>
                <p className="text-xs text-fg-secondary">
                  Typically within 1–2 business days for general inquiries.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-4 border-t border-line">
              <ShieldCheck className="h-5 w-5 text-gain shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-fg">Quick Answers</h2>
                <p className="text-xs text-fg-secondary">
                  Looking for setup help? Browse our{' '}
                  <Link href={ROUTES.FAQ} className="text-accent hover:underline">
                    searchable FAQ
                  </Link>{' '}
                  or{' '}
                  <Link href={ROUTES.SECURITY} className="text-accent hover:underline">
                    Security overview
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
