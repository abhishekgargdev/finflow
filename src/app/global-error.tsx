'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';

/**
 * Root-level fallback rendered only if the root App Router layout itself throws.
 */
export default function GlobalRootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-dvh bg-[#070d1b] text-[#f1f5f9] flex items-center justify-center p-6 font-sans antialiased">
        <div className="max-w-md w-full rounded-2xl border border-white/15 bg-[#0e1629] p-6 text-center space-y-4 shadow-2xl">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold">FinFlow encountered an unexpected error</h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              {error.message || 'Please reload to restore your workspace.'}
            </p>
            {error.digest ? (
              <p className="text-xs text-slate-500 font-mono">Reference: {error.digest}</p>
            ) : null}
          </div>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
