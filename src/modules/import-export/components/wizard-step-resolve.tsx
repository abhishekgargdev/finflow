'use client';

import { CopyCheck, FolderPlus, Layers, ShieldAlert } from 'lucide-react';
import { Select } from '@/components/ui/select';
import type { DuplicateStrategy, UnknownResolutionAction } from '@/constants/import-export';
import { cn } from '@/lib/utils';
import type { UnknownEntityItem, UnknownResolution } from '../schema';

interface DuplicateStepProps {
  duplicateCount: number;
  strategy: DuplicateStrategy;
  onChange: (strategy: DuplicateStrategy) => void;
}

const DUPLICATE_OPTIONS: ReadonlyArray<{
  value: DuplicateStrategy;
  title: string;
  description: string;
}> = [
  {
    value: 'skip',
    title: 'Skip duplicates (Recommended)',
    description: 'Keep existing FinFlow records untouched and skip matching rows from the file.',
  },
  {
    value: 'overwrite',
    title: 'Overwrite existing records',
    description: 'Update matched FinFlow records with values from the uploaded file and reconcile balances.',
  },
  {
    value: 'import_anyway',
    title: 'Import anyway as new records',
    description: 'Insert all rows even when date, amount, merchant, and account match an existing entry.',
  },
];

export function WizardStepDuplicates({ duplicateCount, strategy, onChange }: DuplicateStepProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-subtle/60 p-4">
        <CopyCheck className="h-5 w-5 text-accent shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-sm">
          <p className="font-medium text-fg">
            {duplicateCount === 0
              ? 'No duplicate rows detected'
              : `${duplicateCount} potential duplicate ${duplicateCount === 1 ? 'row' : 'rows'} detected`}
          </p>
          <p className="text-xs text-fg-muted mt-1">
            FinFlow matches date, integer amount, merchant/source, and account against your existing
            workspace records. Choose how duplicates should be handled during commit.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {DUPLICATE_OPTIONS.map((option) => {
          const active = strategy === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              className={cn(
                'text-left rounded-xl border p-4 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                active
                  ? 'border-accent bg-accent-soft/20'
                  : 'border-line bg-surface hover:border-fg-muted/40',
              )}
            >
              <p className="text-sm font-semibold text-fg">{option.title}</p>
              <p className="text-xs text-fg-muted mt-1.5 leading-relaxed">{option.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ResolveUnknownsStepProps {
  unknownAccounts: readonly UnknownEntityItem[];
  unknownCategories: readonly UnknownEntityItem[];
  existingAccounts: ReadonlyArray<{ id: string; name: string; type: string; currency: string }>;
  existingCategories: ReadonlyArray<{ id: string; name: string; type: string }>;
  accountResolutions: Record<string, UnknownResolution>;
  categoryResolutions: Record<string, UnknownResolution>;
  onUpdateAccountResolution: (key: string, next: UnknownResolution) => void;
  onUpdateCategoryResolution: (key: string, next: UnknownResolution) => void;
}

const ACTION_OPTIONS = [
  { value: 'create', label: 'Create new automatically' },
  { value: 'map', label: 'Map to existing' },
  { value: 'skip', label: 'Skip rows with this value' },
] as const;

export function WizardStepResolve({
  unknownAccounts,
  unknownCategories,
  existingAccounts,
  existingCategories,
  accountResolutions,
  categoryResolutions,
  onUpdateAccountResolution,
  onUpdateCategoryResolution,
}: ResolveUnknownsStepProps) {
  const totalUnknown = unknownAccounts.length + unknownCategories.length;

  if (totalUnknown === 0) {
    return (
      <div className="rounded-xl border border-line bg-surface-subtle/60 p-6 flex items-start gap-3">
        <Layers className="h-5 w-5 text-gain shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-fg">All accounts and categories matched</p>
          <p className="text-xs text-fg-muted mt-1">
            Every account and category referenced in your file already exists in your FinFlow
            workspace. You are ready to commit the import.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-subtle/60 p-4">
        <ShieldAlert className="h-5 w-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-xs text-fg-muted leading-relaxed">
          We found {unknownAccounts.length} unknown account(s) and {unknownCategories.length}{' '}
          unknown category(ies). Map each to an existing record, let FinFlow create it atomically
          inside the import transaction, or skip those rows.
        </p>
      </div>

      {unknownAccounts.length > 0 ? (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-fg flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-accent" aria-hidden="true" />
            Unknown Accounts ({unknownAccounts.length})
          </h3>
          <div className="divide-y divide-line rounded-xl border border-line overflow-hidden">
            {unknownAccounts.map((item) => {
              const current = accountResolutions[item.normalizedName] ?? {
                name: item.name,
                action: 'create' as UnknownResolutionAction,
                targetId: existingAccounts[0]?.id ?? null,
              };
              return (
                <div
                  key={item.normalizedName}
                  className="p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3 items-center bg-surface"
                >
                  <div>
                    <p className="text-sm font-medium text-fg">{item.name}</p>
                    <p className="text-xs text-fg-muted tabular-nums">
                      {item.occurrences} {item.occurrences === 1 ? 'row' : 'rows'}
                    </p>
                  </div>
                  <Select
                    aria-label={`Resolution for account ${item.name}`}
                    value={current.action}
                    options={ACTION_OPTIONS}
                    onChange={(e) =>
                      onUpdateAccountResolution(item.normalizedName, {
                        ...current,
                        action: e.target.value as UnknownResolutionAction,
                        targetId:
                          e.target.value === 'map'
                            ? current.targetId ?? existingAccounts[0]?.id ?? null
                            : null,
                      })
                    }
                  />
                  {current.action === 'map' ? (
                    <Select
                      aria-label={`Target account for ${item.name}`}
                      value={current.targetId ?? ''}
                      placeholder="Select existing account"
                      options={existingAccounts.map((a) => ({
                        value: a.id,
                        label: `${a.name} (${a.type})`,
                      }))}
                      onChange={(e) =>
                        onUpdateAccountResolution(item.normalizedName, {
                          ...current,
                          targetId: e.target.value,
                        })
                      }
                    />
                  ) : (
                    <p className="text-xs text-fg-muted">
                      {current.action === 'create'
                        ? 'Will create a new bank account inside the transaction.'
                        : 'Rows referencing this account will be skipped.'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {unknownCategories.length > 0 ? (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-fg flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-accent" aria-hidden="true" />
            Unknown Categories ({unknownCategories.length})
          </h3>
          <div className="divide-y divide-line rounded-xl border border-line overflow-hidden">
            {unknownCategories.map((item) => {
              const current = categoryResolutions[item.normalizedName] ?? {
                name: item.name,
                action: 'create' as UnknownResolutionAction,
                targetId: existingCategories[0]?.id ?? null,
              };
              return (
                <div
                  key={item.normalizedName}
                  className="p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3 items-center bg-surface"
                >
                  <div>
                    <p className="text-sm font-medium text-fg">{item.name}</p>
                    <p className="text-xs text-fg-muted tabular-nums">
                      {item.occurrences} {item.occurrences === 1 ? 'row' : 'rows'}
                    </p>
                  </div>
                  <Select
                    aria-label={`Resolution for category ${item.name}`}
                    value={current.action}
                    options={ACTION_OPTIONS}
                    onChange={(e) =>
                      onUpdateCategoryResolution(item.normalizedName, {
                        ...current,
                        action: e.target.value as UnknownResolutionAction,
                        targetId:
                          e.target.value === 'map'
                            ? current.targetId ?? existingCategories[0]?.id ?? null
                            : null,
                      })
                    }
                  />
                  {current.action === 'map' ? (
                    <Select
                      aria-label={`Target category for ${item.name}`}
                      value={current.targetId ?? ''}
                      placeholder="Select existing category"
                      options={existingCategories.map((c) => ({
                        value: c.id,
                        label: `${c.name} (${c.type})`,
                      }))}
                      onChange={(e) =>
                        onUpdateCategoryResolution(item.normalizedName, {
                          ...current,
                          targetId: e.target.value,
                        })
                      }
                    />
                  ) : (
                    <p className="text-xs text-fg-muted">
                      {current.action === 'create'
                        ? 'Will create this category inside the transaction.'
                        : 'Rows referencing this category will be skipped.'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
