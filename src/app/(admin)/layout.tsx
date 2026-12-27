import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { verifySessionToken } from '@/lib/auth';
import { hasRole } from '@/lib/rbac';
import { AdminShell } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'Admin Console',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const token = cookieStore.get(APP_CONFIG.SESSION_COOKIE_NAME)?.value;
  const user = token ? await verifySessionToken(token) : null;

  if (!user) {
    redirect(`${ROUTES.LOGIN}?next=${encodeURIComponent(ROUTES.ADMIN)}`);
  }

  if (!hasRole(user, 'admin')) {
    redirect(`${ROUTES.DASHBOARD}?notice=admin_required`);
  }

  return (
    <AdminShell adminEmail={user.email} adminName={user.name}>
      {children}
    </AdminShell>
  );
}
