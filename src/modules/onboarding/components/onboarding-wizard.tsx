'use client';

import { ArrowLeft, ArrowRight, Check, FastForward } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  ONBOARDING_STEPS,
  ONBOARDING_TOTAL_STEPS,
  STARTER_CATEGORY_OPTIONS,
  type OnboardingBudgetStyle,
} from '@/constants/onboarding';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import {
  useClearDemoDataMutation,
  useLoadDemoDataMutation,
  useOnboardingQuery,
  useUpdateOnboardingMutation,
} from '@/modules/onboarding/hooks';
import type {
  OnboardingCategorySelectionInput,
  OnboardingStateDTO,
  UpdateOnboardingInput,
} from '@/modules/onboarding/schema';
import { useCurrency } from '@/providers/currency-provider';
import { StepAccounts, type AccountDraftRow } from './step-accounts';
import { StepBudget } from './step-budget';
import { StepCategories } from './step-categories';
import { StepComplete } from './step-complete';
import { StepGoal } from './step-goal';
import { StepImportDemo } from './step-import-demo';
import { StepNotificationsPwa } from './step-notifications-pwa';
import { StepWelcome } from './step-welcome';

function defaultGoalDeadline(): string {
  const target = new Date();
  target.setUTCMonth(target.getUTCMonth() + 12);
  return target.toISOString().slice(0, 10);
}

export function OnboardingWizardSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-6 py-4">
      <div className="space-y-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-2 w-full rounded-full" />
      </div>
      <Skeleton className="h-[460px] w-full rounded-2xl" />
    </div>
  );
}

