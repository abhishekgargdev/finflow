'use client';

import { AlertCircle, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SectionLoader } from '@/components/loaders';
import { buttonVariants } from '@/components/ui/button';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';

export function NewsletterTokenAction({ mode }: { mode: 'confirm' | 'unsubscribe' }) {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [state, setState] = useState<{
    status: 'loading' | 'success' | 'error';
    email?: string;
    message: string;
  }>(() =>
    token
      ? {
          status: 'loading',
          message: mode === 'confirm' ? 'Confirming subscription…' : 'Updating preferences…',
        }
      : { status: 'error', message: 'Missing or invalid newsletter link token.' },
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    const endpoint =
      mode === 'confirm' ? API_ROUTES.NEWSLETTER_CONFIRM : API_ROUTES.NEWSLETTER_UNSUBSCRIBE;

    http
      .get<{ email: string }>(`${endpoint}?token=${encodeURIComponent(token)}`, {
        skipAuthRedirect: true,
      })
      .then((res) => {
        if (!active) return;
        setState({
          status: 'success',
          email: res.data.email,
          message:
            mode === 'confirm'
              ? `Your email (${res.data.email}) is now confirmed for FinFlow updates.`
              : `Your email (${res.data.email}) has been unsubscribed from FinFlow updates.`,
        });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setState({
          status: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'This link is invalid or has already expired.',
        });
      });

    return () => {
      active = false;
    };
  }, [mode, token]);

  return (
    <div className="max-w-lg mx-auto px-4 py-20">
      <div className="rounded-2xl border border-line bg-surface/85 p-8 text-center space-y-5">
        {state.status === 'loading' ? (
          <SectionLoader label={state.message} minHeightClass="min-h-[140px]" />
        ) : state.status === 'success' ? (
          <>
            <div className="mx-auto h-12 w-12 rounded-2xl bg-gain-soft text-gain flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-semibold text-fg">
              {mode === 'confirm' ? 'Subscription confirmed' : 'Unsubscribed'}
            </h1>
            <p className="text-sm text-fg-secondary leading-relaxed">{state.message}</p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link href={ROUTES.HOME} className={buttonVariants({ variant: 'primary', size: 'md' })}>
                Back to FinFlow
              </Link>
              <Link href={ROUTES.BLOG} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
                Read Blog
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="mx-auto h-12 w-12 rounded-2xl bg-loss-soft text-loss flex items-center justify-center">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-semibold text-fg">Link invalid or expired</h1>
            <p className="text-sm text-fg-secondary leading-relaxed">{state.message}</p>
            <div className="pt-2">
              <Link href={ROUTES.HOME} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
                Return home
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
