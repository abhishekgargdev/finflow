'use client';

import { Download, FileSpreadsheet, Layers } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  IMPORT_ENTITY_META,
  TEMPLATE_TYPES,
  type ExportEntityType,
  type ExportFormat,
  type TemplateType,
} from '@/constants/import-export';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import { useCategoryTreeQuery } from '@/modules/categories/hooks';
import { useDownloadTemplateMutation, useExportDataMutation } from '../hooks';

const EXPORT_MODULE_OPTIONS: ReadonlyArray<{ value: ExportEntityType; label: string }> = [
  { value: 'expenses', label: 'Expenses' },
  { value: 'income', label: 'Income' },
  { value: 'accounts', label: 'Accounts' },
  { value: 'categories', label: 'Categories' },
  { value: 'budgets', label: 'Budgets' },
  { value: 'loans', label: 'Loans & Lending' },
  { value: 'investments', label: 'Investments' },
  { value: 'groups', label: 'Group Expenses' },
  { value: 'all', label: 'Full Multi-Sheet Workbook (All Modules)' },
];

export function ExportStudio() {
  const [moduleType, setModuleType] = useState<ExportEntityType>('expenses');
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');

  const accountsQuery = useAccountsQuery();
  const categoriesQuery = useCategoryTreeQuery({});
  const exportMutation = useExportDataMutation();
  const templateMutation = useDownloadTemplateMutation();

  const accounts = accountsQuery.data?.accounts ?? [];
  const categories = useMemo(() => {
    const nodes = categoriesQuery.data?.nodes ?? [];
    const flattened: Array<{ id: string; name: string; type: string }> = [];
    for (const node of nodes) {
      flattened.push({ id: node.id, name: node.name, type: node.type });
      for (const child of node.children ?? []) {
        flattened.push({ id: child.id, name: `${node.name} / ${child.name}`, type: child.type });
      }
    }
    return flattened;
  }, [categoriesQuery.data]);

  const supportsDate =
    moduleType === 'income' ||
    moduleType === 'expenses' ||
    moduleType === 'loans' ||
    moduleType === 'groups' ||
    moduleType === 'all';
  const supportsAccountAndCategory = moduleType === 'income' || moduleType === 'expenses';
  const effectiveFormat: ExportFormat = moduleType === 'all' && format === 'csv' ? 'xlsx' : format;

  const handleExport = () => {
    exportMutation.mutate({
      type: moduleType,
      format: effectiveFormat,
      from: supportsDate && fromDate ? fromDate : undefined,
      to: supportsDate && toDate ? toDate : undefined,
      accountId: supportsAccountAndCategory && accountId ? accountId : undefined,
      categoryId: supportsAccountAndCategory && categoryId ? categoryId : undefined,
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-col items-stretch gap-1">
            <CardTitle>Custom Filtered Export</CardTitle>
            <CardDescription>
              Export styled Excel workbooks (frozen headers, currency formats, live SUM totals, and
              Summary sheet), streamed RFC-4180 CSV files, or portable JSON for single or all
              modules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="export-module" className="text-xs font-medium text-fg-secondary">
                  Module
                </label>
                <Select
                  id="export-module"
                  value={moduleType}
                  options={EXPORT_MODULE_OPTIONS}
                  onChange={(e) => setModuleType(e.target.value as ExportEntityType)}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="export-format" className="text-xs font-medium text-fg-secondary">
                  Format
                </label>
                <Select
                  id="export-format"
                  value={effectiveFormat}
                  options={[
                    { value: 'xlsx', label: 'Excel Workbook (.xlsx)' },
                    { value: 'json', label: 'JSON Data (.json)' },
                    ...(moduleType === 'all' ? [] : [{ value: 'csv', label: 'CSV Stream (.csv)' }]),
                  ]}
                  onChange={(e) => setFormat(e.target.value as ExportFormat)}
                />
              </div>
            </div>

            {supportsDate ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="export-from" className="text-xs font-medium text-fg-secondary">
                    From Date (optional)
                  </label>
                  <Input
                    id="export-from"
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="export-to" className="text-xs font-medium text-fg-secondary">
                    To Date (optional)
                  </label>
                  <Input
                    id="export-to"
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </div>
              </div>
            ) : null}

            {supportsAccountAndCategory ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="export-account" className="text-xs font-medium text-fg-secondary">
                    Account Filter
                  </label>
                  <Select
                    id="export-account"
                    value={accountId}
                    options={[
                      { value: '', label: 'All accounts' },
                      ...accounts.map((a) => ({ value: a.id, label: a.name })),
                    ]}
                    onChange={(e) => setAccountId(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="export-category"
                    className="text-xs font-medium text-fg-secondary"
                  >
                    Category Filter
                  </label>
                  <Select
                    id="export-category"
                    value={categoryId}
                    options={[
                      { value: '', label: 'All categories' },
                      ...categories.map((c) => ({
                        value: c.id,
                        label: `${c.name} (${c.type})`,
                      })),
                    ]}
                    onChange={(e) => setCategoryId(e.target.value)}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-end pt-2">
              <Button loading={exportMutation.isPending} onClick={handleExport}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Download {effectiveFormat.toUpperCase()}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-col items-stretch gap-1">
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-accent" aria-hidden="true" />
              Multi-Sheet Full Backup
            </CardTitle>
            <CardDescription>
              One-click Excel workbook containing Summary, Income, Expenses, Accounts, Categories,
              Budgets, Loans, Investments, and Group Expenses sheets.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs leading-relaxed text-fg-muted">
              Every sheet includes frozen navy headers, auto-sized column widths, currency number
              formats, and live Excel SUM formulas.
            </p>
            <div className="flex flex-col gap-2">
              <Button
                variant="secondary"
                className="w-full"
                loading={exportMutation.isPending}
                onClick={() => exportMutation.mutate({ type: 'all', format: 'xlsx' })}
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                Export Full Excel Workbook
              </Button>
              <Button
                variant="outline"
                className="w-full"
                loading={exportMutation.isPending}
                onClick={() => exportMutation.mutate({ type: 'all', format: 'json' })}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export Full JSON (All Modules)
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Download Sample Templates Grid */}
      <Card>
        <CardHeader className="flex-col items-stretch gap-1">
          <CardTitle>Download Sample Templates (.xlsx)</CardTitle>
          <CardDescription>
            Pre-configured Excel templates populated with dropdown data validation from your own
            FinFlow accounts and categories, plus a complete Instructions sheet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {TEMPLATE_TYPES.map((type: TemplateType) => {
              const title = type === 'all' ? 'All Modules Bundle' : IMPORT_ENTITY_META[type].label;
              const desc =
                type === 'all'
                  ? 'Every importable worksheet + Instructions in one workbook.'
                  : IMPORT_ENTITY_META[type].description;

              return (
                <div
                  key={type}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-fg">{title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-fg-muted">{desc}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    loading={templateMutation.isPending && templateMutation.variables === type}
                    onClick={() => templateMutation.mutate(type)}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download sample file
                  </Button>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
