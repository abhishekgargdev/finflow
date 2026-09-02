'use client';

import { Home, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Button, buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

export default function SegmentErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-[70dvh] flex items-center justify-center p-6 bg-canvas text-fg">
      <div className="max-w-md w-full rounded-2xl glass-elevated p-8 text-center space-y-5">
        <div className="flex justify-center">
          <IllustrationFrame size="md" tone="loss">
            <Illustration name="serverError" size="md" decorative />
          </IllustrationFrame>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-loss tabular-nums">500 · Unexpected Error</p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg">Something went wrong</h1>
          <p className="text-sm text-fg-secondary leading-relaxed">
            {error.message || 'An unexpected server or rendering error occurred. Please retry.'}
          </p>
          {error.digest ? (
            <p className="text-xs text-fg-muted font-mono">Reference: {error.digest}</p>
          ) : null}
        </div>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="primary"
            size="md"
            leftIcon={<RotateCcw className="h-4 w-4" />}
            onClick={reset}
          >
            Try again
          </Button>
          <Link href={ROUTES.HOME} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
            <Home className="h-4 w-4" aria-hidden="true" />
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
