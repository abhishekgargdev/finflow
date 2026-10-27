'use client';

import { Save, SlidersHorizontal } from 'lucide-react';
import {
  REPORT_CHART_TYPES,
  REPORT_CHART_TYPE_LABELS,
  REPORT_DATA_SOURCES,
  REPORT_GROUP_BY_LABELS,
  REPORT_GROUP_BY_OPTIONS,
  REPORT_METRIC_LABELS,
  REPORT_METRIC_OPTIONS,
  type ReportChartType,
  type ReportDataSource,
  type ReportGroupBy,
  type ReportMetric,
} from '@/constants/reports';
import { Button } from '@/components/ui/button';
import type { ReportConfigInput, ReportResultDTO } from '../schema';

export interface ReportBuilderPanelProps {
  config: ReportConfigInput;
  filterOptions?: ReportResultDTO['filterOptions'];
  onChangeConfig: (next: ReportConfigInput) => void;
  onSaveClick: () => void;
}

const DATA_SOURCE_LABELS: Record<ReportDataSource, string> = {
  expenses: 'Expenses Only',
  income: 'Income Only',
  all: 'Income & Expenses',
};

export function ReportBuilderPanel({
  config,
  filterOptions,
  onChangeConfig,
  onSaveClick,
}: ReportBuilderPanelProps) {
  const inputClass =
    'w-full h-10 rounded-xl border border-line bg-surface-subtle/60 px-3 text-xs text-fg focus:outline-none focus:ring-2 focus:ring-accent';

  return (
    <div className="rounded-xl border border-line bg-surface p-4 sm:p-5 space-y-4 print:hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-accent" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-fg">Custom Report Builder</h2>
            <p className="text-xs text-fg-muted">
              Slice your transactions by time, category, account, tag, or merchant and save reusable views.
            </p>
          </div>
        </div>
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Save className="h-3.5 w-3.5" />}
          onClick={onSaveClick}
        >
          Save Custom Report
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="space-y-1.5">
          <span className="text-xs font-medium text-fg-muted">Data Source</span>
          <select
            value={config.dataSource}
            onChange={(e) =>
              onChangeConfig({ ...config, dataSource: e.target.value as ReportDataSource })
            }
            className={inputClass}
          >
            {REPORT_DATA_SOURCES.map((src) => (
              <option key={src} value={src}>
                {DATA_SOURCE_LABELS[src]}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1.5">
          <span className="text-xs font-medium text-fg-muted">Group By</span>
          <select
            value={config.groupBy}
            onChange={(e) =>
              onChangeConfig({ ...config, groupBy: e.target.value as ReportGroupBy })
            }
            className={inputClass}
          >
            {REPORT_GROUP_BY_OPTIONS.map((grp) => (
              <option key={grp} value={grp}>
                {REPORT_GROUP_BY_LABELS[grp]}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1.5">
          <span className="text-xs font-medium text-fg-muted">Metric</span>
          <select
            value={config.metric}
            onChange={(e) =>
              onChangeConfig({ ...config, metric: e.target.value as ReportMetric })
            }
            className={inputClass}
          >
            {REPORT_METRIC_OPTIONS.map((metric) => (
              <option key={metric} value={metric}>
                {REPORT_METRIC_LABELS[metric]}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1.5">
          <span className="text-xs font-medium text-fg-muted">Chart Type</span>
          <select
            value={config.chartType}
            onChange={(e) =>
              onChangeConfig({ ...config, chartType: e.target.value as ReportChartType })
            }
            className={inputClass}
          >
            {REPORT_CHART_TYPES.map((ct) => (
              <option key={ct} value={ct}>
                {REPORT_CHART_TYPE_LABELS[ct]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        <label className="space-y-1.5">
          <span className="text-xs font-medium text-fg-muted">Search Merchant / Notes</span>
          <input
            type="text"
            placeholder="e.g. Amazon, Rent, Dividend..."
            value={config.filters.search ?? ''}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                filters: { ...config.filters, search: e.target.value || undefined },
              })
            }
            className={inputClass}
          />
        </label>

        <label className="space-y-1.5">
          <span className="text-xs font-medium text-fg-muted">Tag Filter</span>
          <select
            value={config.filters.tags[0] ?? ''}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                filters: {
                  ...config.filters,
                  tags: e.target.value ? [e.target.value] : [],
                },
              })
            }
            className={inputClass}
          >
            <option value="">All Tags</option>
            {(filterOptions?.tags ?? []).map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <Button
            variant="outline"
            size="sm"
            className="w-full h-10"
            onClick={() =>
              onChangeConfig({
                ...config,
                filters: {
                  accountIds: [],
                  categoryIds: [],
                  tags: [],
                  deductibleCategoryIds: [],
                },
              })
            }
          >
            Reset Builder Filters
          </Button>
        </div>
      </div>
    </div>
  );
}
