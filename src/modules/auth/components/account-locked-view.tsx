'use client';

import { ArrowRight, LifeBuoy } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { InlineAlert } from '@/modules/auth/components/inline-alert';

export function AccountLockedView() {
  const searchParams = useSearchParams();
  const rawSeconds = Number(searchParams.get('seconds') ?? '0');
  const rawMinutes = Number(searchParams.get('minutes') ?? '15');
  const countdownSeconds =
    Number.isFinite(rawSeconds) && rawSeconds > 0
      ? Math.min(rawSeconds, 3600)
      : Number.isFinite(rawMinutes) && rawMinutes > 0
        ? Math.min(rawMinutes * 60, 3600)
        : 900;

  return (
    <div className="space-y-4 w-full min-w-0">
      <InlineAlert
        variant="warning"
        title="Automatic security lockout"
        message="After 5 failed sign-in attempts, FinFlow pauses password sign-in briefly to protect your workspace from automated attacks."
        countdownSeconds={countdownSeconds}
      />

      <div className="rounded-xl border border-line bg-surface-subtle/50 p-4 space-y-2 text-xs text-fg-secondary leading-relaxed">
        <p className="font-medium text-fg">What you can do right now</p>
        <ul className="list-disc pl-4 space-y-1">
          <li>Wait for the cooldown above to finish before trying your password again.</li>
          <li>Reset your password immediately if you forgot it or suspect unauthorized access.</li>
          <li>Sign in with Google if your account is linked to Google OAuth.</li>
        </ul>
      </div>

      <div className="flex flex-col gap-2.5 pt-1">
        <Link
          href={ROUTES.FORGOT_PASSWORD}
          className={cn(
            buttonVariants({ variant: 'primary', size: 'md' }),
            'w-full h-11 min-h-[44px] bg-gradient-to-r from-accent to-accent-hover shadow-glow',
          )}
        >
          <span>Reset Password</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>

        <Link
          href={ROUTES.LOGIN}
          className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full')}
        >
          Back to Sign In
        </Link>

        <Link
          href={ROUTES.CONTACT}
          className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'w-full')}
        >
          <LifeBuoy className="h-4 w-4" aria-hidden="true" />
          <span>Contact Support</span>
        </Link>
      </div>
    </div>
  );
}
