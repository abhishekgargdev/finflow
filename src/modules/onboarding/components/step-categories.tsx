'use client';

import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { CategoryIcon } from '@/components/common/category-icon';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { STARTER_CATEGORY_OPTIONS } from '@/constants/onboarding';
import { cn } from '@/lib/utils';
import type { OnboardingCategorySelectionInput } from '@/modules/onboarding/schema';

interface StepCategoriesProps {
  selected: OnboardingCategorySelectionInput[];
  existingCategoryNames: string[];
  onChangeSelected: (next: OnboardingCategorySelectionInput[]) => void;
  disabled?: boolean;
}

export function StepCategories({
  selected,
  existingCategoryNames,
  onChangeSelected,
  disabled = false,
}: StepCategoriesProps) {
  const [customName, setCustomName] = useState('');
  const [customType, setCustomType] = useState<'expense' | 'income'>('expense');

  const existingSet = new Set(existingCategoryNames.map((n) => n.toLowerCase()));
  const selectedKeys = new Set(selected.map((c) => `${c.type}:${c.name.toLowerCase()}`));

  const toggleOption = (opt: (typeof STARTER_CATEGORY_OPTIONS)[number]) => {
    const key = `${opt.type}:${opt.name.toLowerCase()}`;
    if (selectedKeys.has(key)) {
      onChangeSelected(selected.filter((c) => `${c.type}:${c.name.toLowerCase()}` !== key));
    } else {
      onChangeSelected([
        ...selected,
        { name: opt.name, type: opt.type, icon: opt.icon, color: opt.color },
      ]);
    }
  };

  const addCustomCategory = () => {
    const trimmed = customName.trim();
    if (trimmed.length < 2) return;
    const key = `${customType}:${trimmed.toLowerCase()}`;
    if (!selectedKeys.has(key)) {
      onChangeSelected([
        ...selected,
        {
          name: trimmed,
          type: customType,
          icon: customType === 'income' ? 'briefcase' : 'tag',
          color: customType === 'income' ? 'emerald' : 'sky',
        },
      ]);
    }
    setCustomName('');
  };

  const expensePresets = STARTER_CATEGORY_OPTIONS.filter((c) => c.type === 'expense');
  const incomePresets = STARTER_CATEGORY_OPTIONS.filter((c) => c.type === 'income');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-accent">Step 3 of 8 · Categories</p>
          <h2 className="text-2xl font-semibold tracking-tight text-fg">
            Pick and customize your categories
          </h2>
          <p className="text-sm text-fg-muted max-w-2xl">
            Toggle the categories you use regularly or add your own. Existing categories are kept safe
            and never removed.
          </p>
        </div>
        <IllustrationFrame size="sm" tone="accent" floating={false} className="self-start sm:self-center">
          <Illustration name="category" size="sm" decorative animated={false} />
        </IllustrationFrame>
      </div>

      <div className="space-y-5">
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-fg-secondary">Expense categories</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {expensePresets.map((opt) => {
              const key = `${opt.type}:${opt.name.toLowerCase()}`;
              const active = selectedKeys.has(key);
              const alreadySaved = existingSet.has(opt.name.toLowerCase());
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleOption(opt)}
                  aria-pressed={active}
                  className={cn(
                    'flex items-center justify-between gap-2 min-h-[44px] px-3 py-2.5 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-accent bg-accent-soft text-fg'
                      : 'border-line bg-surface hover:border-line-strong text-fg-secondary',
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CategoryIcon icon={opt.icon} className="h-4 w-4 text-accent shrink-0" />
                    <span className="truncate">{opt.name}</span>
                  </span>
                  {active || alreadySaved ? (
                    <Check
                      className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-accent' : 'text-gain')}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-fg-secondary">Income sources</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {incomePresets.map((opt) => {
              const key = `${opt.type}:${opt.name.toLowerCase()}`;
              const active = selectedKeys.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleOption(opt)}
                  aria-pressed={active}
                  className={cn(
                    'flex items-center justify-between gap-2 min-h-[44px] px-3 py-2.5 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-gain bg-gain-soft text-fg'
                      : 'border-line bg-surface hover:border-line-strong text-fg-secondary',
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CategoryIcon icon={opt.icon} className="h-4 w-4 text-gain shrink-0" />
                    <span className="truncate">{opt.name}</span>
                  </span>
                  {active ? <Check className="h-3.5 w-3.5 text-gain shrink-0" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Add custom category */}
        <div className="pt-4 border-t border-line space-y-2.5">
          <p className="text-xs font-semibold text-fg-secondary">Add a custom category</p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Input
              value={customName}
              disabled={disabled}
              placeholder="e.g. Pet Care, Gym, Side Project"
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomCategory();
                }
              }}
              className="flex-1"
            />
            <div className="w-full sm:w-36">
              <Select
                aria-label="Custom category type"
                value={customType}
                disabled={disabled}
                options={[
                  { value: 'expense', label: 'Expense' },
                  { value: 'income', label: 'Income' },
                ]}
                onChange={(e) => setCustomType(e.target.value as 'expense' | 'income')}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={disabled || customName.trim().length < 2}
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={addCustomCategory}
            >
              Add
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
