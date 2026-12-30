'use client';

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  RefreshCw,
  SkipForward,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { IMPORT_COLUMN_DEFINITIONS, type ImportEntityType } from '@/constants/import-export';
import { cn } from '@/lib/utils';
import { getImportFieldOptions, hasImportFieldDropdown } from '../field-options';
import type {
  AiReviewResponseDTO,
  AiReviewSuggestion,
  ColumnMapping,
  ValidatedImportRow,
} from '../schema';

interface WizardStepPreviewProps {
  targetType: ImportEntityType;
  mapping: ColumnMapping;
  rows: readonly ValidatedImportRow[];
  summary: {
    totalRows: number;
    validCount: number;
    warningCount: number;
    errorCount: number;
    skippedCount: number;
    duplicateCount: number;
  };
  skippedRowNumbers: ReadonlySet<number>;
  existingAccounts?: ReadonlyArray<{ id: string; name: string; type: string; currency: string }>;
  existingCategories?: ReadonlyArray<{ id: string; name: string; type: string }>;
  isValidating: boolean;
  isAiReviewing?: boolean;
  aiReviewResult?: AiReviewResponseDTO | null;
  onCellEdit: (rowNumber: number, header: string, nextValue: string, fieldKey?: string) => void;
  onToggleSkipRow: (rowNumber: number) => void;
  onSkipAllErrorRows: () => void;
  onRevalidate: () => void;
  onRunAiReview?: () => void;
  onApplyAiSuggestions?: (selected: AiReviewSuggestion[]) => void;
  onDismissAiReview?: () => void;
}

type RowFilter = 'all' | 'error' | 'warning' | 'valid';

