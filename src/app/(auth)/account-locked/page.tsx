import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { AccountLockedView } from '@/modules/auth/components/account-locked-view';
import { AuthShell } from '@/modules/auth/components/auth-shell';

export const metadata: Metadata = {
  title: 'Account Temporarily Locked',
  description: 'Automatic security cooldown active for your FinFlow workspace.',
};

export default function AccountLockedPage() {
  return (
    <AuthShell
      pageKey="accountLocked"
      footer={
        <>
          Need assistance?{' '}
          <Link href={ROUTES.CONTACT} className="font-medium text-accent hover:underline">
            Contact support
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <AccountLockedView />
      </Suspense>
    </AuthShell>
  );
}
