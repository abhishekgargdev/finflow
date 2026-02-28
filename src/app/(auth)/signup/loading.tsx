import { AuthPageSkeleton } from '@/modules/auth/components/auth-page-skeleton';

export default function SignupLoading() {
  return <AuthPageSkeleton fields={4} maxWidth="lg" />;
}
