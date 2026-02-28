'use client';

import { ArrowRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

function getSafeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return ROUTES.DASHBOARD;
  }
  return raw;
}

export function SessionExpiredView() {
  const searchParams = useSearchParams();
  const nextPath = getSafeNext(searchParams.get('next'));
  const loginHref = `${ROUTES.LOGIN}?next=${encodeURIComponent(nextPath)}`;

  return (
    <div className="space-y-4 w-full min-w-0">
      <div className="rounded-xl border border-line bg-surface-subtle/50 p-4 flex items-start gap-3 text-xs text-fg-secondary leading-relaxed">
        <ShieldCheck className="h-4 w-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          Your encrypted access token expired or was revoked after a password change. Any unsaved
          offline quick-add items remain safely queued on this device.
        </p>
      </div>

      <div className="flex flex-col gap-2.5 pt-1">
        <Link
          href={loginHref}
          className={cn(
            buttonVariants({ variant: 'primary', size: 'md' }),
            'w-full h-11 min-h-[44px] bg-gradient-to-r from-accent to-accent-hover shadow-glow',
          )}
        >
          <span>Sign In Again</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>

        <Link
          href={ROUTES.HOME}
          className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full')}
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}
