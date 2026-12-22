'use client';

import { Plus, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { ChartCardSkeleton, ListItemSkeleton } from '@/components/skeletons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { ChartRenderer } from '@/modules/insights/components/charts';
import {
  useCreateInsightReportMutation,
  useDeleteInsightReportMutation,
  useExecuteChartQuery,
  useInsightReportsQuery,
} from '@/modules/insights/hooks';
import type { ChartDefinitionDTO, InsightReportDTO } from '@/modules/insights/schema';

interface MultiChartReportsPanelProps {
  charts: ChartDefinitionDTO[];
}

function ReportChartBlock({ chart }: { chart: ChartDefinitionDTO }) {
  const query = useExecuteChartQuery({ chartId: chart.id }, { enabled: true });
  return (
    <div className="space-y-2 rounded-xl border border-line bg-surface-subtle/30 p-4">
      <div>
        <h4 className="text-sm font-semibold text-fg">{chart.name}</h4>
        {chart.description ? <p className="text-xs text-fg-muted">{chart.description}</p> : null}
      </div>
      {query.isPending ? (
        <ChartCardSkeleton className="h-56 border-0 bg-transparent p-0" />
      ) : query.data ? (
        <ChartRenderer
          result={query.data}
          options={chart.options}
          heightClass="h-56"
          showTableToggle={false}
        />
      ) : (
        <p className="py-6 text-center text-xs text-fg-muted">Unable to load chart data.</p>
      )}
    </div>
  );
}

/**
 * Multi-chart composed reports manager: combine multiple saved custom charts and
 * narrative commentary blocks into printable report pages.
 */
export function MultiChartReportsPanel({ charts }: MultiChartReportsPanelProps) {
  const reportsQuery = useInsightReportsQuery();
  const createMutation = useCreateInsightReportMutation();
  const deleteMutation = useDeleteInsightReportMutation();

  const [composeOpen, setComposeOpen] = useState(false);
  const [viewingReport, setViewingReport] = useState<InsightReportDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InsightReportDTO | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [introNote, setIntroNote] = useState('');
  const [selectedChartIds, setSelectedChartIds] = useState<string[]>([]);

  const chartById = new Map(charts.map((c) => [c.id, c]));

  const toggleChart = (id: string) => {
    setSelectedChartIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleCreate = async () => {
    if (!name.trim() || selectedChartIds.length === 0) return;
    const blocks: Array<
      | { id: string; kind: 'text'; heading: string; body: string }
      | { id: string; kind: 'chart'; chartId: string; width: 'full' | 'half' }
    > = [];

    if (introNote.trim()) {
      blocks.push({
        id: 'intro-note',
        kind: 'text',
        heading: 'Executive Notes',
        body: introNote.trim(),
      });
    }

    selectedChartIds.forEach((chartId, idx) => {
      blocks.push({
        id: `chart-${idx}-${chartId}`,
        kind: 'chart',
        chartId: chartId ?? '',
        width: selectedChartIds.length === 1 ? 'full' : 'half',
      });
    });

    await createMutation.mutateAsync({
      name: name.trim(),
      description: description.trim(),
      blocks,
      scheduleFrequency: 'none',
    });

    setName('');
    setDescription('');
    setIntroNote('');
    setSelectedChartIds([]);
    setComposeOpen(false);
  };

  if (reportsQuery.isPending) {
    return (
      <div className="space-y-3">
        <ListItemSkeleton />
        <ListItemSkeleton />
      </div>
    );
  }

  if (reportsQuery.isError) {
    return (
      <ErrorState
        title="Could not load composed reports"
        message={reportsQuery.error instanceof Error ? reportsQuery.error.message : 'Try again.'}
        onRetry={() => void reportsQuery.refetch()}
      />
    );
  }

  const reports = reportsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-fg">Composed Multi-Chart Reports</h2>
          <p className="mt-0.5 text-xs text-fg-muted">
            Assemble saved charts and executive notes into print-ready financial review packets.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          disabled={charts.length === 0}
          onClick={() => setComposeOpen(true)}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Compose Report
        </Button>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          illustration="reports"
          illustrationTone="info"
          title="No composed reports yet"
          description={
            charts.length === 0
              ? 'Save at least one custom chart first, then bundle multiple charts into a multi-chart report.'
              : 'Combine multiple saved charts with commentary for monthly or quarterly reviews.'
          }
          actionLabel={charts.length > 0 ? 'Compose your first report' : undefined}
          onAction={charts.length > 0 ? () => setComposeOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {reports.map((report) => {
            const chartCount = report.blocks.filter((b) => b.kind === 'chart').length;
            return (
              <div
                key={report.id}
                className="glass-panel flex flex-col justify-between gap-3 rounded-2xl border border-line p-4"
              >
                <div>
                  <h3 className="truncate text-sm font-semibold text-fg">{report.name}</h3>
                  {report.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-fg-muted">{report.description}</p>
                  ) : null}
                  <p className="mt-2 text-xs text-fg-secondary">
                    {chartCount} chart{chartCount === 1 ? '' : 's'} · {report.blocks.length} blocks
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
                  <Button variant="secondary" size="sm" onClick={() => setViewingReport(report)}>
                    Open Report
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${report.name}`}
                    onClick={() => setDeleteTarget(report)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-loss" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Compose Report Modal */}
      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Compose Multi-Chart Report"
        description="Pick saved charts and add optional commentary for a printable review."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setComposeOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              disabled={!name.trim() || selectedChartIds.length === 0}
              onClick={() => void handleCreate()}
            >
              Save Report
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-fg-secondary" htmlFor="compose-report-name">
              Report title
            </label>
            <Input
              id="compose-report-name"
              placeholder="e.g., Q3 Household Cash Flow Review"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-fg-secondary" htmlFor="compose-report-desc">
              Short subtitle (optional)
            </label>
            <Input
              id="compose-report-desc"
              placeholder="Summary of spending, savings rate, and portfolio moves"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-fg-secondary" htmlFor="compose-report-note">
              Executive notes block (optional)
            </label>
            <Textarea
              id="compose-report-note"
              rows={3}
              placeholder="Add key takeaways or highlights..."
              value={introNote}
              onChange={(e) => setIntroNote(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-fg-secondary">
              Select charts to include ({selectedChartIds.length} selected)
            </p>
            <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {charts.map((chart) => {
                const selected = selectedChartIds.includes(chart.id);
                return (
                  <button
                    key={chart.id}
                    type="button"
                    onClick={() => toggleChart(chart.id)}
                    className={cn(
                      'cursor-pointer rounded-xl border p-3 text-left transition-colors',
                      selected
                        ? 'border-accent bg-accent-soft/25 text-fg'
                        : 'border-line bg-surface-subtle/30 text-fg-secondary hover:border-line-strong',
                    )}
                  >
                    <p className="truncate text-xs font-semibold">{chart.name}</p>
                    <p className="mt-0.5 truncate text-[11px] text-fg-muted">
                      {chart.source} · {chart.chartType.replace(/_/g, ' ')}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>

      {/* Report Viewer Modal */}
      <Modal
        open={Boolean(viewingReport)}
        onClose={() => setViewingReport(null)}
        title={viewingReport?.name}
        description={viewingReport?.description ?? 'Live multi-chart report view'}
        size="lg"
        className="max-w-5xl"
        footer={
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" />
            Print / Save as PDF
          </Button>
        }
      >
        {viewingReport ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {viewingReport.blocks.map((block) => {
              const spanClass =
                block.kind === 'chart' && block.width === 'full'
                  ? 'md:col-span-12'
                  : 'md:col-span-6';
              if (block.kind === 'text') {
                return (
                  <div
                    key={block.id}
                    className={cn(
                      spanClass,
                      'space-y-1.5 rounded-xl border border-line bg-surface-subtle/40 p-4',
                    )}
                  >
                    {block.heading ? (
                      <h4 className="text-sm font-semibold text-fg">{block.heading}</h4>
                    ) : null}
                    <p className="text-sm whitespace-pre-line text-fg-secondary">{block.body}</p>
                  </div>
                );
              }

              const chart = block.chartId ? chartById.get(block.chartId) : undefined;
              return (
                <div key={block.id} className={spanClass}>
                  {chart ? (
                    <ReportChartBlock chart={chart} />
                  ) : (
                    <div className="rounded-xl border border-line p-4 text-xs text-fg-muted">
                      Referenced chart was deleted or moved to Trash.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? 'report'}"?`}
        description="This composed report layout will be deleted. Your individual saved charts remain intact."
        confirmLabel="Delete Report"
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
