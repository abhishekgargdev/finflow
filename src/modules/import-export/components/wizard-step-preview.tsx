'use client';

import { AlertTriangle, CheckCircle2, RefreshCw, SkipForward, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  IMPORT_COLUMN_DEFINITIONS,
  type ImportEntityType,
} from '@/constants/import-export';
import { cn } from '@/lib/utils';
import type { ColumnMapping, ValidatedImportRow } from '../schema';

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
  isValidating: boolean;
  onCellEdit: (rowNumber: number, header: string, nextValue: string) => void;
  onToggleSkipRow: (rowNumber: number) => void;
  onSkipAllErrorRows: () => void;
  onRevalidate: () => void;
}

type RowFilter = 'all' | 'error' | 'warning' | 'valid';

export function WizardStepPreview({
  targetType,
  mapping,
  rows,
  summary,
  skippedRowNumbers,
  isValidating,
  onCellEdit,
  onToggleSkipRow,
  onSkipAllErrorRows,
  onRevalidate,
}: WizardStepPreviewProps) {
  const [filter, setFilter] = useState<RowFilter>('all');
  const [editingCell, setEditingCell] = useState<{ row: number; field: string } | null>(null);

  const visibleColumns = useMemo(
    () =>
      IMPORT_COLUMN_DEFINITIONS[targetType].filter(
        (def) => def.required || Boolean(mapping[def.key]),
      ),
    [targetType, mapping],
  );

  const filteredRows = useMemo(() => {
    if (filter === 'all') return rows;
    if (filter === 'error') return rows.filter((r) => r.status === 'error');
    if (filter === 'warning') return rows.filter((r) => r.status === 'warning');
    return rows.filter((r) => r.status === 'valid');
  }, [rows, filter]);

  const previewSlice = filteredRows.slice(0, 100);

  return (
    <div className="space-y-5">
      {/* Compact metric strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
          <p className="text-xs text-fg-muted">Total Rows</p>
          <p className="text-lg font-semibold text-fg tabular-nums mt-0.5">{summary.totalRows}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
          <p className="text-xs text-fg-muted">Ready</p>
          <p className="text-lg font-semibold text-gain tabular-nums mt-0.5">{summary.validCount}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
          <p className="text-xs text-fg-muted">Warnings</p>
          <p className="text-lg font-semibold text-warning tabular-nums mt-0.5">
            {summary.warningCount}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
          <p className="text-xs text-fg-muted">Errors</p>
          <p className="text-lg font-semibold text-loss tabular-nums mt-0.5">{summary.errorCount}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5 col-span-2 sm:col-span-1">
          <p className="text-xs text-fg-muted">Skipped</p>
          <p className="text-lg font-semibold text-fg-secondary tabular-nums mt-0.5">
            {summary.skippedCount}
          </p>
        </div>
      </div>

      {/* Filter bar + actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl bg-surface-subtle p-1 border border-line">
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
              onClick={() => setFilter(id)}
              className={cn(
                'h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                filter === id
                  ? 'bg-surface text-fg border border-line shadow-sm'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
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

      <p className="text-xs text-fg-muted">
        Click any cell to edit inline, then press Re-validate. Showing up to 100 rows in preview
        ({filteredRows.length} matching).
      </p>

      {/* Desktop responsive table */}
      <div className="rounded-xl border border-line overflow-hidden">
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-surface-subtle sticky top-0 z-10 border-b border-line">
              <tr>
                <th className="py-2.5 px-3 font-medium text-fg-muted w-14">Row</th>
                <th className="py-2.5 px-3 font-medium text-fg-muted w-24">Status</th>
                {visibleColumns.map((col) => (
                  <th key={col.key} className="py-2.5 px-3 font-medium text-fg-muted whitespace-nowrap">
                    {col.label}
                    {col.required ? <span className="text-loss ml-0.5">*</span> : null}
                  </th>
                ))}
                <th className="py-2.5 px-3 font-medium text-fg-muted text-right w-24">Action</th>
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
                    <td className="py-2 px-3 tabular-nums text-fg-muted font-mono">
                      #{row.rowNumber}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      {isSkipped ? (
                        <span className="inline-flex items-center gap-1 text-fg-muted">
                          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                          Skipped
                        </span>
                      ) : row.status === 'error' ? (
                        <span className="inline-flex items-center gap-1 text-loss font-medium">
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Error
                        </span>
                      ) : row.status === 'warning' ? (
                        <span className="inline-flex items-center gap-1 text-warning font-medium">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          Warning
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-gain font-medium">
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

                      return (
                        <td
                          key={col.key}
                          className={cn(
                            'py-1.5 px-2.5 align-top max-w-[220px]',
                            issue?.severity === 'error' && 'bg-loss-soft/40',
                            issue?.severity === 'warning' && 'bg-warning-soft/30',
                          )}
                        >
                          {isEditing ? (
                            <Input
                              autoFocus
                              value={value}
                              onChange={(e) => onCellEdit(row.rowNumber, mappedHeader, e.target.value)}
                              onBlur={() => setEditingCell(null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Escape') {
                                  setEditingCell(null);
                                }
                              }}
                              className="h-8 min-h-0 px-2 text-xs rounded-lg"
                            />
                          ) : (
                            <button
                              type="button"
                              disabled={isSkipped}
                              onClick={() => setEditingCell({ row: row.rowNumber, field: col.key })}
                              className="w-full text-left truncate py-1 px-1 rounded hover:bg-surface cursor-text"
                              title={value || 'Click to edit'}
                            >
                              <span
                                className={cn(
                                  'block truncate',
                                  (col.dataType === 'money' || col.dataType === 'number') &&
                                    'tabular-nums',
                                  !value && 'text-fg-muted italic',
                                )}
                              >
                                {value || '—'}
                              </span>
                            </button>
                          )}
                          {issue ? (
                            <p
                              className={cn(
                                'text-[11px] leading-snug mt-0.5',
                                issue.severity === 'error' ? 'text-loss' : 'text-warning',
                              )}
                            >
                              {issue.message}
                            </p>
                          ) : null}
                        </td>
                      );
                    })}
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleSkipRow(row.rowNumber)}
                        className="text-xs font-medium text-accent hover:underline cursor-pointer"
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
      </div>
    </div>
  );
}
