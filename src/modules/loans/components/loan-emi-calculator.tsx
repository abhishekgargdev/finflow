'use client';

import { Calculator, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  LOAN_EMI_FREQUENCIES,
  LOAN_EMI_FREQUENCY_LABELS,
  type LoanEmiFrequency,
} from '@/constants/loans';
import { formatMoney } from '@/lib/money';
import { generateAmortizationSchedule } from '@/modules/loans/calculations';

export interface EmiCalculatorPreset {
  principalMinor: number;
  annualRatePercent: number;
  totalInstallments: number;
  frequency: LoanEmiFrequency;
  emiMinor: number;
}

export interface LoanEmiCalculatorProps {
  currency?: CurrencyCode;
  defaultPrincipalMinor?: number;
  defaultRatePercent?: number;
  defaultInstallments?: number;
  defaultFrequency?: LoanEmiFrequency;
  onApplyToNewLoan?: (preset: EmiCalculatorPreset) => void;
}

const FREQUENCY_OPTIONS = LOAN_EMI_FREQUENCIES.map((f) => ({
  value: f,
  label: LOAN_EMI_FREQUENCY_LABELS[f],
}));

/**
 * Reusable interactive Loan EMI Calculator with real-time principal/interest breakdown
 * and full minor-unit amortization schedule.
 */
