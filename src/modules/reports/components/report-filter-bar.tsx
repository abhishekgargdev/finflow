'use client';

import {
  CalendarClock,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Save,
  Share2,
} from 'lucide-react';
import {
  REPORT_CHART_TYPES,
  REPORT_CHART_TYPE_LABELS,
  REPORT_COMPARE_LABELS,
  REPORT_COMPARE_MODES,
  type ReportChartType,
  type ReportCompareMode,
  type ReportDatePreset,
  type ReportExportFormat,
  type ReportType,
} from '@/constants/reports';
import { Button } from '@/components/ui/button';
import { getFinancialYearStart } from '../calculations';
import type { ReportConfigInput, ReportResultDTO } from '../schema';

const DATE_PRESET_OPTIONS: Array<{ value: ReportDatePreset; label: string }> = [
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'this_year', label: 'This Year' },
  { value: 'last_year', label: 'Last Year' },
  { value: 'current_fy', label: 'Current FY (Apr–Mar)' },
  { value: 'previous_fy', label: 'Previous FY (Apr–Mar)' },
  { value: 'custom', label: 'Custom Range' },
];

export interface ReportFilterBarProps {
  reportType: ReportType;
  config: ReportConfigInput;
  filterOptions?: ReportResultDTO['filterOptions'];
  isExporting: boolean;
  onChangeConfig: (next: ReportConfigInput) => void;
  onExport: (format: ReportExportFormat) => void;
  onPrint: () => void;
  onOpenSchedule: () => void;
  onOpenShare: () => void;
  onOpenSaveModal: () => void;
}

export function ReportFilterBar({
  reportType,
  config,
  filterOptions,
  isExporting,
  onChangeConfig,
  onExport,
  onPrint,
  onOpenSchedule,
  onOpenShare,
  onOpenSaveModal,
}: ReportFilterBarProps) {
  const currentFy = getFinancialYearStart(new Date());
  const fyYears = [currentFy, currentFy - 1, currentFy - 2, currentFy - 3];

  const selectClass =
    'h-10 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-fg focus:outline-none focus:ring-2 focus:ring-accent';

  return (
    <div className="rounded-xl border border-line bg-surface p-4 space-y-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2.5">
        {reportType === 'tax_helper' ? (
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <span>Financial Year</span>
            <select
              aria-label="Financial Year"
              value={config.financialYearStart ?? currentFy}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  datePreset: 'current_fy',
                  financialYearStart: Number(e.target.value),
                  from: undefined,
                  to: undefined,
                })
              }
              className={selectClass}
            >
              {fyYears.map((yr) => (
                <option key={yr} value={yr}>
                  FY {yr}-{String(yr + 1).slice(-2)} (Apr {yr} – Mar {yr + 1})
                </option>
              ))}
            </select>
          </label>
        ) : (
          <select
            aria-label="Date range preset"
            value={config.datePreset}
            onChange={(e) => {
              const preset = e.target.value as ReportDatePreset;
              onChangeConfig({
                ...config,
                datePreset: preset,
                financialYearStart: undefined,
                from: preset === 'custom' ? config.from : undefined,
                to: preset === 'custom' ? config.to : undefined,
              });
            }}
            className={selectClass}
          >
            {DATE_PRESET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {config.datePreset === 'custom' ? (
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="From date"
              value={config.from?.slice(0, 10) ?? ''}
              onChange={(e) =>
                onChangeConfig({ ...config, from: e.target.value || undefined })
              }
              className={selectClass}
            />
            <span className="text-xs text-fg-muted">to</span>
            <input
              type="date"
              aria-label="To date"
              value={config.to?.slice(0, 10) ?? ''}
              onChange={(e) => onChangeConfig({ ...config, to: e.target.value || undefined })}
              className={selectClass}
            />
          </div>
        ) : null}

        <select
          aria-label="Compare period"
          value={config.compare}
          onChange={(e) =>
            onChangeConfig({ ...config, compare: e.target.value as ReportCompareMode })
          }
          className={selectClass}
        >
          {REPORT_COMPARE_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {REPORT_COMPARE_LABELS[mode]}
            </option>
          ))}
        </select>

        <select
          aria-label="Chart visualization"
          value={config.chartType}
          onChange={(e) =>
            onChangeConfig({ ...config, chartType: e.target.value as ReportChartType })
          }
          className={selectClass}
        >
          {REPORT_CHART_TYPES.map((ct) => (
            <option key={ct} value={ct}>
              {REPORT_CHART_TYPE_LABELS[ct]}
            </option>
          ))}
        </select>

        {filterOptions && filterOptions.accounts.length > 0 ? (
          <select
            aria-label="Filter by account"
            value={config.filters.accountIds[0] ?? ''}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                filters: {
                  ...config.filters,
                  accountIds: e.target.value ? [e.target.value] : [],
                },
              })
            }
            className={selectClass}
          >
            <option value="">All Accounts</option>
            {filterOptions.accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </select>
        ) : null}

        {filterOptions && filterOptions.categories.length > 0 ? (
          <select
            aria-label="Filter by category"
            value={config.filters.categoryIds[0] ?? ''}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                filters: {
                  ...config.filters,
                  categoryIds: e.target.value ? [e.target.value] : [],
                },
              })
            }
            className={selectClass}
          >
            <option value="">All Categories</option>
            {filterOptions.categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line/70">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            loading={isExporting}
            leftIcon={<FileText className="h-3.5 w-3.5" />}
            onClick={() => onExport('pdf')}
          >
            Export PDF
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={isExporting}
            leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
            onClick={() => onExport('xlsx')}
          >
            Excel
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={isExporting}
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => onExport('csv')}
          >
            CSV
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Save className="h-3.5 w-3.5" />}
            onClick={onOpenSaveModal}
          >
            Save View
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<CalendarClock className="h-3.5 w-3.5" />}
            onClick={onOpenSchedule}
          >
            Schedule Email
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Share2 className="h-3.5 w-3.5" />}
            onClick={onOpenShare}
          >
            Share Link
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Printer className="h-3.5 w-3.5" />}
            onClick={onPrint}
          >
            Print
          </Button>
        </div>
      </div>
    </div>
  );
}
