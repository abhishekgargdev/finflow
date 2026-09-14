import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import {
  Illustration,
  IllustrationFrame,
  type IllustrationKey,
} from '@/components/illustrations';
import { CtaBand, MarketingIcon, ScrollReveal, SectionHeader } from '@/components/public';
import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { FEATURE_MODULES } from '@/content/features';
import { FINAL_CTA } from '@/content/landing';
import { buildPageMetadata } from '@/lib/seo';
import { cn } from '@/lib/utils';

const FEATURE_ILLUSTRATION_BY_ID: Record<string, IllustrationKey> = {
  dashboard: 'heroDashboard',
  'expenses-income': 'expense',
  accounts: 'wallet',
  budgets: 'goalTarget',
  investments: 'investmentGrowth',
  loans: 'lendingHandshake',
  groups: 'groupSplit',
  advisor: 'aiOrb',
  documents: 'documents',
  sync: 'reports',
  pwa: 'mobilePwaPhone',
};

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Features — Every FinFlow Module in Detail',
    description:
      'Explore all 11 FinFlow modules: Dashboard, Expenses & Income, Accounts, Budgets, Investments & XIRR, Loans, Groups, AI Advisor, Document Vault, Google Sheets Sync, and Offline PWA.',
    path: ROUTES.FEATURES,
    ogSection: 'Features',
  });
}

export default function FeaturesPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-8">
          <SectionHeader
            as="h1"
            kicker="Platform Capabilities"
            title="Eleven integrated finance modules engineered to work as one."
            description="Every module shares the same integer minor-unit ledger, transactional balance guarantees, and portable export pipeline."
          />
        </div>
        <div className="lg:col-span-4 flex justify-start lg:justify-end">
          <IllustrationFrame size="lg" tone="accent">
            <Illustration
              name="heroDashboard"
              alt="Overview of FinFlow connected finance modules"
              size="xl"
            />
          </IllustrationFrame>
        </div>
      </div>

      <div className="space-y-12">
        {FEATURE_MODULES.map((mod, idx) => {
          const modIllustration = FEATURE_ILLUSTRATION_BY_ID[mod.id] ?? 'heroDashboard';
          return (
            <ScrollReveal key={mod.id} delay={0.04}>
              <section
                id={mod.id}
                className="scroll-mt-24 rounded-2xl border border-line bg-surface/80 p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className={cn('lg:col-span-7 space-y-5', idx % 2 === 1 && 'lg:order-2')}>
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                      <MarketingIcon name={mod.icon} className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-medium text-fg-muted tabular-nums">
                      {mod.index}. {mod.tagline}
                    </span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
                    {mod.title}
                  </h2>

                  <p className="text-sm sm:text-base text-fg-secondary leading-relaxed">
                    {mod.description}
                  </p>

                  <ul className="space-y-2.5 pt-1">
                    {mod.benefits.map((benefit) => (
                      <li key={benefit} className="flex items-start gap-2.5 text-sm text-fg-secondary">
                        <Check className="h-4 w-4 text-gain shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-2">
                    <Link
                      href={mod.ctaHref}
                      className={cn(buttonVariants({ variant: 'secondary', size: 'md' }))}
                    >
                      {mod.ctaLabel}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                <div className={cn('lg:col-span-5 space-y-4', idx % 2 === 1 && 'lg:order-1')}>
                  <div className="flex justify-center">
                    <IllustrationFrame size="sm" tone="accent" floating={false}>
                      <Illustration name={modIllustration} size="md" decorative animated={false} />
                    </IllustrationFrame>
                  </div>
                  <div className="rounded-xl border border-line bg-canvas/80 p-5 sm:p-6 space-y-4">
                  <div className="border-b border-line pb-3.5">
                    <p className="text-xs text-fg-muted">{mod.previewMetricLabel}</p>
                    <p className="text-2xl font-semibold text-fg tabular-nums mt-1">
                      {mod.previewMetricValue}
                    </p>
                  </div>
                  <div className="divide-y divide-line">
                    {mod.previewRows.map((row) => (
                      <div
                        key={row.label}
                        className="py-2.5 flex items-center justify-between gap-3 text-sm"
                      >
                        <span className="text-fg-secondary truncate">{row.label}</span>
                        <span
                          className={cn(
                            'font-medium tabular-nums shrink-0',
                            row.tone === 'gain'
                              ? 'text-gain'
                              : row.tone === 'loss'
                                ? 'text-loss'
                                : 'text-fg',
                          )}
                        >
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                  </div>
                </div>
              </section>
            </ScrollReveal>
          );
        })}
      </div>

      <CtaBand
        title={FINAL_CTA.title}
        description={FINAL_CTA.description}
        primaryCta={FINAL_CTA.primaryCta}
        secondaryCta={{ label: 'See how it works', href: ROUTES.HOW_IT_WORKS }}
      />
    </div>
  );
}
