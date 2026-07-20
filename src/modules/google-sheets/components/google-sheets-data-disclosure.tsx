'use client';

import { Lock, ShieldCheck } from 'lucide-react';
import { GOOGLE_SHEETS_SPREADSHEET_TITLE } from '@/constants/google-sheets';

export function GoogleSheetsDataDisclosure() {
  return (
    <div className="rounded-xl border border-border/80 bg-surface-muted/40 p-4 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-fg-muted">
        <ShieldCheck className="h-4 w-4 text-gain" aria-hidden="true" />
        <span>What data is shared & how it stays private</span>
      </div>

      <ul className="space-y-1.5 text-xs text-fg-muted leading-relaxed">
        <li>
          <span className="font-medium text-fg">Single dedicated spreadsheet:</span> FinFlow creates
          and updates only one spreadsheet named{' '}
          <span className="font-medium text-fg">&ldquo;{GOOGLE_SHEETS_SPREADSHEET_TITLE}&rdquo;</span>{' '}
          in your Google Drive with one tab per selected module plus a live{' '}
          <span className="font-medium text-fg">Summary</span> tab with formulas and a chart.
        </li>
        <li>
          <span className="font-medium text-fg">Least-privilege access:</span> Requests only Google
          Sheets and app-created Drive file permissions. FinFlow never lists, reads, or modifies any
          unrelated files in your Google Drive.
        </li>
        <li className="flex items-start gap-1.5">
          <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-accent" aria-hidden="true" />
          <span>
            <span className="font-medium text-fg">Encrypted storage:</span> Offline refresh tokens
            are encrypted at rest with AES-256-GCM before storage and are revoked when you
            disconnect. Disconnecting never deletes your spreadsheet from Google Drive.
          </span>
        </li>
      </ul>
    </div>
  );
}
