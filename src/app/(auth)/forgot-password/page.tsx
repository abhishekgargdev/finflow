import Link from 'next/link';
import { ROUTES } from '@/constants/routes';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { ForgotPasswordForm } from '@/modules/auth/components/forgot-password-form';

export const metadata = {
  title: 'Forgot Password',
  description: 'Request a secure single-use password reset link for your FinFlow account.',
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      pageKey="forgotPassword"
      footer={
        <>
          Remembered your password?{' '}
          <Link href={ROUTES.LOGIN} className="font-medium text-accent hover:underline">
            Back to sign in
          </Link>
        </>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
