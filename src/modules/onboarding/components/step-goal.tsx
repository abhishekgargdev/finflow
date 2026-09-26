'use client';

import { Target } from 'lucide-react';
import { FieldWrapper } from '@/components/common/form-field';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import type { CurrencyCode } from '@/constants/currencies';
import { cn } from '@/lib/utils';

interface GoalDraft {
  enabled: boolean;
  name: string;
  targetMinor: number;
  currentMinor: number;
  monthlyContributionMinor: number;
  deadline: string;
}

interface StepGoalProps {
  currency: CurrencyCode;
  draft: GoalDraft;
  onChangeDraft: (next: GoalDraft) => void;
  disabled?: boolean;
}

const GOAL_PRESETS = [
  { name: '6-Month Emergency Fund', targetMinor: 30000000, monthlyMinor: 2000000 },
  { name: 'International Vacation', targetMinor: 15000000, monthlyMinor: 1250000 },
  { name: 'New Laptop / Tech Upgrade', targetMinor: 12000000, monthlyMinor: 1500000 },
  { name: 'Home Down Payment', targetMinor: 100000000, monthlyMinor: 3500000 },
] as const;

export function StepGoal({ currency, draft, onChangeDraft, disabled = false }: StepGoalProps) {
  const applyPreset = (preset: (typeof GOAL_PRESETS)[number]) => {
    onChangeDraft({
      ...draft,
      enabled: true,
      name: preset.name,
      targetMinor: preset.targetMinor,
      monthlyContributionMinor: preset.monthlyMinor,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-accent">Step 5 of 8 · First savings goal</p>
          <h2 className="text-2xl font-semibold tracking-tight text-fg">
            Set your first savings goal
          </h2>
          <p className="text-sm text-fg-muted max-w-2xl">
            Pick a starter milestone or define your own. FinFlow&apos;s AI Advisor can build a
            month-by-month roadmap for it later.
          </p>
        </div>
        <IllustrationFrame size="sm" tone="gain" floating={false} className="self-start sm:self-center">
          <Illustration name="goalTarget" size="sm" decorative animated={false} />
        </IllustrationFrame>
      </div>

      <div className="flex flex-wrap gap-2">
        {GOAL_PRESETS.map((preset) => {
          const active = draft.name === preset.name && draft.enabled;
          return (
            <button
              key={preset.name}
              type="button"
              disabled={disabled}
              onClick={() => applyPreset(preset)}
              className={cn(
                'inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                active
                  ? 'border-accent bg-accent-soft text-fg'
                  : 'border-line bg-surface hover:border-line-strong text-fg-secondary',
              )}
            >
              <Target className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              {preset.name}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldWrapper label="Goal Name" htmlFor="onboarding-goal-name">
          <Input
            id="onboarding-goal-name"
            value={draft.name}
            disabled={disabled}
            placeholder="e.g. Emergency Fund"
            onChange={(e) => onChangeDraft({ ...draft, enabled: true, name: e.target.value })}
          />
        </FieldWrapper>

        <FieldWrapper label="Target Date" htmlFor="onboarding-goal-deadline">
          <Input
            id="onboarding-goal-deadline"
            type="date"
            value={draft.deadline}
            disabled={disabled}
            onChange={(e) => onChangeDraft({ ...draft, enabled: true, deadline: e.target.value })}
          />
        </FieldWrapper>

        <FieldWrapper label="Target Amount" htmlFor="onboarding-goal-target">
          <MoneyInput
            id="onboarding-goal-target"
            value={draft.targetMinor}
            currency={currency}
            disabled={disabled}
            onChange={(minor) =>
              onChangeDraft({ ...draft, enabled: true, targetMinor: minor ?? 0 })
            }
          />
        </FieldWrapper>

        <FieldWrapper label="Monthly Contribution" htmlFor="onboarding-goal-monthly">
          <MoneyInput
            id="onboarding-goal-monthly"
            value={draft.monthlyContributionMinor}
            currency={currency}
            disabled={disabled}
            onChange={(minor) =>
              onChangeDraft({ ...draft, enabled: true, monthlyContributionMinor: minor ?? 0 })
            }
          />
        </FieldWrapper>
      </div>
    </div>
  );
}
