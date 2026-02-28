import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { TwoFactorChallengeForm } from '@/modules/auth/components/two-factor-challenge-form';

export const metadata: Metadata = {
  title: 'Two-Factor Verification',
  description: 'Verify your 6-digit authenticator code to access FinFlow.',
};

export default function TwoFactorChallengePage() {
  return (
    <AuthShell
      pageKey="twoFactor"
      footer={
        <Link
          href={ROUTES.LOGIN}
          className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to sign in
        </Link>
      }
    >
      <Suspense fallback={<FormSkeleton fields={1} />}>
        <TwoFactorChallengeForm />
      </Suspense>
    </AuthShell>
  );
}
