import { Check, Mail } from 'lucide-react';
import Link from 'next/link';
import { CtaBand, MarketingIcon, ScrollReveal, SectionHeader } from '@/components/public';
import { AppImage } from '@/components/ui/app-image';
import { ROUTES } from '@/constants/routes';
import { SECURITY_PAGE_CONTENT } from '@/content/about-security';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Security & Privacy Architecture',
    description:
      'Learn how FinFlow protects personal finance data with HttpOnly JWT rotation, TOTP 2FA, AES-256-GCM token encryption, ACID transactions, and PII scrubbing.',
    path: ROUTES.SECURITY,
    ogSection: 'Security',
  });
}

export default function SecurityPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6">
          <SectionHeader
            as="h1"
            kicker={SECURITY_PAGE_CONTENT.kicker}
            title={SECURITY_PAGE_CONTENT.title}
            description={SECURITY_PAGE_CONTENT.intro}
          />
        </div>
        <div className="lg:col-span-6">
          <AppImage
            imageKey="securityVault"
            alt="FinFlow security vault architecture"
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {SECURITY_PAGE_CONTENT.controls.map((control, idx) => (
          <ScrollReveal key={control.title} delay={idx * 0.05}>
            <article className="h-full rounded-2xl border border-line bg-surface/85 p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <MarketingIcon name={control.icon} className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-fg-muted">{control.category}</p>
                  <h2 className="text-lg font-semibold text-fg">{control.title}</h2>
                </div>
              </div>

              <ul className="space-y-2.5">
                {control.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-fg-secondary">
                    <Check className="h-4 w-4 text-gain shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          </ScrollReveal>
        ))}
      </div>

      <section className="rounded-2xl border border-line bg-surface/70 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-fg">Responsible vulnerability disclosure</h2>
          <p className="text-sm text-fg-secondary">
            Found a potential security issue? Report it directly to{' '}
            <a
              href={`mailto:${SECURITY_PAGE_CONTENT.disclosureEmail}`}
              className="text-accent hover:underline"
            >
              {SECURITY_PAGE_CONTENT.disclosureEmail}
            </a>{' '}
            or via our Contact page.
          </p>
        </div>
        <Link
          href={ROUTES.CONTACT}
          className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline shrink-0"
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
          Contact Security Team
        </Link>
      </section>

      <CtaBand
        title="Own your financial records with transparent security."
        description="Review our Privacy Policy or create your private workspace in under a minute."
        primaryCta={{ label: 'Get started free', href: ROUTES.SIGNUP }}
        secondaryCta={{ label: 'Read Privacy Policy', href: ROUTES.PRIVACY }}
      />
    </div>
  );
}
