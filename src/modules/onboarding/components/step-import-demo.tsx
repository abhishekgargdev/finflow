'use client';

import { ArrowUpRight, FileSpreadsheet } from 'lucide-react';
import Link from 'next/link';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

export function StepImportDemo() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <p className="text-xs font-medium text-accent">Step 7 of 8 · Optional data import</p>
          <h2 className="text-2xl font-semibold tracking-tight text-fg">
            Import your existing Excel or CSV data
          </h2>
          <p className="max-w-2xl text-sm text-fg-muted">
            Bring in your bank or budget spreadsheets using FinFlow&apos;s guided 6-step import
            wizard, or skip this step and start with a clean workspace.
          </p>
        </div>
        <IllustrationFrame
          size="sm"
          tone="accent"
          floating={false}
          className="self-start sm:self-center"
        >
          <Illustration name="documents" size="sm" decorative animated={false} />
        </IllustrationFrame>
      </div>

      <div className="flex flex-col justify-between gap-5 rounded-xl border border-line bg-surface-subtle/30 p-5 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <FileSpreadsheet className="h-4 w-4 text-gain" aria-hidden="true" />
            Import from Excel / CSV
          </div>
          <p className="max-w-xl text-xs leading-relaxed text-fg-muted">
            Upload your statements with automatic column mapping, row-level validation, duplicate
            detection, and one-click batch Undo. Nothing overwrites existing records.
          </p>
        </div>

        <Link
          href={ROUTES.IMPORT_EXPORT}
          className={buttonVariants({ variant: 'secondary', size: 'md' })}
        >
          Open Import Wizard
          <ArrowUpRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
