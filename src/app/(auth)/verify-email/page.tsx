import Link from 'next/link';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { VerifyEmailView } from '@/modules/auth/components/verify-email-view';

export const metadata = {
  title: 'Verify Email',
  description: 'Verify your FinFlow email address to complete account security setup.',
};

export default function VerifyEmailPage() {
  return (
    <AuthShell
      pageKey="verifyEmail"
      footer={
        <>
          Ready to continue?{' '}
          <Link href={ROUTES.LOGIN} className="font-medium text-accent hover:underline">
            Return to sign in
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton fields={1} />}>
        <VerifyEmailView />
      </Suspense>
    </AuthShell>
  );
}
