'use client';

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
import {
  IMPORT_COLUMN_DEFINITIONS,
  IMPORT_ENTITY_META,
  IMPORT_ENTITY_TYPES,
  type DuplicateStrategy,
  type ImportEntityType,
} from '@/constants/import-export';
import { cn } from '@/lib/utils';
import {
  useCommitImportMutation,
  useDownloadErrorReportMutation,
  useDownloadTemplateMutation,
  useParseImportMutation,
  useValidateImportMutation,
} from '../hooks';
import type {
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

export function ImportWizard({ onImportComplete }: { onImportComplete?: () => void }) {
  const [step, setStep] = useState<number>(1);
  const [targetType, setTargetType] = useState<ImportEntityType>('expenses');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParseImportResponseDTO | null>(null);
  const [rows, setRows] = useState<RawImportRow[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [skippedRows, setSkippedRows] = useState<Set<number>>(new Set());
  const [validation, setValidation] = useState<ValidateImportResponseDTO | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>('skip');
  const [accountResolutions, setAccountResolutions] = useState<Record<string, UnknownResolution>>(
    {},
  );
  const [categoryResolutions, setCategoryResolutions] = useState<Record<string, UnknownResolution>>(
    {},
  );
  const [commitResult, setCommitResult] = useState<CommitImportResponseDTO | null>(null);

  const downloadTemplate = useDownloadTemplateMutation();
  const parseMutation = useParseImportMutation();
  const validateMutation = useValidateImportMutation();
  const commitMutation = useCommitImportMutation();
  const errorReportMutation = useDownloadErrorReportMutation();

  const handleFileSelect = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setUploadedFile(file);
    const data = await parseMutation.mutateAsync({ file, targetType });
    setParsed(data);
    setRows(data.rows);
    setMapping(data.suggestedMapping);
    setSkippedRows(new Set());
    setValidation(null);
    setCommitResult(null);
    setStep(2);
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!uploadedFile) return;
    const data = await parseMutation.mutateAsync({ file: uploadedFile, targetType, sheetName });
    setParsed(data);
    setRows(data.rows);
    setMapping(data.suggestedMapping);
    setSkippedRows(new Set());
  };

  const runValidation = async (nextSkipped?: Set<number>) => {
    const skippedList = Array.from(nextSkipped ?? skippedRows);
    const res = await validateMutation.mutateAsync({
      targetType,
      mapping,
      rows,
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

  const handleNextFromMapping = async () => {
    await runValidation();
    setStep(3);
  };

  const handleCellEdit = (rowNumber: number, header: string, nextValue: string) => {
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
              for (const [fieldKey, mappedHeader] of Object.entries(mapping)) {
                if (mappedHeader === header) {
                  updatedMapped[fieldKey] = nextValue;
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
    const result = await commitMutation.mutateAsync({
      fileName: parsed.fileName,
      fileType: parsed.fileType,
      targetType,
      mapping,
      rows,
      skippedRowNumbers: Array.from(skippedRows),
      duplicateStrategy,
      accountResolutions: Object.values(accountResolutions),
      categoryResolutions: Object.values(categoryResolutions),
    });
    setCommitResult(result);
    setStep(6);
    onImportComplete?.();
  };

  const handleReset = () => {
    setStep(1);
    setUploadedFile(null);
    setParsed(null);
    setRows([]);
    setMapping({});
    setSkippedRows(new Set());
    setValidation(null);
    setCommitResult(null);
  };

  const columnDefs = IMPORT_COLUMN_DEFINITIONS[targetType];

  return (
    <Card>
      <CardHeader className="border-b border-line pb-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <CardTitle>Guided Spreadsheet Import</CardTitle>
            <CardDescription>
              Upload Excel (.xlsx) or CSV files with live column mapping, Zod row validation,
              duplicate detection, and atomic balance updates.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              loading={downloadTemplate.isPending}
              onClick={() => downloadTemplate.mutate(targetType)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download sample file
            </Button>
            {step > 1 ? (
              <Button variant="ghost" size="sm" onClick={handleReset}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Start over
              </Button>
            ) : null}
          </div>
        </div>

        {/* Stepper */}
        <ol className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-4" aria-label="Import steps">
          {STEPS.map((s) => {
            const completed = step > s.id;
            const active = step === s.id;
            return (
              <li
                key={s.id}
                className={cn(
                  'rounded-lg border px-2.5 py-2 text-xs transition-colors',
                  active
                    ? 'border-accent bg-accent-soft/20 text-fg font-semibold'
                    : completed
                      ? 'border-gain/40 bg-gain-soft/20 text-gain font-medium'
                      : 'border-line bg-surface-subtle/50 text-fg-muted',
                )}
              >
                <span className="tabular-nums mr-1.5">{s.id}.</span>
                {s.label}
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
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                  <div className="space-y-1.5">
                    <label htmlFor="import-target-type" className="text-xs font-medium text-fg-secondary">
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
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-fg">Need a pre-formatted template?</p>
                      <p className="text-xs text-fg-muted mt-0.5">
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
                  accept=".xlsx,.csv"
                  maxSizeMb={5}
                  disabled={parseMutation.isPending}
                  onFilesSelected={handleFileSelect}
                  helperText={
                    parseMutation.isPending
                      ? 'Parsing spreadsheet on server...'
                      : 'Drag and drop a .xlsx or .csv file (max 5 MB, up to 5,000 rows)'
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
                    <div className="w-56">
                      <Select
                        aria-label="Select worksheet"
                        value={parsed.selectedSheet}
                        options={parsed.sheets.map((s) => ({ value: s, label: `Sheet: ${s}` }))}
                        onChange={(e) => handleSheetChange(e.target.value)}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {columnDefs.map((col) => (
                    <div
                      key={col.key}
                      className="rounded-xl border border-line bg-surface p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`map-${col.key}`}
                          className="text-xs font-semibold text-fg"
                        >
                          {col.label}
                          {col.required ? <span className="text-loss ml-1">*</span> : null}
                        </label>
                        <span className="text-[11px] text-fg-muted">
                          e.g. {col.example}
                        </span>
                      </div>
                      <Select
                        id={`map-${col.key}`}
                        value={mapping[col.key] ?? ''}
                        options={[
                          { value: '', label: '— Do not map —' },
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
                  <Button
                    onClick={handleNextFromMapping}
                    loading={validateMutation.isPending}
                  >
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
                  isValidating={validateMutation.isPending}
                  onCellEdit={handleCellEdit}
                  onToggleSkipRow={handleToggleSkipRow}
                  onSkipAllErrorRows={handleSkipAllErrorRows}
                  onRevalidate={() => void runValidation()}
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

                {commitMutation.isPending ? (
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-4 space-y-2">
                    <p className="text-xs font-medium text-fg">
                      Committing batches inside an atomic MongoDB transaction...
                    </p>
                    <div className="h-2 w-full rounded-full bg-surface overflow-hidden">
                      <div className="h-full w-2/3 bg-accent animate-pulse rounded-full" />
                    </div>
                  </div>
                ) : null}

                <div className="flex items-center justify-between pt-2">
                  <Button variant="ghost" onClick={() => setStep(4)} disabled={commitMutation.isPending}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button onClick={handleCommit} loading={commitMutation.isPending}>
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    Commit import ({validation.summary.validCount} rows)
                  </Button>
                </div>
              </div>
            ) : null}

            {step === 6 && commitResult ? (
              <div className="space-y-5">
                <div className="rounded-xl border border-gain/40 bg-gain-soft/15 p-5 flex items-start gap-3.5">
                  <CheckCircle2 className="h-6 w-6 text-gain shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-base font-semibold text-fg">Import finished</h3>
                    <p className="text-xs text-fg-muted mt-1">
                      Processed across {commitResult.batchCount}{' '}
                      {commitResult.batchCount === 1 ? 'batch' : 'batches'} in a single atomic
                      transaction. You can undo this import anytime from the Import History tab.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                    <p className="text-xs text-fg-muted">Imported</p>
                    <p className="text-xl font-semibold text-gain tabular-nums mt-0.5">
                      {commitResult.counts.imported}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                    <p className="text-xs text-fg-muted">Overwritten</p>
                    <p className="text-xl font-semibold text-accent tabular-nums mt-0.5">
                      {commitResult.counts.overwritten}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                    <p className="text-xs text-fg-muted">Skipped</p>
                    <p className="text-xl font-semibold text-fg-secondary tabular-nums mt-0.5">
                      {commitResult.counts.skipped}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                    <p className="text-xs text-fg-muted">Failed</p>
                    <p className="text-xl font-semibold text-loss tabular-nums mt-0.5">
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