export function WizardStepPreview({
  targetType,
  mapping,
  rows,
  summary,
  skippedRowNumbers,
  existingAccounts = [],
  existingCategories = [],
  isValidating,
  isAiReviewing = false,
  aiReviewResult = null,
  onCellEdit,
  onToggleSkipRow,
  onSkipAllErrorRows,
  onRevalidate,
  onRunAiReview,
  onApplyAiSuggestions,
  onDismissAiReview,
}: WizardStepPreviewProps) {
  const [filter, setFilter] = useState<RowFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editingCell, setEditingCell] = useState<{ row: number; field: string } | null>(null);
  const [deselectedIds, setDeselectedIds] = useState<Set<string>>(new Set());

  const selectedSuggestions = useMemo(() => {
    if (!aiReviewResult) return [];
    return aiReviewResult.suggestions.filter((s) => !deselectedIds.has(s.id));
  }, [aiReviewResult, deselectedIds]);

  const toggleSuggestion = (id: string) => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleColumns = IMPORT_COLUMN_DEFINITIONS[targetType];

  const filteredRows = useMemo(() => {
    if (filter === 'all') return rows;
    if (filter === 'error') return rows.filter((r) => r.status === 'error');
    if (filter === 'warning') return rows.filter((r) => r.status === 'warning');
    return rows.filter((r) => r.status === 'valid');
  }, [rows, filter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const previewSlice = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-5">
      {/* Compact metric strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
          <p className="text-xs text-fg-muted">Total Rows</p>
          <p className="mt-0.5 text-lg font-semibold text-fg tabular-nums">{summary.totalRows}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
          <p className="text-xs text-fg-muted">Ready</p>
          <p className="mt-0.5 text-lg font-semibold text-gain tabular-nums">
            {summary.validCount}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
          <p className="text-xs text-fg-muted">Warnings</p>
          <p className="mt-0.5 text-lg font-semibold text-warning tabular-nums">
            {summary.warningCount}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
          <p className="text-xs text-fg-muted">Errors</p>
          <p className="mt-0.5 text-lg font-semibold text-loss tabular-nums">
            {summary.errorCount}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5 sm:col-span-1">
          <p className="text-xs text-fg-muted">Skipped</p>
          <p className="mt-0.5 text-lg font-semibold text-fg-secondary tabular-nums">
            {summary.skippedCount}
          </p>
        </div>
      </div>

      {/* Filter bar + actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface-subtle p-1">
          {(
            [
              ['all', `All (${rows.length})`],
              ['error', `Errors (${summary.errorCount})`],
              ['warning', `Warnings (${summary.warningCount})`],
              ['valid', `Clean (${Math.max(0, summary.validCount - summary.warningCount)})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setFilter(id);
                setPage(1);
              }}
              className={cn(
                'h-8 cursor-pointer rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors',
                filter === id
                  ? 'border border-line bg-surface text-fg shadow-sm'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRunAiReview ? (
            <Button
              variant="secondary"
              size="sm"
              loading={isAiReviewing}
              onClick={() => {
                setDeselectedIds(new Set());
                onRunAiReview();
              }}
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              AI Review & Fix
            </Button>
          ) : null}
          {summary.errorCount > 0 ? (
            <Button variant="secondary" size="sm" onClick={onSkipAllErrorRows}>
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              Skip all error rows
            </Button>
          ) : null}
          <Button variant="outline" size="sm" onClick={onRevalidate} loading={isValidating}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Re-validate
          </Button>
        </div>
      </div>

      {/* AI Advisor Review Panel */}
      {aiReviewResult ? (
        <div className="space-y-3 rounded-xl border border-accent/35 bg-accent-soft/10 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <p className="text-xs font-semibold text-fg">AI Data Advisor Review</p>
                <span className="rounded-full border border-accent/30 bg-surface px-2 py-0.5 text-[10px] font-medium text-accent">
                  {aiReviewResult.source === 'ai'
                    ? `AI Enhanced${aiReviewResult.model ? ` · ${aiReviewResult.model}` : ''}`
                    : 'Smart Rules'}
                </span>
              </div>
              <p className="text-xs text-fg-muted">{aiReviewResult.summary}</p>
            </div>
            {onDismissAiReview ? (
              <button
                type="button"
                onClick={onDismissAiReview}
                className="cursor-pointer rounded-lg p-1 text-fg-muted hover:bg-surface hover:text-fg"
                aria-label="Dismiss AI review"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {aiReviewResult.suggestions.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setDeselectedIds(new Set())}
                    className="cursor-pointer font-medium text-accent hover:underline"
                  >
                    Select all ({aiReviewResult.suggestions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDeselectedIds(new Set(aiReviewResult.suggestions.map((s) => s.id)))
                    }
                    className="cursor-pointer text-fg-muted hover:text-fg hover:underline"
                  >
                    Clear selection
                  </button>
                </div>
                {onApplyAiSuggestions ? (
                  <Button
                    size="sm"
                    disabled={selectedSuggestions.length === 0}
                    loading={isValidating}
                    onClick={() => onApplyAiSuggestions(selectedSuggestions)}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Apply {selectedSuggestions.length} selected{' '}
                    {selectedSuggestions.length === 1 ? 'fix' : 'fixes'}
                  </Button>
                ) : null}
              </div>

              <div className="max-h-56 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-surface">
                {aiReviewResult.suggestions.map((sug) => {
                  const checked = !deselectedIds.has(sug.id);
                  return (
                    <label
                      key={sug.id}
                      className="flex cursor-pointer flex-col gap-2 px-3 py-2 text-xs hover:bg-surface-subtle/50 sm:flex-row sm:items-center sm:gap-3"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSuggestion(sug.id)}
                          className="shrink-0 rounded border-line accent-accent"
                        />
                        <span className="shrink-0 font-mono text-[11px] text-fg-muted">
                          #{sug.rowNumber}
                        </span>
                        <span className="shrink-0 font-medium text-fg-secondary capitalize">
                          {sug.field}
                        </span>
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="max-w-[160px] truncate text-fg-muted line-through">
                            {sug.currentValue || '(empty)'}
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
                          <span className="max-w-[180px] truncate font-medium text-gain">
                            {sug.suggestedValue}
                          </span>
                        </div>
                      </div>
                      <span
                        className="max-w-full shrink-0 truncate pl-6 text-[11px] text-fg-muted sm:max-w-[260px] sm:pl-0"
                        title={sug.reason}
                      >
                        {sug.reason}
                      </span>
                    </label>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      <p className="text-xs text-fg-muted">
        Click any cell to edit inline (dropdowns appear for fixed-value, account, and category
        fields), then press Re-validate. Showing {filteredRows.length} matching{' '}
        {filteredRows.length === 1 ? 'row' : 'rows'}.
      </p>

      {/* Desktop responsive table */}
      <div className="overflow-hidden rounded-xl border border-line">
        <div className="max-h-[420px] overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-line bg-surface-subtle">
              <tr>
                <th className="w-14 px-3 py-2.5 font-medium text-fg-muted">Row</th>
                <th className="w-24 px-3 py-2.5 font-medium text-fg-muted">Status</th>
                {visibleColumns.map((col) => {
                  const isMapped = Boolean(mapping[col.key]);
                  return (
                    <th
                      key={col.key}
                      className="px-3 py-2.5 font-medium whitespace-nowrap text-fg-muted"
                      title={
                        isMapped
                          ? `Mapped from column "${mapping[col.key]}"`
                          : 'Not mapped in Step 2 — click any cell below to enter a value inline'
                      }
                    >
                      <span>{col.label}</span>
                      {col.required ? <span className="ml-0.5 text-loss">*</span> : null}
                      {!isMapped && !col.required ? (
                        <span className="ml-1.5 rounded bg-surface px-1.5 py-0.5 text-[10px] font-normal text-fg-muted/80">
                          unmapped
                        </span>
                      ) : null}
                    </th>
                  );
                })}
                <th className="w-24 px-3 py-2.5 text-right font-medium text-fg-muted">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {previewSlice.map((row) => {
                const isSkipped = skippedRowNumbers.has(row.rowNumber) || row.status === 'skipped';
                return (
                  <tr
                    key={row.rowNumber}
                    className={cn(
                      'transition-colors hover:bg-surface-subtle/50',
                      isSkipped && 'opacity-50',
                    )}
                  >
                    <td className="px-3 py-2 font-mono text-fg-muted tabular-nums">
                      #{row.rowNumber}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {isSkipped ? (
                        <span className="inline-flex items-center gap-1 text-fg-muted">
                          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                          Skipped
                        </span>
                      ) : row.status === 'error' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-loss">
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Error
                        </span>
                      ) : row.status === 'warning' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-warning">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          Warning
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-gain">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Valid
                        </span>
                      )}
                    </td>
                    {visibleColumns.map((col) => {
                      const mappedHeader = mapping[col.key] ?? col.key;
                      const value = row.mappedValues[col.key] ?? '';
                      const issue = row.issues.find((i) => i.field === col.key);
                      const isEditing =
                        editingCell?.row === row.rowNumber && editingCell?.field === col.key;
                      const showDropdownHint = hasImportFieldDropdown(targetType, col);
                      const fieldOptions = isEditing
                        ? getImportFieldOptions(
                            targetType,
                            col,
                            {
                              existingAccounts,
                              existingCategories,
                              rowValues: row.mappedValues,
                            },
                            value,
                          )
                        : null;

                      return (
                        <td
                          key={col.key}
                          className={cn(
                            'max-w-[220px] px-2.5 py-1.5 align-top',
                            isEditing && 'min-w-[160px]',
                            issue?.severity === 'error' && 'bg-loss-soft/40',
                            issue?.severity === 'warning' && 'bg-warning-soft/30',
                          )}
                        >
                          {isEditing ? (
                            fieldOptions ? (
                              <Select
                                autoFocus
                                aria-label={`Edit ${col.label} for row ${row.rowNumber}`}
                                value={value}
                                placeholder={fieldOptions.placeholder}
                                options={fieldOptions.options}
                                onChange={(e) =>
                                  onCellEdit(row.rowNumber, mappedHeader, e.target.value, col.key)
                                }
                                onBlur={() => setEditingCell(null)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === 'Escape') {
                                    setEditingCell(null);
                                  }
                                }}
                                className="h-8 min-h-0 min-w-[140px] rounded-lg py-0 pr-8 pl-2 text-xs"
                              />
                            ) : (
                              <Input
                                autoFocus
                                aria-label={`Edit ${col.label} for row ${row.rowNumber}`}
                                value={value}
                                onChange={(e) =>
                                  onCellEdit(row.rowNumber, mappedHeader, e.target.value, col.key)
                                }
                                onBlur={() => setEditingCell(null)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === 'Escape') {
                                    setEditingCell(null);
                                  }
                                }}
                                className="h-8 min-h-0 rounded-lg px-2 text-xs"
                              />
                            )
                          ) : (
                            <button
                              type="button"
                              disabled={isSkipped}
                              onClick={() => setEditingCell({ row: row.rowNumber, field: col.key })}
                              className={cn(
                                'flex w-full items-center justify-between gap-1 rounded px-1 py-1 text-left hover:bg-surface',
                                showDropdownHint ? 'cursor-pointer' : 'cursor-text',
                              )}
                              title={
                                value
                                  ? `${value} (${showDropdownHint ? 'Click to select' : 'Click to edit'})`
                                  : showDropdownHint
                                    ? 'Click to select'
                                    : 'Click to edit'
                              }
                            >
                              <span
                                className={cn(
                                  'min-w-0 truncate',
                                  (col.dataType === 'money' || col.dataType === 'number') &&
                                    'tabular-nums',
                                  !value && 'text-fg-muted italic',
                                )}
                              >
                                {value || '—'}
                              </span>
                              {showDropdownHint && !isSkipped ? (
                                <ChevronDown
                                  className="h-3 w-3 shrink-0 text-fg-muted opacity-70"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </button>
                          )}
                          {issue ? (
                            <p
                              className={cn(
                                'mt-0.5 text-[11px] leading-snug',
                                issue.severity === 'error' ? 'text-loss' : 'text-warning',
                              )}
                            >
                              {issue.message}
                            </p>
                          ) : null}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleSkipRow(row.rowNumber)}
                        className="cursor-pointer text-xs font-medium text-accent hover:underline"
                      >
                        {isSkipped ? 'Include' : 'Skip'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filteredRows.length > pageSize ? (
          <div className="px-3 pb-3">
            <Pagination
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredRows.length}
              pageSize={pageSize}
              pageSizeOptions={[25, 50, 100]}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
