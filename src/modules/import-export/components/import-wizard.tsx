'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { FileDropzone } from '@/components/common/file-dropzone';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import {
  IMPORT_COLUMN_DEFINITIONS,
  IMPORT_ENTITY_META,
  IMPORT_ENTITY_TYPES,
  IMPORT_LIMITS,
  type DuplicateStrategy,
  type ImportEntityType,
} from '@/constants/import-export';
import { cn } from '@/lib/utils';
import {
  useAiReviewImportMutation,
  useCommitImportMutation,
  useDownloadErrorReportMutation,
  useDownloadTemplateMutation,
  useParseImportMutation,
  useValidateImportMutation,
} from '../hooks';
import type {
  AiReviewResponseDTO,
  AiReviewSuggestion,
  ColumnMapping,
  CommitImportResponseDTO,
  ParseImportResponseDTO,
  RawImportRow,
  UnknownResolution,
  ValidateImportResponseDTO,
} from '../schema';
import { WizardStepPreview } from './wizard-step-preview';
import { WizardStepDuplicates, WizardStepResolve } from './wizard-step-resolve';

const STEPS = [
  { id: 1, label: 'Upload' },
  { id: 2, label: 'Map Columns' },
  { id: 3, label: 'Validate & Fix' },
  { id: 4, label: 'Duplicates' },
  { id: 5, label: 'Resolve' },
  { id: 6, label: 'Commit' },
] as const;

