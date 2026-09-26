'use client';

import { ArrowRight, Database, Sparkles, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ROUTES } from '@/constants/routes';
import {
  useClearDemoDataMutation,
  useLoadDemoDataMutation,
  useOnboardingQuery,
} from '@/modules/onboarding/hooks';

/**
 * Settings → Data card for managing Demo Mode sample records (flagged isDemo: true)
 * and safely re-opening the guided onboarding wizard.
 */
export function DemoDataCard() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const onboardingQuery = useOnboardingQuery(true);
  const loadDemoMutation = useLoadDemoDataMutation();
  const clearDemoMutation = useClearDemoDataMutation();

  const demo = onboardingQuery.data?.demo;
  const hasDemo = Boolean(demo?.hasDemoData);

  const handleConfirmClear = () => {
    clearDemoMutation.mutate(undefined, {
      onSuccess: () => setConfirmOpen(false),
    });
  };

  return (
    <Card padding="lg" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-fg">Demo Mode &amp; Guided Setup</h2>
            <p className="text-xs text-fg-muted mt-0.5 max-w-xl leading-relaxed">
              Sample records created in Demo Mode are clearly labelled{' '}
              <span className="font-medium text-fg">[Demo]</span> and flagged{' '}
              <code className="font-mono text-[11px] text-fg">isDemo</code>. Clearing demo data
              never touches your real accounts, transactions, budgets, or goals.
            </p>
          </div>
        </div>

        <Link
          href={ROUTES.ONBOARDING}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          Open Setup Wizard
          <ArrowRight className="h-3.5 w-3.5 ml-1.5" aria-hidden="true" />
        </Link>
      </div>

      {hasDemo && demo ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-fg">
              <span className="tabular-nums">{demo.totalRecords}</span> demo records currently active
            </p>
            <p className="text-xs text-fg-muted tabular-nums">
              {demo.counts.accounts} accounts · {demo.counts.incomes} incomes ·{' '}
              {demo.counts.expenses} expenses · {demo.counts.budgets} budgets ·{' '}
              {demo.counts.goals} goals · {demo.counts.loans} loans · {demo.counts.holdings}{' '}
              holdings
            </p>
          </div>

          <Button
            type="button"
            variant="danger"
            leftIcon={<Trash2 className="h-4 w-4" />}
            loading={clearDemoMutation.isPending}
            onClick={() => setConfirmOpen(true)}
          >
            Remove All Demo Data
          </Button>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-fg-muted">
            No demo records are currently loaded. Load sample data anytime to test charts, budgets,
            and AI insights without affecting your real ledger.
          </p>
          <Button
            type="button"
            variant="secondary"
            leftIcon={<Database className="h-4 w-4 text-accent" />}
            loading={loadDemoMutation.isPending}
            onClick={() => loadDemoMutation.mutate()}
          >
            Load Sample Demo Data
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmClear}
        title="Remove all Demo Mode sample data?"
        description="This removes only records flagged isDemo (accounts, sample transactions, budgets, goal, loan, and ETF holding). Every real financial record you added remains completely safe."
        confirmLabel="Yes, remove demo data"
        variant="danger"
        loading={clearDemoMutation.isPending}
      />
    </Card>
  );
}