function OnboardingWizardInner({ initialState }: { initialState: OnboardingStateDTO }) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { setCurrency: setClientCurrency } = useCurrency();
  const { toast } = useToast();

  const updateMutation = useUpdateOnboardingMutation();
  const loadDemoMutation = useLoadDemoDataMutation();
  const clearDemoMutation = useClearDemoDataMutation();

  const [state, setState] = useState<OnboardingStateDTO>(initialState);
  const [currentStep, setCurrentStep] = useState<number>(() =>
    Math.max(1, Math.min(ONBOARDING_TOTAL_STEPS, initialState.onboarding.step || 1)),
  );

  // Step 1 state
  const [currency, setCurrency] = useState<CurrencyCode>(
    (initialState.profile.currency as CurrencyCode) || DEFAULT_CURRENCY,
  );
  const [timezone, setTimezone] = useState<string>(() => {
    if (initialState.profile.timezone) return initialState.profile.timezone;
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    } catch {
      return 'Asia/Kolkata';
    }
  });

  // Step 2 state (starter accounts to add)
  const [accountDrafts, setAccountDrafts] = useState<AccountDraftRow[]>(() =>
    initialState.existingData.accountsCount === 0
      ? [
          {
            draftId: 'starter-bank',
            name: 'Primary Savings Bank',
            type: 'bank',
            bankName: '',
            openingBalanceMinor: 5000000,
            creditLimitMinor: null,
            icon: 'landmark',
            color: 'sky',
          },
        ]
      : [],
  );

  // Step 3 state (categories)
  const [selectedCategories, setSelectedCategories] = useState<OnboardingCategorySelectionInput[]>(
    () =>
      STARTER_CATEGORY_OPTIONS.slice(0, 8).map((c) => ({
        name: c.name,
        type: c.type,
        icon: c.icon,
        color: c.color,
      })),
  );

  // Step 4 state (budget)
  const [monthlyIncomeMinor, setMonthlyIncomeMinor] = useState<number>(
    initialState.onboarding.monthlyIncomeMinor ?? 10000000,
  );
  const [budgetStyle, setBudgetStyle] = useState<OnboardingBudgetStyle>(
    initialState.onboarding.budgetStyle ?? '50_30_20',
  );
  const [customSplit, setCustomSplit] = useState({ needsPct: 50, wantsPct: 25, savingsPct: 25 });
  const [recordInitialIncome, setRecordInitialIncome] = useState(false);

  // Step 5 state (goal)
  const [goalDraft, setGoalDraft] = useState({
    enabled: false,
    name: '6-Month Emergency Fund',
    targetMinor: 30000000,
    currentMinor: 0,
    monthlyContributionMinor: 2000000,
    deadline: defaultGoalDeadline(),
  });

  // Step 6 state (notifications)
  const [notifPrefs, setNotifPrefs] = useState({
    budgetAlertsEmail: true,
    billRemindersEmail: true,
    weeklyReportEmail: false,
    pushEnabled: false,
  });

  const busy =
    updateMutation.isPending || loadDemoMutation.isPending || clearDemoMutation.isPending;

  const progressPercent = useMemo(() => {
    if (currentStep === ONBOARDING_TOTAL_STEPS) return 100;
    return Math.round(((currentStep - 1) / (ONBOARDING_TOTAL_STEPS - 1)) * 100);
  }, [currentStep]);

  const buildPayloadForStep = (stepNum: number, nextStep: number): UpdateOnboardingInput => {
    const base: UpdateOnboardingInput = {
      step: nextStep,
      completedStep: stepNum,
      ...(nextStep === ONBOARDING_TOTAL_STEPS ? { complete: true } : {}),
    };

    if (stepNum === 1) {
      return { ...base, welcome: { currency, timezone } };
    }
    if (stepNum === 2) {
      const validAccounts = accountDrafts.filter((a) => a.name.trim().length > 0);
      return validAccounts.length > 0 ? { ...base, accounts: validAccounts } : base;
    }
    if (stepNum === 3) {
      return selectedCategories.length > 0 ? { ...base, categories: selectedCategories } : base;
    }
    if (stepNum === 4) {
      return monthlyIncomeMinor > 0
        ? {
            ...base,
            budget: {
              monthlyIncomeMinor,
              budgetStyle,
              ...(budgetStyle === 'custom'
                ? {
                    customNeedsPct: customSplit.needsPct,
                    customWantsPct: customSplit.wantsPct,
                    customSavingsPct: customSplit.savingsPct,
                  }
                : {}),
              recordInitialIncome,
            },
          }
        : base;
    }
    if (stepNum === 5) {
      return goalDraft.enabled && goalDraft.name.trim().length >= 2 && goalDraft.targetMinor >= 100
        ? {
            ...base,
            goal: {
              name: goalDraft.name.trim(),
              targetMinor: goalDraft.targetMinor,
              currentMinor: goalDraft.currentMinor,
              monthlyContributionMinor: goalDraft.monthlyContributionMinor,
              deadline: goalDraft.deadline,
              notes: 'Created during FinFlow onboarding',
            },
          }
        : base;
    }
    if (stepNum === 6) {
      return { ...base, notifications: notifPrefs };
    }
    return base;
  };

  const handleContinue = async () => {
    const nextStep = Math.min(ONBOARDING_TOTAL_STEPS, currentStep + 1);
    const payload = buildPayloadForStep(currentStep, nextStep);
    const updated = await updateMutation.mutateAsync(payload);
    setState(updated);
    if (currentStep === 1) {
      setClientCurrency(currency);
    }
    if (currentStep === 2) {
      setAccountDrafts([]);
    }
    setCurrentStep(nextStep);
  };

  const handleSkipStep = async () => {
    const nextStep = Math.min(ONBOARDING_TOTAL_STEPS, currentStep + 1);
    const updated = await updateMutation.mutateAsync({
      step: nextStep,
      ...(nextStep === ONBOARDING_TOTAL_STEPS ? { complete: true } : {}),
    });
    setState(updated);
    setCurrentStep(nextStep);
  };

  const handleSkipAndResumeLater = async () => {
    await updateMutation.mutateAsync({ step: currentStep, skip: true });
    toast({
      variant: 'info',
      title: 'Setup paused',
      description: 'Resume anytime from the Getting Started card on your Dashboard.',
    });
    router.push(ROUTES.DASHBOARD);
  };

  const handleJumpToStep = (targetStep: number) => {
    if (busy || targetStep === currentStep) return;
    setCurrentStep(targetStep);
  };

  const handleLoadDemo = async () => {
    const res = await loadDemoMutation.mutateAsync();
    setState((prev) => ({
      ...prev,
      demo: {
        hasDemoData: res.loaded,
        totalRecords: res.totalRecords,
        counts: res.counts,
      },
      existingData: {
        ...prev.existingData,
        accountsCount: prev.existingData.accountsCount + (res.alreadyLoaded ? 0 : res.counts.accounts),
        budgetsCount: prev.existingData.budgetsCount + (res.alreadyLoaded ? 0 : res.counts.budgets),
        goalsCount: prev.existingData.goalsCount + (res.alreadyLoaded ? 0 : res.counts.goals),
      },
    }));
  };

  const handleClearDemo = async () => {
    await clearDemoMutation.mutateAsync();
    const fresh = await updateMutation.mutateAsync({ step: currentStep });
    setState(fresh);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      {/* Top Progress Header */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-fg">FinFlow Guided Setup</h1>
            <p className="text-xs text-fg-muted">
              Step {currentStep} of {ONBOARDING_TOTAL_STEPS} ·{' '}
              <span className="tabular-nums">{progressPercent}%</span> complete
            </p>
          </div>

          {currentStep < ONBOARDING_TOTAL_STEPS ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              leftIcon={<FastForward className="h-3.5 w-3.5" />}
              onClick={() => void handleSkipAndResumeLater()}
            >
              Skip &amp; resume later
            </Button>
          ) : null}
        </div>

        {/* Animated Progress Bar */}
        <div
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Onboarding progress"
          className="h-2 w-full rounded-full bg-surface-subtle overflow-hidden"
        >
          <motion.div
            className="h-full bg-accent rounded-full"
            initial={false}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        {/* Clickable Step Rail */}
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
          {ONBOARDING_STEPS.map((meta) => {
            const isCurrent = meta.step === currentStep;
            const isDone =
              state.onboarding.completedSteps.includes(meta.step) || meta.step < currentStep;
            return (
              <button
                key={meta.id}
                type="button"
                disabled={busy}
                onClick={() => handleJumpToStep(meta.step)}
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer truncate',
                  isCurrent
                    ? 'bg-accent text-accent-fg'
                    : isDone
                      ? 'bg-gain-soft/70 text-gain hover:bg-gain-soft'
                      : 'bg-surface border border-line text-fg-muted hover:text-fg',
                )}
              >
                {isDone && !isCurrent ? (
                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <span className="tabular-nums">{meta.step}.</span>
                )}
                <span className="hidden sm:inline truncate">{meta.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Step Card */}
      <Card padding="lg" className="min-h-[380px] flex flex-col justify-between gap-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {currentStep === 1 ? (
              <StepWelcome
                userName={state.profile.name}
                currency={currency}
                timezone={timezone}
                onChangeCurrency={setCurrency}
                onChangeTimezone={setTimezone}
                disabled={busy}
              />
            ) : currentStep === 2 ? (
              <StepAccounts
                currency={currency}
                drafts={accountDrafts}
                existingAccounts={state.existingData.existingAccounts}
                onChangeDrafts={setAccountDrafts}
                disabled={busy}
              />
            ) : currentStep === 3 ? (
              <StepCategories
                selected={selectedCategories}
                existingCategoryNames={state.existingData.existingCategoryNames}
                onChangeSelected={setSelectedCategories}
                disabled={busy}
              />
            ) : currentStep === 4 ? (
              <StepBudget
                currency={currency}
                monthlyIncomeMinor={monthlyIncomeMinor}
                budgetStyle={budgetStyle}
                customNeedsPct={customSplit.needsPct}
                customWantsPct={customSplit.wantsPct}
                customSavingsPct={customSplit.savingsPct}
                recordInitialIncome={recordInitialIncome}
                onChangeIncome={setMonthlyIncomeMinor}
                onChangeStyle={setBudgetStyle}
                onChangeCustomSplit={setCustomSplit}
                onChangeRecordIncome={setRecordInitialIncome}
                disabled={busy}
              />
            ) : currentStep === 5 ? (
              <StepGoal
                currency={currency}
                draft={goalDraft}
                onChangeDraft={setGoalDraft}
                disabled={busy}
              />
            ) : currentStep === 6 ? (
              <StepNotificationsPwa
                prefs={notifPrefs}
                onChangePrefs={setNotifPrefs}
                disabled={busy}
              />
            ) : currentStep === 7 ? (
              <StepImportDemo
                hasDemoData={state.demo.hasDemoData}
                demoTotalRecords={state.demo.totalRecords}
                loadingDemo={loadDemoMutation.isPending}
                clearingDemo={clearDemoMutation.isPending}
                onLoadDemo={() => void handleLoadDemo()}
                onClearDemo={() => void handleClearDemo()}
              />
            ) : (
              <StepComplete
                userName={state.profile.name}
                accountsCount={state.existingData.accountsCount}
                categoriesCount={state.existingData.categoriesCount}
                budgetsCount={state.existingData.budgetsCount}
                goalsCount={state.existingData.goalsCount}
                hasDemoData={state.demo.hasDemoData}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Footer Controls */}
        {currentStep < ONBOARDING_TOTAL_STEPS ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-line">
            <Button
              type="button"
              variant="secondary"
              disabled={busy || currentStep === 1}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
            >
              Back
            </Button>

            <div className="flex items-center gap-2.5">
              {currentStep > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void handleSkipStep()}
                >
                  Skip step
                </Button>
              ) : null}

              <Button
                type="button"
                variant="primary"
                loading={updateMutation.isPending}
                rightIcon={<ArrowRight className="h-4 w-4" />}
                onClick={() => void handleContinue()}
              >
                {currentStep === 7 ? 'Finish Setup' : 'Save & Continue'}
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

export function OnboardingWizard() {
  const onboardingQuery = useOnboardingQuery(true);

  if (onboardingQuery.isPending && !onboardingQuery.data) {
    return <OnboardingWizardSkeleton />;
  }

  if (onboardingQuery.isError || !onboardingQuery.data) {
    return (
      <ErrorState
        title="Could not load your onboarding setup"
        message={
          onboardingQuery.error instanceof Error
            ? onboardingQuery.error.message
            : 'Please verify your connection and try again.'
        }
        onRetry={() => void onboardingQuery.refetch()}
      />
    );
  }

  return <OnboardingWizardInner initialState={onboardingQuery.data} />;
}