export function ImportWizard({
  onImportComplete,
  onOpenBackupTab,
}: {
  onImportComplete?: () => void;
  onOpenBackupTab?: () => void;
}) {
  const [step, setStep] = useState<number>(1);
  const [targetType, setTargetType] = useState<ImportEntityType>('expenses');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParseImportResponseDTO | null>(null);
  const [rows, setRows] = useState<RawImportRow[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [skippedRows, setSkippedRows] = useState<Set<number>>(new Set());
  const [validation, setValidation] = useState<ValidateImportResponseDTO | null>(null);
  const [aiReviewResult, setAiReviewResult] = useState<AiReviewResponseDTO | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>('skip');
  const [accountResolutions, setAccountResolutions] = useState<Record<string, UnknownResolution>>(
    {},
  );
  const [categoryResolutions, setCategoryResolutions] = useState<Record<string, UnknownResolution>>(
    {},
  );
  const [commitResult, setCommitResult] = useState<CommitImportResponseDTO | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    currentBatch: number;
    totalBatches: number;
    processedRows: number;
    totalRows: number;
  } | null>(null);

  const queryClient = useQueryClient();
  const { toast } = useToast();
  const downloadTemplate = useDownloadTemplateMutation();
  const parseMutation = useParseImportMutation();
  const aiReviewMutation = useAiReviewImportMutation();
  const validateMutation = useValidateImportMutation();
  const commitMutation = useCommitImportMutation({ silent: true });
  const errorReportMutation = useDownloadErrorReportMutation();

  const handleFileSelect = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setUploadedFile(file);
    const data = await parseMutation.mutateAsync({ file, targetType });
    setParsed(data);
    setTargetType(data.targetType);
    setRows(data.rows);
    setMapping(data.suggestedMapping);
    setSkippedRows(new Set());
    setValidation(null);
    setAiReviewResult(null);
    setCommitResult(null);
    setStep(2);
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!uploadedFile) return;
    const data = await parseMutation.mutateAsync({ file: uploadedFile, targetType, sheetName });
    setParsed(data);
    setTargetType(data.targetType);
    setRows(data.rows);
    setMapping(data.suggestedMapping);
    setSkippedRows(new Set());
    setAiReviewResult(null);
  };

  const runValidation = async (nextSkipped?: Set<number>, overrideRows?: RawImportRow[]) => {
    const skippedList = Array.from(nextSkipped ?? skippedRows);
    const res = await validateMutation.mutateAsync({
      targetType,
      mapping,
      rows: overrideRows ?? rows,
      skippedRowNumbers: skippedList,
    });
    setValidation(res);

    const nextAccRes: Record<string, UnknownResolution> = { ...accountResolutions };
    for (const item of res.unknownAccounts) {
      if (!nextAccRes[item.normalizedName]) {
        nextAccRes[item.normalizedName] = {
          name: item.name,
          action: 'create',
          targetId: null,
        };
      }
    }
    setAccountResolutions(nextAccRes);

    const nextCatRes: Record<string, UnknownResolution> = { ...categoryResolutions };
    for (const item of res.unknownCategories) {
      if (!nextCatRes[item.normalizedName]) {
        nextCatRes[item.normalizedName] = {
          name: item.name,
          action: 'create',
          targetId: null,
        };
      }
    }
    setCategoryResolutions(nextCatRes);
    return res;
  };

  const handleRunAiReview = async () => {
    const result = await aiReviewMutation.mutateAsync({
      targetType,
      mapping,
      rows,
      useAi: true,
    });
    setAiReviewResult(result);
  };

  const handleApplyAiSuggestions = async (selected: AiReviewSuggestion[]) => {
    if (selected.length === 0) return;
    const editsByRow = new Map<number, Array<{ header: string; value: string }>>();
    for (const sug of selected) {
      const list = editsByRow.get(sug.rowNumber) ?? [];
      list.push({ header: sug.header, value: sug.suggestedValue });
      editsByRow.set(sug.rowNumber, list);
    }

    const updatedRows = rows.map((r) => {
      const edits = editsByRow.get(r.rowNumber);
      if (!edits) return r;
      const nextCells = { ...r.cells };
      for (const edit of edits) {
        nextCells[edit.header] = edit.value;
      }
      return { ...r, cells: nextCells };
    });

    setRows(updatedRows);
    setAiReviewResult(null);
    await runValidation(skippedRows, updatedRows);
  };

  const handleNextFromMapping = async () => {
    await runValidation();
    setStep(3);
  };

  const handleCellEdit = (
    rowNumber: number,
    header: string,
    nextValue: string,
    fieldKey?: string,
  ) => {
    if (fieldKey && !mapping[fieldKey]) {
      setMapping((prev) => ({ ...prev, [fieldKey]: header }));
    }
    setRows((prev) =>
      prev.map((r) =>
        r.rowNumber === rowNumber ? { ...r, cells: { ...r.cells, [header]: nextValue } } : r,
      ),
    );
    setValidation((prev) =>
      prev
        ? {
            ...prev,
            rows: prev.rows.map((r) => {
              if (r.rowNumber !== rowNumber) return r;
              const updatedCells = { ...r.cells, [header]: nextValue };
              const updatedMapped = { ...r.mappedValues };
              if (fieldKey) {
                updatedMapped[fieldKey] = nextValue;
              }
              for (const [key, mappedHeader] of Object.entries(mapping)) {
                if (mappedHeader === header) {
                  updatedMapped[key] = nextValue;
                }
              }
              return { ...r, cells: updatedCells, mappedValues: updatedMapped };
            }),
          }
        : null,
    );
  };

  const handleToggleSkipRow = (rowNumber: number) => {
    const next = new Set(skippedRows);
    if (next.has(rowNumber)) next.delete(rowNumber);
    else next.add(rowNumber);
    setSkippedRows(next);
  };

  const handleSkipAllErrorRows = async () => {
    if (!validation) return;
    const next = new Set(skippedRows);
    for (const row of validation.rows) {
      if (row.status === 'error') next.add(row.rowNumber);
    }
    setSkippedRows(next);
    await runValidation(next);
  };

  const handleCommit = async () => {
    if (!parsed) return;
    const batchSize = IMPORT_LIMITS.COMMIT_BATCH_SIZE;
    const chunks: RawImportRow[][] = [];
    for (let i = 0; i < rows.length; i += batchSize) {
      chunks.push(rows.slice(i, i + batchSize));
    }

    const totalBatches = Math.max(1, chunks.length);
    const skippedList = Array.from(skippedRows);
    const accountResList = Object.values(accountResolutions);
    const categoryResList = Object.values(categoryResolutions);

    let lastJobId = '';
    const aggCounts = {
      total: 0,
      imported: 0,
      overwritten: 0,
      skipped: 0,
      failed: 0,
      createdAccounts: 0,
      createdCategories: 0,
    };
    const aggFailedRows: CommitImportResponseDTO['failedRows'] = [];

    try {
      for (let idx = 0; idx < chunks.length; idx += 1) {
        const chunk = chunks[idx];
        const processedBefore = idx * batchSize;
        setBatchProgress({
          currentBatch: idx + 1,
          totalBatches,
          processedRows: processedBefore,
          totalRows: rows.length,
        });

        const res = await commitMutation.mutateAsync({
          fileName: parsed.fileName,
          fileType: parsed.fileType,
          targetType,
          mapping,
          rows: chunk,
          skippedRowNumbers: skippedList,
          duplicateStrategy,
          accountResolutions: accountResList,
          categoryResolutions: categoryResList,
          batchIndex: idx,
          totalBatches,
        });

        lastJobId = res.jobId;
        aggCounts.total += res.counts.total;
        aggCounts.imported += res.counts.imported;
        aggCounts.overwritten += res.counts.overwritten;
        aggCounts.skipped += res.counts.skipped;
        aggCounts.failed += res.counts.failed;
        aggCounts.createdAccounts += res.counts.createdAccounts;
        aggCounts.createdCategories += res.counts.createdCategories;
        aggFailedRows.push(...res.failedRows);

        setBatchProgress({
          currentBatch: idx + 1,
          totalBatches,
          processedRows: Math.min(rows.length, processedBefore + chunk.length),
          totalRows: rows.length,
        });
      }

      const finalStatus: CommitImportResponseDTO['status'] =
        aggCounts.imported + aggCounts.overwritten === 0 && aggCounts.failed > 0
          ? 'failed'
          : aggCounts.failed > 0
            ? 'partial'
            : 'completed';

      setCommitResult({
        jobId: lastJobId,
        status: finalStatus,
        counts: aggCounts,
        failedRows: aggFailedRows,
        batchCount: totalBatches,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['import-export'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['categories'] }),
        queryClient.invalidateQueries({ queryKey: ['income'] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['budgets'] }),
        queryClient.invalidateQueries({ queryKey: ['loans'] }),
        queryClient.invalidateQueries({ queryKey: ['investments'] }),
      ]);
      toast({
        title: 'Import completed',
        description: `${aggCounts.imported} imported, ${aggCounts.overwritten} overwritten, ${aggCounts.skipped} skipped across ${totalBatches} batch${totalBatches === 1 ? '' : 'es'}.`,
        variant: aggCounts.failed > 0 ? 'warning' : 'success',
      });
      setStep(6);
      onImportComplete?.();
    } catch (error) {
      toast({
        title: 'Batch import paused',
        description:
          error instanceof Error
            ? error.message
            : 'A batch failed. Already-committed batches are saved in Import History.',
        variant: 'error',
      });
    } finally {
      setBatchProgress(null);
    }
  };

  const handleReset = () => {
    setStep(1);
    setUploadedFile(null);
    setParsed(null);
    setRows([]);
    setMapping({});
    setSkippedRows(new Set());
    setValidation(null);
    setAiReviewResult(null);
    setCommitResult(null);
  };

  const columnDefs = IMPORT_COLUMN_DEFINITIONS[targetType];

  return (
    <Card>
      <CardHeader className="flex-col items-stretch border-b border-line pb-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <CardTitle>Guided Spreadsheet Import</CardTitle>
            <CardDescription>
              Upload Excel (.xlsx), CSV, or JSON files with live column mapping, AI data review &
              auto-fix, Zod validation, duplicate detection, and atomic balance updates.
            </CardDescription>
          </div>
          {step > 1 ? (
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                loading={downloadTemplate.isPending}
                onClick={() => downloadTemplate.mutate(targetType)}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download sample file
              </Button>
              <Button variant="ghost" size="sm" onClick={handleReset}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Start over
              </Button>
            </div>
          ) : null}
        </div>

        {/* Stepper */}
        <ol
          className="grid w-full grid-cols-2 gap-2 pt-4 sm:grid-cols-3 lg:grid-cols-6"
          aria-label="Import steps"
        >
          {STEPS.map((s) => {
            const completed = step > s.id;
            const active = step === s.id;
            return (
              <li
                key={s.id}
                className={cn(
                  'flex items-center justify-center rounded-xl border px-3 py-2 text-center text-xs whitespace-nowrap transition-colors',
                  active
                    ? 'border-accent bg-accent-soft/25 font-semibold text-accent'
                    : completed
                      ? 'border-gain/40 bg-gain-soft/20 font-medium text-gain'
                      : 'border-line bg-surface-subtle/60 text-fg-muted',
                )}
              >
                <span className="mr-1.5 tabular-nums">{s.id}.</span>
                <span>{s.label}</span>
              </li>
            );
          })}
        </ol>
      </CardHeader>

      <CardContent className="pt-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {step === 1 ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="import-target-type"
                      className="text-xs font-medium text-fg-secondary"
                    >
                      1. Choose data type to import
                    </label>
                    <Select
                      id="import-target-type"
                      value={targetType}
                      options={IMPORT_ENTITY_TYPES.map((type) => ({
                        value: type,
                        label: IMPORT_ENTITY_META[type].label,
                      }))}
                      onChange={(e) => setTargetType(e.target.value as ImportEntityType)}
                    />
                    <p className="text-xs text-fg-muted">
                      {IMPORT_ENTITY_META[targetType].description}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-fg">Need a pre-formatted template?</p>
                      <p className="mt-0.5 text-xs text-fg-muted">
                        Includes dropdowns for your accounts & categories + Instructions sheet.
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={downloadTemplate.isPending}
                      onClick={() => downloadTemplate.mutate(targetType)}
                    >
                      <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                      .xlsx Sample
                    </Button>
                  </div>
                </div>

                <FileDropzone
                  accept=".xlsx,.csv,.json,application/json"
                  maxSizeMb={10}
                  disabled={parseMutation.isPending}
                  onFilesSelected={handleFileSelect}
                  helperText={
                    parseMutation.isPending
                      ? 'Parsing file on server...'
                      : 'Drag and drop a .xlsx, .csv (max 5 MB), or .json file (max 10 MB, single or multi-module)'
                  }
                />
              </div>
            ) : null}

            {step === 2 && parsed ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle/60 px-4 py-3">
                  <div className="text-xs text-fg-secondary">
                    <span className="font-semibold text-fg">{parsed.fileName}</span>
                    {' · '}
                    <span className="tabular-nums">{parsed.totalRows} rows</span>
                    {' · '}
                    <span>{parsed.headers.length} columns detected</span>
                  </div>
                  {parsed.sheets.length > 1 ? (
                    <div className="w-full sm:w-56">
                      <Select
                        aria-label="Select worksheet or module"
                        value={parsed.selectedSheet}
                        options={parsed.sheets.map((s) => ({ value: s, label: `Module: ${s}` }))}
                        onChange={(e) => handleSheetChange(e.target.value)}
                      />
                    </div>
                  ) : null}
                </div>

                {parsed.isMultiModule ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/35 bg-accent-soft/10 px-4 py-3">
                    <p className="text-xs text-fg-secondary">
                      Multi-module JSON detected ({parsed.sheets.join(', ')}). Previewing{' '}
                      <span className="font-semibold text-fg">{parsed.selectedSheet}</span> — switch
                      modules above, or restore every module together in one click.
                    </p>
                    {onOpenBackupTab ? (
                      <Button variant="secondary" size="sm" onClick={onOpenBackupTab}>
                        Import All Modules Together
                      </Button>
                    ) : null}
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {columnDefs.map((col) => (
                    <div
                      key={col.key}
                      className="space-y-2 rounded-xl border border-line bg-surface p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor={`map-${col.key}`} className="text-xs font-semibold text-fg">
                          {col.label}
                          {col.required ? <span className="ml-1 text-loss">*</span> : null}
                        </label>
                        <span className="text-[11px] text-fg-muted">e.g. {col.example}</span>
                      </div>
                      <Select
                        id={`map-${col.key}`}
                        value={mapping[col.key] ?? ''}
                        options={[
                          { value: '', label: '— Do not map —' },
                          ...(mapping[col.key] && !parsed.headers.includes(mapping[col.key]!)
                            ? [
                                {
                                  value: mapping[col.key]!,
                                  label: `${mapping[col.key]!} (inline edited)`,
                                },
                              ]
                            : []),
                          ...parsed.headers.map((h) => ({ value: h, label: h })),
                        ]}
                        onChange={(e) =>
                          setMapping((prev) => ({
                            ...prev,
                            [col.key]: e.target.value || null,
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <Button variant="ghost" onClick={() => setStep(1)}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button onClick={handleNextFromMapping} loading={validateMutation.isPending}>
                    Validate rows
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : null}

            {step === 3 && validation ? (
              <div className="space-y-5">
                <WizardStepPreview
                  targetType={targetType}
                  mapping={mapping}
                  rows={validation.rows}
                  summary={validation.summary}
                  skippedRowNumbers={skippedRows}
                  existingAccounts={validation.existingAccounts}
                  existingCategories={validation.existingCategories}
                  isValidating={validateMutation.isPending}
                  isAiReviewing={aiReviewMutation.isPending}
                  aiReviewResult={aiReviewResult}
                  onCellEdit={handleCellEdit}
                  onToggleSkipRow={handleToggleSkipRow}
                  onSkipAllErrorRows={handleSkipAllErrorRows}
                  onRevalidate={() => void runValidation()}
                  onRunAiReview={() => void handleRunAiReview()}
                  onApplyAiSuggestions={(selected) => void handleApplyAiSuggestions(selected)}
                  onDismissAiReview={() => setAiReviewResult(null)}
                />
                <div className="flex items-center justify-between pt-2">
                  <Button variant="ghost" onClick={() => setStep(2)}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to mapping
                  </Button>
                  <Button onClick={() => setStep(4)}>
                    Duplicate handling
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : null}

            {step === 4 && validation ? (
              <div className="space-y-5">
                <WizardStepDuplicates
                  duplicateCount={validation.summary.duplicateCount}
                  strategy={duplicateStrategy}
                  onChange={setDuplicateStrategy}
                />
                <div className="flex items-center justify-between pt-2">
                  <Button variant="ghost" onClick={() => setStep(3)}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to preview
                  </Button>
                  <Button onClick={() => setStep(5)}>
                    Resolve accounts & categories
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : null}

            {step === 5 && validation ? (
              <div className="space-y-5">
                <WizardStepResolve
                  unknownAccounts={validation.unknownAccounts}
                  unknownCategories={validation.unknownCategories}
                  existingAccounts={validation.existingAccounts}
                  existingCategories={validation.existingCategories}
                  accountResolutions={accountResolutions}
                  categoryResolutions={categoryResolutions}
                  onUpdateAccountResolution={(key, next) =>
                    setAccountResolutions((prev) => ({ ...prev, [key]: next }))
                  }
                  onUpdateCategoryResolution={(key, next) =>
                    setCategoryResolutions((prev) => ({ ...prev, [key]: next }))
                  }
                />

                {batchProgress ? (
                  <div className="space-y-2 rounded-xl border border-line bg-surface-subtle/60 p-4">
                    <div className="flex items-center justify-between text-xs font-medium text-fg">
                      <span>
                        Importing batch {batchProgress.currentBatch} of {batchProgress.totalBatches}
                        ...
                      </span>
                      <span className="text-fg-muted tabular-nums">
                        {batchProgress.processedRows} / {batchProgress.totalRows} rows
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                      <div
                        className="h-full rounded-full bg-accent transition-all duration-300"
                        style={{
                          width: `${Math.max(
                            4,
                            Math.round(
                              (batchProgress.processedRows / Math.max(1, batchProgress.totalRows)) *
                                100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : null}

                <div className="flex items-center justify-between pt-2">
                  <Button
                    variant="ghost"
                    onClick={() => setStep(4)}
                    disabled={Boolean(batchProgress) || commitMutation.isPending}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button
                    onClick={handleCommit}
                    loading={Boolean(batchProgress) || commitMutation.isPending}
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    Commit import ({validation.summary.validCount} rows)
                  </Button>
                </div>
              </div>
            ) : null}

            {step === 6 && commitResult ? (
              <div className="space-y-5">
                <div className="flex items-start gap-3.5 rounded-xl border border-gain/40 bg-gain-soft/15 p-5">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-gain" aria-hidden="true" />
                  <div>
                    <h3 className="text-base font-semibold text-fg">Import finished</h3>
                    <p className="mt-1 text-xs text-fg-muted">
                      Processed across {commitResult.batchCount}{' '}
                      {commitResult.batchCount === 1 ? 'batch' : 'batches'} in a single atomic
                      transaction. You can undo this import anytime from the Import History tab.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                    <p className="text-xs text-fg-muted">Imported</p>
                    <p className="mt-0.5 text-xl font-semibold text-gain tabular-nums">
                      {commitResult.counts.imported}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                    <p className="text-xs text-fg-muted">Overwritten</p>
                    <p className="mt-0.5 text-xl font-semibold text-accent tabular-nums">
                      {commitResult.counts.overwritten}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                    <p className="text-xs text-fg-muted">Skipped</p>
                    <p className="mt-0.5 text-xl font-semibold text-fg-secondary tabular-nums">
                      {commitResult.counts.skipped}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                    <p className="text-xs text-fg-muted">Failed</p>
                    <p className="mt-0.5 text-xl font-semibold text-loss tabular-nums">
                      {commitResult.counts.failed}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {commitResult.failedRows.length > 0 && parsed ? (
                    <Button
                      variant="secondary"
                      loading={errorReportMutation.isPending}
                      onClick={() =>
                        errorReportMutation.mutate({
                          targetType,
                          fileName: parsed.fileName,
                          headers: parsed.headers,
                          rows: commitResult.failedRows,
                        })
                      }
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Download error report (.xlsx)
                    </Button>
                  ) : (
                    <span className="text-xs text-fg-muted">Zero failed rows.</span>
                  )}

                  <Button onClick={handleReset}>Import another file</Button>
                </div>
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
