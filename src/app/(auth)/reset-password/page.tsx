import Link from 'next/link';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { ResetPasswordForm } from '@/modules/auth/components/reset-password-form';

export const metadata = {
  title: 'Reset Password',
  description: 'Set a new strong password for your FinFlow account.',
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      pageKey="resetPassword"
      footer={
        <>
          Need a fresh reset link?{' '}
          <Link href={ROUTES.FORGOT_PASSWORD} className="font-medium text-accent hover:underline">
            Request another email
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
