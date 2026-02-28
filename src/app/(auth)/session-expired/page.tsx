import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { SessionExpiredView } from '@/modules/auth/components/session-expired-view';

export const metadata: Metadata = {
  title: 'Session Expired',
  description: 'Your FinFlow session timed out for security. Sign in again to continue.',
};

export default function SessionExpiredPage() {
  return (
    <AuthShell
      pageKey="sessionExpired"
      footer={
        <>
          New to FinFlow?{' '}
          <Link href={ROUTES.SIGNUP} className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton fields={1} />}>
        <SessionExpiredView />
      </Suspense>
    </AuthShell>
  );
}
