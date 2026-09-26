import type { Metadata } from 'next';
import { Suspense } from 'react';
import {
  OnboardingWizard,
  OnboardingWizardSkeleton,
} from '@/modules/onboarding/components/onboarding-wizard';

export const metadata: Metadata = {
  title: 'Workspace Setup',
  description:
    'Guided 8-step onboarding wizard to configure currency, starter accounts, categories, budget style, savings goal, PWA install, and optional Demo Mode.',
};

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingWizardSkeleton />}>
      <OnboardingWizard />
    </Suspense>
  );
}
