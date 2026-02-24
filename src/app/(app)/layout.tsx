import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { PageTransition } from '@/components/loaders';

export default function AuthenticatedAppLayout({
  children,
  modal,
}: {
  children: ReactNode;
  modal: ReactNode;
}) {
  return (
    <AppShell>
      <PageTransition>{children}</PageTransition>
      {modal}
    </AppShell>
  );
}
