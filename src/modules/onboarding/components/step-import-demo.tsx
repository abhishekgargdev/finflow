'use client';

import {
  ArrowUpRight,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Sparkles,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Button, buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

interface StepImportDemoProps {
  hasDemoData: boolean;
  demoTotalRecords: number;
  loadingDemo: boolean;
  clearingDemo: boolean;
  onLoadDemo: () => void;
  onClearDemo: () => void;
}

export function StepImportDemo({
  hasDemoData,
  demoTotalRecords,
  loadingDemo,
  clearingDemo,
  onLoadDemo,
  onClearDemo,
}: StepImportDemoProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-accent">Step 7 of 8 · Optional data jumpstart</p>
          <h2 className="text-2xl font-semibold tracking-tight text-fg">
            Import from Excel or explore with Demo Mode
          </h2>
          <p className="text-sm text-fg-muted max-w-2xl">
            Start with your own historical spreadsheet or try FinFlow immediately with clearly
            labelled sample data. Neither option overwrites existing records.
          </p>
        </div>
        <IllustrationFrame size="sm" tone="accent" floating={false} className="self-start sm:self-center">
          <Illustration name="documents" size="sm" decorative animated={false} />
        </IllustrationFrame>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Option A: Excel / CSV Import */}
        <div className="rounded-xl border border-line bg-surface-subtle/30 p-5 flex flex-col justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <FileSpreadsheet className="h-4 w-4 text-gain" aria-hidden="true" />
              Import from Excel / CSV
            </div>
            <p className="text-xs text-fg-muted leading-relaxed">
              Upload your bank or budget spreadsheets using FinFlow&apos;s guided 6-step import
              wizard with automatic column mapping, validation, duplicate detection, and one-click
              Undo.
            </p>
          </div>

          <div>
            <Link
              href={ROUTES.IMPORT_EXPORT}
              className={buttonVariants({ variant: 'secondary', size: 'md' })}
            >
              Open Import Wizard
              <ArrowUpRight className="h-4 w-4 ml-1.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Option B: Demo Mode */}
        <div className="rounded-xl border border-line bg-surface-subtle/30 p-5 flex flex-col justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
              Load Sample Demo Data
            </div>
            <p className="text-xs text-fg-muted leading-relaxed">
              Adds clearly labelled <span className="font-medium text-fg">[Demo]</span> accounts,
              transactions, budgets, a savings goal, a personal loan, and an ETF holding—all flagged{' '}
              <code className="font-mono text-[11px] text-fg">isDemo</code> so you can clear them in
              one click from <strong>Settings → Data</strong> anytime.
            </p>
          </div>

          {hasDemoData ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-medium text-gain">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Demo Mode active ·{' '}
                  <span className="tabular-nums">{demoTotalRecords}</span> sample records loaded
                </span>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={clearingDemo}
                leftIcon={<Trash2 className="h-3.5 w-3.5 text-loss" />}
                onClick={onClearDemo}
              >
                Remove Demo Data Now
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="primary"
              loading={loadingDemo}
              leftIcon={<Database className="h-4 w-4" />}
              onClick={onLoadDemo}
            >
              Load Demo Data
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