export function LoanEmiCalculator({
  currency = DEFAULT_CURRENCY,
  defaultPrincipalMinor = 50_000_000, // ₹5,00,000
  defaultRatePercent = 10.5,
  defaultInstallments = 36,
  defaultFrequency = 'monthly',
  onApplyToNewLoan,
}: LoanEmiCalculatorProps) {
  const [principalMinor, setPrincipalMinor] = useState(defaultPrincipalMinor);
  const [annualRate, setAnnualRate] = useState(String(defaultRatePercent));
  const [installments, setInstallments] = useState(String(defaultInstallments));
  const [frequency, setFrequency] = useState<LoanEmiFrequency>(defaultFrequency);
  const [showSchedule, setShowSchedule] = useState(false);

  const parsedRate = Math.max(0, Math.min(200, Number.parseFloat(annualRate) || 0));
  const parsedInstallments = Math.max(1, Math.min(600, Math.trunc(Number(installments) || 1)));

  const result = useMemo(() => {
    return generateAmortizationSchedule({
      principalMinor: Math.max(0, principalMinor),
      annualRatePercent: parsedRate,
      totalInstallments: parsedInstallments,
      frequency,
      startDate: new Date(),
    });
  }, [principalMinor, parsedRate, parsedInstallments, frequency]);

  const principalSharePct =
    result.totalPayableMinor > 0
      ? Math.round((principalMinor / result.totalPayableMinor) * 1000) / 10
      : 100;
  const interestSharePct = Math.max(0, Math.round((100 - principalSharePct) * 10) / 10);

  return (
    <Card className="p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
            <Calculator className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-fg">EMI & Amortization Calculator</h2>
            <p className="text-xs text-fg-muted">
              Simulate installment plans in exact minor units before creating a loan.
            </p>
          </div>
        </div>

        {onApplyToNewLoan ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              onApplyToNewLoan({
                principalMinor,
                annualRatePercent: parsedRate,
                totalInstallments: parsedInstallments,
                frequency,
                emiMinor: result.emiMinor,
              })
            }
            disabled={principalMinor <= 0}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Loan with Plan</span>
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Inputs */}
        <div className="lg:col-span-6 space-y-4">
          <FieldWrapper label="Loan Principal" htmlFor="emi-calc-principal" required>
            <MoneyInput
              id="emi-calc-principal"
              value={principalMinor}
              onChange={(v) => setPrincipalMinor(v ?? 0)}
              currency={currency}
            />
          </FieldWrapper>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FieldWrapper label="Annual Rate (%)" htmlFor="emi-calc-rate">
              <Input
                id="emi-calc-rate"
                type="number"
                step="0.1"
                min="0"
                max="200"
                value={annualRate}
                onChange={(e) => setAnnualRate(e.target.value)}
              />
            </FieldWrapper>

            <FieldWrapper label="Installments" htmlFor="emi-calc-tenure">
              <Input
                id="emi-calc-tenure"
                type="number"
                min="1"
                max="600"
                value={installments}
                onChange={(e) => setInstallments(e.target.value)}
              />
            </FieldWrapper>

            <FieldWrapper label="Frequency" htmlFor="emi-calc-freq">
              <Select
                id="emi-calc-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as LoanEmiFrequency)}
                options={FREQUENCY_OPTIONS}
              />
            </FieldWrapper>
          </div>
        </div>

        {/* Right Summary Breakdown */}
        <div className="lg:col-span-6 rounded-xl border border-line bg-surface-muted/40 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-fg-muted">
              Estimated {LOAN_EMI_FREQUENCY_LABELS[frequency]} EMI
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-fg tabular-nums mt-1">
              {formatMoney(result.emiMinor, { currency })}
            </p>
          </div>

          <div className="space-y-2">
            <div className="h-2.5 w-full rounded-full bg-surface overflow-hidden flex">
              <div
                className="h-full bg-accent transition-all duration-300"
                style={{ width: `${principalSharePct}%` }}
                aria-label={`Principal ${principalSharePct}%`}
              />
              <div
                className="h-full bg-amber-500 transition-all duration-300"
                style={{ width: `${interestSharePct}%` }}
                aria-label={`Interest ${interestSharePct}%`}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
              <div>
                <p className="text-fg-muted">Principal ({principalSharePct}%)</p>
                <p className="font-semibold text-fg tabular-nums mt-0.5">
                  {formatMoney(principalMinor, { currency })}
                </p>
              </div>
              <div>
                <p className="text-fg-muted">Total Interest ({interestSharePct}%)</p>
                <p className="font-semibold text-amber-500 tabular-nums mt-0.5">
                  {formatMoney(result.totalInterestMinor, { currency })}
                </p>
              </div>
              <div>
                <p className="text-fg-muted">Total Payable</p>
                <p className="font-semibold text-fg tabular-nums mt-0.5">
                  {formatMoney(result.totalPayableMinor, { currency })}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Schedule Table */}
      <div className="border-t border-line pt-4">
        <button
          type="button"
          onClick={() => setShowSchedule((prev) => !prev)}
          className="inline-flex items-center gap-2 text-xs font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md px-1 py-1"
        >
          {showSchedule ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {showSchedule
              ? 'Hide Amortization Schedule'
              : `Preview Amortization Schedule (${result.installments.length} installments)`}
          </span>
        </button>

        {showSchedule ? (
          <div className="mt-3 max-h-80 overflow-auto rounded-xl border border-line">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted/60 text-fg-muted sticky top-0">
                <tr>
                  <th className="px-3 py-2.5 font-medium">#</th>
                  <th className="px-3 py-2.5 font-medium">Due Date</th>
                  <th className="px-3 py-2.5 font-medium text-right">EMI</th>
                  <th className="px-3 py-2.5 font-medium text-right">Principal</th>
                  <th className="px-3 py-2.5 font-medium text-right">Interest</th>
                  <th className="px-3 py-2.5 font-medium text-right">Closing Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {result.installments.map((row) => (
                  <tr key={row.installmentNo} className="hover:bg-surface-muted/30">
                    <td className="px-3 py-2 text-fg-muted">{row.installmentNo}</td>
                    <td className="px-3 py-2 text-fg-secondary">{row.dueDate.slice(0, 10)}</td>
                    <td className="px-3 py-2 text-right font-medium text-fg">
                      {formatMoney(row.emiMinor, { currency })}
                    </td>
                    <td className="px-3 py-2 text-right text-fg-secondary">
                      {formatMoney(row.principalComponentMinor, { currency })}
                    </td>
                    <td className="px-3 py-2 text-right text-amber-500">
                      {formatMoney(row.interestComponentMinor, { currency })}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-fg">
                      {formatMoney(row.closingBalanceMinor, { currency })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
