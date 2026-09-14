import { redirect } from 'next/navigation';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { CtaBand, PricingShowcase, SectionHeader } from '@/components/public';
import { ROUTES } from '@/constants/routes';
import { PRICING_CONTENT } from '@/content/pricing';
import { isPricingEnabled } from '@/content/site';
import { buildPageMetadata } from '@/lib/seo';
import { getEffectiveFeatureFlags } from '@/modules/admin/flags';

export const dynamic = 'force-dynamic';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Pricing — Simple Plans for Personal Finance',
    description:
      'Compare FinFlow Free and Pro plans. Start free with full ledger accuracy and upgrade for automated Google Sheets sync, portfolio refresh, and higher AI quotas.',
    path: ROUTES.PRICING,
    ogSection: 'Pricing',
  });
}

export default async function PricingPage() {
  const flags = await getEffectiveFeatureFlags();
  if (!isPricingEnabled() && !flags.showPricingPage) {
    redirect(ROUTES.FEATURES);
  }
  if (!flags.showPricingPage) {
    redirect(ROUTES.FEATURES);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-16">
      <div className="flex flex-col items-center gap-6">
        <IllustrationFrame size="md" tone="accent">
          <Illustration
            name="wallet"
            alt="Transparent FinFlow plans for personal finance workspaces"
            size="md"
          />
        </IllustrationFrame>
        <SectionHeader
          as="h1"
          align="center"
          kicker={PRICING_CONTENT.kicker}
          title={PRICING_CONTENT.title}
          description={PRICING_CONTENT.subtitle}
        />
      </div>

      <PricingShowcase
        plans={PRICING_CONTENT.plans}
        comparison={PRICING_CONTENT.comparison}
      />

      <CtaBand
        title="Questions about plans or self-hosting?"
        description="Read our FAQ or send us a note directly — no sales scripts, just clear engineering answers."
        primaryCta={{ label: 'Contact us', href: ROUTES.CONTACT }}
        secondaryCta={{ label: 'Read FAQ', href: ROUTES.FAQ }}
      />
    </div>
  );
}
