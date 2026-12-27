import {
  ArrowRight,
  Check,
  FileSpreadsheet,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import {
  CtaBand,
  FaqAccordion,
  FeatureCard,
  Hero,
  MarketingIcon,
  NewsletterForm,
  PwaInstallCta,
  ScrollReveal,
  SectionHeader,
  StepTimeline,
  TestimonialCard,
} from '@/components/public';
import { AppImage } from '@/components/ui/app-image';
import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { FAQ_ITEMS } from '@/content/faq';
import {
  AI_SHOWCASE,
  FINAL_CTA,
  HOW_IT_WORKS_STEPS,
  INVESTMENTS_SHOWCASE,
  MODULE_GRID_ITEMS,
  PWA_SECTION,
  SECURITY_SECTION,
  SHEETS_SHOWCASE,
  STATS_STRIP,
  TESTIMONIALS,
} from '@/content/landing';
import { buildFaqJsonLd, buildPageMetadata, serializeJsonLd } from '@/lib/seo';
import { cn } from '@/lib/utils';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'FinFlow — Private Personal Finance Management PWA',
    description:
      'Track multi-currency accounts, expenses, budgets, loans, investments with XIRR, Google Sheets sync, and grounded AI insights in one offline-ready workspace.',
    path: ROUTES.HOME,
    ogSection: 'Personal Finance PWA',
  });
}

