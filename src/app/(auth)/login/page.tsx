import Link from 'next/link';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { LoginForm } from '@/modules/auth/components/login-form';

export const metadata = {
  title: 'Sign In',
  description: 'Sign in to your FinFlow personal finance workspace.',
};

export default function LoginPage() {
  return (
    <AuthShell
      pageKey="login"
      footer={
        <>
          New to FinFlow?{' '}
          <Link href={ROUTES.SIGNUP} className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
