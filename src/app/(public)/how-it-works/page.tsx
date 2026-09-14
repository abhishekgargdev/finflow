import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { CtaBand, SectionHeader, StepTimeline } from '@/components/public';
import { ROUTES } from '@/constants/routes';
import { FINAL_CTA, HOW_IT_WORKS_STEPS } from '@/content/landing';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'How It Works — Getting Started with FinFlow',
    description:
      'Set up accounts, import history, record daily transactions online or offline, and sync all nine modules to Google Sheets in three clean steps.',
    path: ROUTES.HOW_IT_WORKS,
    ogSection: 'Workflow',
  });
}

export default function HowItWorksPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-8">
          <SectionHeader
            as="h1"
            kicker="Three-Step Workflow"
            title="How FinFlow turns daily entries into clear financial decisions."
            description="Built to feel effortless on day one and stay dependable years into your financial archive."
          />
        </div>
        <div className="lg:col-span-4 flex justify-start lg:justify-end">
          <IllustrationFrame size="md" tone="info">
            <Illustration
              name="insightsChart"
              alt="Three-step workflow from account setup to financial insights"
              size="lg"
            />
          </IllustrationFrame>
        </div>
      </div>

      <StepTimeline steps={HOW_IT_WORKS_STEPS} orientation="vertical" />

      <CtaBand
        title="Ready to move past fragmented spreadsheets?"
        description="Create your FinFlow account free and start with pre-seeded categories and a ready-to-use ledger."
        primaryCta={FINAL_CTA.primaryCta}
        secondaryCta={{ label: 'Explore features', href: ROUTES.FEATURES }}
      />
    </div>
  );
}