export default function MarketingHomePage() {
  const featuredFaq = FAQ_ITEMS.slice(0, 6);
  const faqJsonLd = serializeJsonLd(buildFaqJsonLd(featuredFaq));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd }} />

      {/* 1. Hero */}
      <Hero />

      {/* 2. Stats Strip */}
      <section aria-label="Platform highlights" className="border-y border-line bg-surface/40">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <dl className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STATS_STRIP.map((stat) => (
              <div key={stat.label} className="space-y-1">
                <dt className="text-xs text-fg-muted">{stat.label}</dt>
                <dd className="text-2xl font-semibold tracking-tight text-fg tabular-nums sm:text-3xl">
                  {stat.value}
                </dd>
                <p className="text-xs leading-relaxed text-fg-secondary">{stat.note}</p>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* 3. Asymmetric Module Feature Grid */}
      <section className="py-20 lg:py-24">
        <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
          <SectionHeader
            kicker="Complete Personal Finance Suite"
            title="Every financial workflow connected to one exact ledger."
            description="No more stitching together expense apps, brokerage trackers, loan spreadsheets, and cloud folders."
            action={
              <Link
                href={ROUTES.FEATURES}
                className={cn(buttonVariants({ variant: 'secondary', size: 'md' }))}
              >
                Explore all modules
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {MODULE_GRID_ITEMS.map((item, idx) => (
              <ScrollReveal
                key={item.id}
                delay={Math.min(idx * 0.04, 0.24)}
                className={cn(item.spanWide && 'md:col-span-2')}
              >
                <FeatureCard item={item} className="h-full" />
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* 4. How it Works (3 Steps) */}
      <section className="border-t border-line bg-surface/30 py-20 lg:py-24">
        <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
          <SectionHeader
            kicker="How FinFlow Works"
            title="From scattered bank statements to complete clarity in three steps."
            action={
              <Link
                href={ROUTES.HOW_IT_WORKS}
                className={cn(buttonVariants({ variant: 'ghost', size: 'md' }))}
              >
                View full walkthrough
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />
          <StepTimeline steps={HOW_IT_WORKS_STEPS} orientation="horizontal" />
        </div>
      </section>

      {/* 5. AI Financial Advisor Showcase */}
      <section className="border-t border-line py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <ScrollReveal className="flex flex-col justify-between space-y-6 lg:col-span-6">
              <div className="space-y-4">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {AI_SHOWCASE.kicker}
                </p>
                <h2 className="text-2xl font-semibold tracking-tight [text-wrap:balance] text-fg sm:text-3xl lg:text-4xl">
                  {AI_SHOWCASE.title}
                </h2>
                <p className="text-base leading-relaxed text-fg-secondary">
                  {AI_SHOWCASE.description}
                </p>
              </div>

              <ul className="space-y-3">
                {AI_SHOWCASE.capabilities.map((cap) => (
                  <li key={cap} className="flex items-start gap-2.5 text-sm text-fg-secondary">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-gain" aria-hidden="true" />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>

              <p className="border-t border-line pt-4 text-xs text-fg-muted">
                {AI_SHOWCASE.disclaimer}
              </p>
            </ScrollReveal>

            <ScrollReveal delay={0.08} className="flex flex-col gap-5 lg:col-span-6">
              <AppImage
                imageKey="aiAdvisor"
                alt="FinFlow grounded AI financial analysis glass architecture"
                sizes="(max-width: 1024px) 100vw, 50vw"
              >
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <div className="pointer-events-none absolute right-5 bottom-4 left-5 text-white">
                  <p className="text-xs text-slate-300">Provider-agnostic · PII redacted</p>
                  <p className="mt-0.5 text-sm font-medium">
                    Gemini key rotation · xAI Grok · NVIDIA NIM
                  </p>
                </div>
              </AppImage>

              <div className="space-y-4 rounded-2xl border border-line bg-surface/85 p-5 sm:p-6">
                <div className="space-y-1">
                  <p className="text-xs text-fg-muted">Sample prompt</p>
                  <p className="text-sm font-medium text-fg">
                    &ldquo;{AI_SHOWCASE.sampleExchange.question}&rdquo;
                  </p>
                </div>
                <div className="space-y-1.5 border-t border-line pt-3">
                  <p className="text-xs font-medium text-accent">Grounded response</p>
                  <p className="text-sm leading-relaxed text-fg-secondary">
                    {AI_SHOWCASE.sampleExchange.answer}
                  </p>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 6. Investments & XIRR Showcase */}
      <section className="border-t border-line bg-surface/30 py-20 lg:py-24">
        <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6 lg:px-8">
          <SectionHeader
            kicker={INVESTMENTS_SHOWCASE.kicker}
            title={INVESTMENTS_SHOWCASE.title}
            description={INVESTMENTS_SHOWCASE.description}
          />

          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
              {INVESTMENTS_SHOWCASE.metrics.map((metric) => (
                <div
                  key={metric.label}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-line bg-surface/85 p-5"
                >
                  <p className="text-xs text-fg-muted">{metric.label}</p>
                  <div>
                    <p className="text-2xl font-semibold text-fg tabular-nums">{metric.value}</p>
                    <p className="mt-1 text-xs font-medium text-gain tabular-nums">
                      {metric.delta}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col justify-between gap-5 rounded-2xl border border-line bg-surface/85 p-6 lg:col-span-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-fg">
                <TrendingUp className="h-4 w-4 text-gain" aria-hidden="true" />
                <span>Built for real SIP &amp; multi-asset portfolios</span>
              </div>
              <ul className="space-y-2.5">
                {INVESTMENTS_SHOWCASE.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-fg-secondary">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-gain" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Import / Export & Google Sheets Sync */}
      <section className="border-t border-line py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <ScrollReveal className="space-y-6 lg:col-span-6">
              <div className="space-y-3">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  {SHEETS_SHOWCASE.kicker}
                </p>
                <h2 className="text-2xl font-semibold tracking-tight [text-wrap:balance] text-fg sm:text-3xl lg:text-4xl">
                  {SHEETS_SHOWCASE.title}
                </h2>
                <p className="text-base leading-relaxed text-fg-secondary">
                  {SHEETS_SHOWCASE.description}
                </p>
              </div>

              <ul className="space-y-3">
                {SHEETS_SHOWCASE.guarantees.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-fg-secondary">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-gain" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </ScrollReveal>

            <ScrollReveal delay={0.08} className="lg:col-span-6">
              <div className="space-y-5 rounded-2xl border border-line bg-surface/85 p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                  <div>
                    <p className="text-sm font-semibold text-fg">
                      FinFlow Data.xlsx / Google Sheet
                    </p>
                    <p className="mt-0.5 text-xs text-fg-muted">
                      Least-privilege scopes: spreadsheets + drive.file
                    </p>
                  </div>
                  <span className="text-xs font-medium text-gain">9 synced tabs</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {SHEETS_SHOWCASE.tabs.map((tab, idx) => (
                    <div
                      key={tab}
                      className={cn(
                        'rounded-xl border px-3 py-2.5 text-xs font-medium',
                        idx === 0
                          ? 'border-accent/50 bg-accent-soft text-accent'
                          : 'border-line bg-surface-subtle/60 text-fg-secondary',
                      )}
                    >
                      {tab}
                    </div>
                  ))}
                </div>

                <p className="text-xs leading-relaxed text-fg-muted">
                  Includes frozen bold headers, currency formatting, auto-resized columns, summary
                  formulas, and a built-in financial chart.
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 8. Security & Privacy Section */}
      <section className="border-t border-line bg-surface/30 py-20 lg:py-24">
        <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-6">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {SECURITY_SECTION.kicker}
              </p>
              <h2 className="text-2xl font-semibold tracking-tight [text-wrap:balance] text-fg sm:text-3xl lg:text-4xl">
                {SECURITY_SECTION.title}
              </h2>
              <p className="text-base leading-relaxed text-fg-secondary">
                {SECURITY_SECTION.description}
              </p>
              <div>
                <Link
                  href={ROUTES.SECURITY}
                  className={cn(buttonVariants({ variant: 'secondary', size: 'md' }))}
                >
                  Read security architecture
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <AppImage
                imageKey="securityVault"
                alt="FinFlow layered cryptographic security vault architecture"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SECURITY_SECTION.pillars.map((pillar) => (
              <div
                key={pillar.title}
                className="space-y-3 rounded-2xl border border-line bg-surface/80 p-5"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <MarketingIcon name={pillar.icon} className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-fg">{pillar.title}</h3>
                <p className="text-xs leading-relaxed text-fg-secondary">{pillar.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. PWA Install on Your Phone Section */}
      <section className="border-t border-line py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <ScrollReveal className="lg:col-span-5">
              <AppImage
                imageKey="mobilePwa"
                alt="FinFlow installed as a mobile Progressive Web App"
                sizes="(max-width: 1024px) 100vw, 42vw"
              />
            </ScrollReveal>

            <ScrollReveal delay={0.08} className="space-y-6 lg:col-span-7">
              <div className="space-y-3">
                <p className="text-xs font-medium text-accent">{PWA_SECTION.kicker}</p>
                <h2 className="text-2xl font-semibold tracking-tight [text-wrap:balance] text-fg sm:text-3xl lg:text-4xl">
                  {PWA_SECTION.title}
                </h2>
                <p className="text-base leading-relaxed text-fg-secondary">
                  {PWA_SECTION.description}
                </p>
              </div>

              <ul className="space-y-2.5">
                {PWA_SECTION.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-fg-secondary">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-gain" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <PwaInstallCta />
                <Link
                  href={ROUTES.OFFLINE}
                  className={cn(buttonVariants({ variant: 'ghost', size: 'md' }))}
                >
                  Preview offline queue
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 10. Workflow Outcomes */}
      <section className="border-t border-line bg-surface/30 py-20 lg:py-24">
        <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
          <SectionHeader
            kicker="Built for Everyday Clarity"
            title="Designed for everyday discipline, not vanity charts."
            description="See how FinFlow brings daily cash flow, offline capture, and shared settlements into a single routine."
          />
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((item) => (
              <TestimonialCard key={item.name} item={item} />
            ))}
          </div>
        </div>
      </section>

      {/* 11. FAQ Accordion + Newsletter */}
      <section className="border-t border-line py-20 lg:py-24">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-6 lg:col-span-5">
            <SectionHeader
              kicker="Frequently Asked Questions"
              title="Straight answers on privacy, data ownership, and offline sync."
            />
            <Link
              href={ROUTES.FAQ}
              className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
            >
              Search all questions
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

            <div className="space-y-3 border-t border-line pt-6">
              <h3 className="text-sm font-semibold text-fg">Get product release updates</h3>
              <p className="text-xs leading-relaxed text-fg-secondary">
                Receive monthly engineering changelogs and personal finance workflow guides.
              </p>
              <NewsletterForm source="landing" />
            </div>
          </div>

          <div className="lg:col-span-7">
            <FaqAccordion items={featuredFaq} />
          </div>
        </div>
      </section>

      {/* 12. Final CTA Band */}
      <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <CtaBand
          title={FINAL_CTA.title}
          description={FINAL_CTA.description}
          primaryCta={FINAL_CTA.primaryCta}
          secondaryCta={FINAL_CTA.secondaryCta}
        />
      </div>
    </>
  );
}
