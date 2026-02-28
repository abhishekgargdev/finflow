import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthRouteLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-canvas text-fg">{children}</div>;
}
