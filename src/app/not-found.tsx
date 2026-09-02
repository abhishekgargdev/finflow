import { ArrowLeft, LayoutDashboard } from 'lucide-react';
import Link from 'next/link';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

export default function NotFoundPage() {
  return (
    <main className="min-h-dvh flex items-center justify-center p-6 bg-canvas text-fg">
      <div className="max-w-md w-full rounded-2xl glass-elevated p-8 text-center space-y-5">
        <div className="flex justify-center">
          <IllustrationFrame size="md" tone="accent">
            <Illustration name="searchNotFound" size="md" decorative />
          </IllustrationFrame>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-accent tabular-nums">404 · Not Found</p>
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            This page doesn&apos;t exist
          </h1>
          <p className="text-sm text-fg-secondary leading-relaxed">
            The link may have moved or expired. Head back to FinFlow&apos;s home page or jump
            directly into your workspace.
          </p>
        </div>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link href={ROUTES.HOME} className={buttonVariants({ variant: 'primary', size: 'md' })}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </Link>
          <Link
            href={ROUTES.DASHBOARD}
            className={buttonVariants({ variant: 'secondary', size: 'md' })}
          >
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            Open Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
