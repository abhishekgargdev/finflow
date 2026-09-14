import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { CtaBand, FaqAccordion, SectionHeader } from '@/components/public';
import { ROUTES } from '@/constants/routes';
import { FAQ_ITEMS } from '@/content/faq';
import { buildFaqJsonLd, buildPageMetadata, serializeJsonLd } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'FAQ — Frequently Asked Questions',
    description:
      'Answers to common questions about FinFlow security, currencies, XIRR investment tracking, Google Sheets sync, AI privacy, and offline mobile usage.',
    path: ROUTES.FAQ,
    ogSection: 'FAQ',
  });
}

export default function FaqPage() {
  const faqJsonLd = serializeJsonLd(buildFaqJsonLd(FAQ_ITEMS));

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: faqJsonLd }}
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
        <div className="md:col-span-8">
          <SectionHeader
            as="h1"
            kicker="Help & Answers"
            title="Frequently asked questions."
            description="Search across security, AI privacy, multi-currency accounting, Google Sheets sync, and offline PWA behavior."
          />
        </div>
        <div className="md:col-span-4 flex justify-start md:justify-end">
          <IllustrationFrame size="md" tone="info">
            <Illustration
              name="helpGuide"
              alt="FinFlow frequently asked questions guide"
              size="lg"
            />
          </IllustrationFrame>
        </div>
      </div>

      <FaqAccordion items={FAQ_ITEMS} searchable showCategories />

      <CtaBand
        title="Still have a specific question?"
        description="Send us a note directly and we will get back to you with a clear answer."
        primaryCta={{ label: 'Contact support', href: ROUTES.CONTACT }}
        secondaryCta={{ label: 'Create free account', href: ROUTES.SIGNUP }}
      />
    </div>
  );
}
