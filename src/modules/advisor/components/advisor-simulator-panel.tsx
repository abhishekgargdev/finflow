'use client';

import { Calculator, Sparkles } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useMemo, useState, type FormEvent } from 'react';
import { ChartCard } from '@/components/common/chart-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ADVISOR_DISCLAIMER,
  SIMULATOR_SCENARIO_META,
  SIMULATOR_SCENARIOS,
  type SimulatorScenario,
} from '@/constants/advisor';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import { cn } from '@/lib/utils';
import { runWhatIfSimulation } from '../calculations';
import { useAiSettingsQuery, useWhatIfSimulationMutation } from '../hooks';
import type { WhatIfResultDTO } from '../schema';

const SimulatorChart = dynamic(
  () => import('./advisor-simulator-chart').then((mod) => mod.AdvisorSimulatorChart),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[280px] w-full rounded-xl" />,
  },
);

export function AdvisorSimulatorPanel() {
  const [scenario, setScenario] = useState<SimulatorScenario>('sip_wealth');
  const [initialAmountMinor, setInitialAmountMinor] = useState<number>(100_000_00);
  const [monthlyAmountMinor, setMonthlyAmountMinor] = useState<number>(15_000_00);
  const [annualRatePercent, setAnnualRatePercent] = useState<string>('11');
  const [years, setYears] = useState<string>('10');
  const [annualStepUpPercent, setAnnualStepUpPercent] = useState<string>('5');
  const [baselineMonthlyMinor, setBaselineMonthlyMinor] = useState<number>(50_000_00);
  const [aiResult, setAiResult] = useState<WhatIfResultDTO | null>(null);

  const settingsQuery = useAiSettingsQuery();
  const aiEnabled = settingsQuery.data?.aiEnabled ?? true;
  const simulateMutation = useWhatIfSimulationMutation();

  const currentInput = useMemo(
    () => ({
      scenario,
      currency: DEFAULT_CURRENCY,
      initialAmountMinor: Math.max(0, Math.round(initialAmountMinor)),
      monthlyAmountMinor: Math.max(0, Math.round(monthlyAmountMinor)),
      annualRatePercent: Math.min(35, Math.max(0, Number(annualRatePercent) || 0)),
      years: Math.min(40, Math.max(1, Math.round(Number(years) || 10))),
      annualStepUpPercent: Math.min(25, Math.max(0, Number(annualStepUpPercent) || 0)),
      baselineMonthlyMinor: Math.max(0, Math.round(baselineMonthlyMinor)),
      includeAiExplanation: aiEnabled,
    }),
    [
      aiEnabled,
      annualRatePercent,
      annualStepUpPercent,
      baselineMonthlyMinor,
      initialAmountMinor,
      monthlyAmountMinor,
      scenario,
      years,
    ],
  );

  const livePreview = useMemo(() => runWhatIfSimulation(currentInput), [currentInput]);

  const handleRunWithAi = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const res = await simulateMutation.mutateAsync(currentInput);
      setAiResult(res);
    } catch {
      // Error surfaced via toast
    }
  };

  const activeMetrics =
    aiResult && aiResult.scenario === scenario
      ? aiResult.summaryMetrics
      : livePreview.summaryMetrics;
  const activeSeries =
    aiResult && aiResult.scenario === scenario ? aiResult.series : livePreview.series;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card variant="glass" padding="lg" className="lg:col-span-5">
          <form onSubmit={handleRunWithAi} className="space-y-4">
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
                <Calculator className="h-4 w-4 text-accent" aria-hidden="true" />
                What-If Financial Simulator
              </h2>
              <p className="text-xs text-fg-muted">
                {SIMULATOR_SCENARIO_META[scenario].description}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sim-scenario" className="block text-xs font-medium text-fg-secondary">
                Scenario
              </label>
              <Select
                id="sim-scenario"
                value={scenario}
                onChange={(event) => {
                  setScenario(event.target.value as SimulatorScenario);
                  setAiResult(null);
                }}
                options={SIMULATOR_SCENARIOS.map((item) => ({
                  value: item,
                  label: SIMULATOR_SCENARIO_META[item].label,
                }))}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sim-initial" className="block text-xs font-medium text-fg-secondary">
                {scenario === 'loan_prepay'
                  ? 'Current Loan Principal'
                  : scenario === 'emergency_runway'
                    ? 'Current Liquid Cash'
                    : 'Starting Amount'}
              </label>
              <MoneyInput
                id="sim-initial"
                value={initialAmountMinor}
                onChange={(val) => setInitialAmountMinor(val ?? 0)}
                currency={DEFAULT_CURRENCY}
              />
            </div>

            {scenario !== 'lump_sum' ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="sim-monthly"
                  className="block text-xs font-medium text-fg-secondary"
                >
                  {scenario === 'loan_prepay'
                    ? 'Extra Monthly Prepayment'
                    : scenario === 'savings_boost'
                      ? 'Monthly Expense Trim / Savings Boost'
                      : 'Monthly Contribution'}
                </label>
                <MoneyInput
                  id="sim-monthly"
                  value={monthlyAmountMinor}
                  onChange={(val) => setMonthlyAmountMinor(val ?? 0)}
                  currency={DEFAULT_CURRENCY}
                />
              </div>
            ) : null}

            {scenario === 'loan_prepay' || scenario === 'emergency_runway' ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="sim-baseline"
                  className="block text-xs font-medium text-fg-secondary"
                >
                  {scenario === 'loan_prepay'
                    ? 'Current Monthly EMI (0 = auto-compute)'
                    : 'Monthly Essential Expenses'}
                </label>
                <MoneyInput
                  id="sim-baseline"
                  value={baselineMonthlyMinor}
                  onChange={(val) => setBaselineMonthlyMinor(val ?? 0)}
                  currency={DEFAULT_CURRENCY}
                />
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="sim-rate" className="block text-xs font-medium text-fg-secondary">
                  {scenario === 'loan_prepay' ? 'Loan Rate (% p.a.)' : 'Assumed Return (% p.a.)'}
                </label>
                <Input
                  id="sim-rate"
                  type="number"
                  min={0}
                  max={35}
                  step="0.5"
                  value={annualRatePercent}
                  onChange={(event) => setAnnualRatePercent(event.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sim-years" className="block text-xs font-medium text-fg-secondary">
                  Horizon (Years)
                </label>
                <Input
                  id="sim-years"
                  type="number"
                  min={1}
                  max={40}
                  value={years}
                  onChange={(event) => setYears(event.target.value)}
                />
              </div>
            </div>

            {scenario === 'sip_wealth' ? (
              <div className="space-y-1.5">
                <label htmlFor="sim-stepup" className="block text-xs font-medium text-fg-secondary">
                  Annual SIP Step-Up (%)
                </label>
                <Input
                  id="sim-stepup"
                  type="number"
                  min={0}
                  max={25}
                  step="1"
                  value={annualStepUpPercent}
                  onChange={(event) => setAnnualStepUpPercent(event.target.value)}
                />
              </div>
            ) : null}

            <Button
              type="submit"
              loading={simulateMutation.isPending}
              disabled={!aiEnabled}
              leftIcon={<Sparkles className="h-4 w-4" />}
              className="w-full"
            >
              {aiEnabled ? 'Explain Scenario with AI' : 'AI Explanation Disabled in Settings'}
            </Button>
          </form>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
            {activeMetrics.map((metric) => (
              <Card key={metric.label} variant="glass" padding="md" className="min-w-0 space-y-1">
                <p className="text-[11px] tracking-wide text-fg-muted uppercase">{metric.label}</p>
                <p
                  className={cn(
                    'text-lg font-bold break-words tabular-nums sm:text-xl',
                    metric.tone === 'gain'
                      ? 'text-gain'
                      : metric.tone === 'loss'
                        ? 'text-loss'
                        : metric.tone === 'accent'
                          ? 'text-accent'
                          : 'text-fg',
                  )}
                >
                  {metric.formattedValue}
                </p>
              </Card>
            ))}
          </div>

          <ChartCard
            title="Deterministic Projection Curve"
            description="Calculated purely via integer-minor-unit compounding math. AI never invents or alters these numbers."
          >
            <SimulatorChart series={activeSeries} scenario={scenario} currency={DEFAULT_CURRENCY} />
          </ChartCard>

          {aiResult?.aiExplanation && aiResult.scenario === scenario ? (
            <Card variant="glass" padding="lg" className="space-y-3 border-accent/30">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                  <Sparkles className="h-4 w-4" />
                  AI Scenario Breakdown
                </span>
                <Badge variant="neutral" className="text-[10px] uppercase">
                  {aiResult.aiExplanation.provider}
                </Badge>
              </div>
              <h3 className="text-sm font-semibold text-fg">{aiResult.aiExplanation.headline}</h3>
              <p className="text-xs leading-relaxed text-fg">
                <span className="font-semibold text-accent">What: </span>
                {aiResult.aiExplanation.what}
              </p>
              <p className="text-xs leading-relaxed text-fg-secondary">
                <span className="font-semibold text-fg">Why: </span>
                {aiResult.aiExplanation.why}
              </p>
              {aiResult.aiExplanation.caveats.length > 0 ? (
                <ul className="list-disc space-y-1 pl-4 text-[11px] text-fg-muted">
                  {aiResult.aiExplanation.caveats.map((caveat, idx) => (
                    <li key={idx}>{caveat}</li>
                  ))}
                </ul>
              ) : null}
            </Card>
          ) : null}

          <p className="text-[11px] text-fg-muted">{ADVISOR_DISCLAIMER}</p>
        </div>
      </div>
    </div>
  );
}
