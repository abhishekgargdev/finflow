import { Illustration, IllustrationFrame, type IllustrationKey } from '@/components/illustrations';
import { CtaBand, ScrollReveal, SectionHeader } from '@/components/public';
import { ROUTES } from '@/constants/routes';
import { ABOUT_CONTENT } from '@/content/about-security';
import { FINAL_CTA } from '@/content/landing';
import { buildPageMetadata } from '@/lib/seo';

const PRINCIPLE_ILLUSTRATIONS: readonly IllustrationKey[] = [
  'wallet',
  'securityShield',
  'documents',
  'mobilePwaPhone',
];

export function generateMetadata() {
  return buildPageMetadata({
    title: 'About FinFlow — Craftsmanship for Personal Finance',
    description:
      'Why we built FinFlow on integer minor-unit accounting, portable exports, strict privacy boundaries, and offline-first speed.',
    path: ROUTES.ABOUT,
    ogSection: 'About',
  });
}

export default function AboutPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-8">
          <SectionHeader
            as="h1"
            kicker={ABOUT_CONTENT.kicker}
            title={ABOUT_CONTENT.title}
            description={ABOUT_CONTENT.intro}
          />
        </div>
        <div className="lg:col-span-4 flex justify-start lg:justify-end">
          <IllustrationFrame size="md" tone="accent">
            <Illustration
              name="assetVault"
              alt="FinFlow durable architecture and personal ledger principles"
              size="lg"
            />
          </IllustrationFrame>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {ABOUT_CONTENT.principles.map((item, idx) => {
          const illKey = PRINCIPLE_ILLUSTRATIONS[idx % PRINCIPLE_ILLUSTRATIONS.length];
          return (
            <ScrollReveal key={item.index} delay={idx * 0.05}>
              <article className="h-full rounded-2xl border border-line bg-surface/80 p-6 sm:p-7 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <IllustrationFrame size="sm" floating={false}>
                    <Illustration name={illKey} size="xs" decorative animated={false} />
                  </IllustrationFrame>
                  <p className="text-xs font-semibold text-accent tabular-nums">{item.index}.</p>
                </div>
                <h2 className="text-xl font-semibold tracking-tight text-fg">{item.title}</h2>
                <p className="text-sm text-fg-secondary leading-relaxed">{item.description}</p>
              </article>
            </ScrollReveal>
          );
        })}
      </div>

      <section className="rounded-2xl border border-line bg-surface/60 p-6 sm:p-8 space-y-2">
        <h2 className="text-base font-semibold text-fg">Company &amp; Verification Note</h2>
        <p className="text-sm text-fg-secondary leading-relaxed">{ABOUT_CONTENT.teamNote}</p>
      </section>

      <CtaBand
        title={FINAL_CTA.title}
        description={FINAL_CTA.description}
        primaryCta={FINAL_CTA.primaryCta}
        secondaryCta={{ label: 'Review security model', href: ROUTES.SECURITY }}
      />
    </div>
  );
}
