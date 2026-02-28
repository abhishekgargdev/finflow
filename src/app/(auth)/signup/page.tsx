import Link from 'next/link';
import { ROUTES } from '@/constants/routes';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { SignupForm } from '@/modules/auth/components/signup-form';

export const metadata = {
  title: 'Create Account',
  description: 'Create your private FinFlow workspace with seeded categories and cash account.',
};

export default function SignupPage() {
  return (
    <AuthShell
      pageKey="signup"
      maxWidth="lg"
      footer={
        <>
          Already have an account?{' '}
          <Link href={ROUTES.LOGIN} className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm />
    </AuthShell>
  );
}
