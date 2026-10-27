'use client';

import { BarChart3, LayoutGrid, SlidersHorizontal } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import {
  PREBUILT_REPORT_MAP,
  type PrebuiltReportType,
  type ReportExportFormat,
  type ReportType,
} from '@/constants/reports';
import { cn } from '@/lib/utils';
import {
  useCreateSavedReportMutation,
  useDeleteSavedReportMutation,
  useExportReportMutation,
  useReportQuery,
  useSavedReportsQuery,
  useUpdateSavedReportMutation,
} from '../hooks';
import { reportConfigSchema, type ReportConfigInput, type SavedReportDTO } from '../schema';
import { ReportBuilderPanel } from './report-builder-panel';
import { captureChartContainerPng } from './report-chart-canvas';
import { ReportFilterBar } from './report-filter-bar';
import { ReportGallery } from './report-gallery';
import { ReportViewer } from './report-viewer';
import { ScheduleReportModal } from './schedule-report-modal';
import { ShareReportModal } from './share-report-modal';

type ActiveWorkspaceTab = 'viewer' | 'gallery' | 'builder';

function defaultConfigForType(type: ReportType): ReportConfigInput {
  if (type === 'custom') {
    return reportConfigSchema.parse({
      datePreset: 'last_6_months',
      groupBy: 'category',
      metric: 'sum',
      dataSource: 'expenses',
      chartType: 'bar',
      compare: 'previous_period',
    });
  }
  const def = PREBUILT_REPORT_MAP[type];
  return reportConfigSchema.parse({
    datePreset: def.defaultPreset,
    chartType: def.defaultChartType,
    compare: def.supportsCompare ? 'previous_period' : 'none',
  });
}

export function ReportsWorkspace() {
  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>('gallery');
  const [reportType, setReportType] = useState<ReportType>('monthly_summary');
  const [savedReportId, setSavedReportId] = useState<string | null>(null);
  const [config, setConfig] = useState<ReportConfigInput>(() =>
    defaultConfigForType('monthly_summary'),
  );

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveDescription, setSaveDescription] = useState('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SavedReportDTO | null>(null);

  const chartContainerRef = useRef<HTMLDivElement | null>(null);

  const reportQuery = useReportQuery(reportType, config, {
    savedReportId: savedReportId ?? undefined,
  });
  const savedReportsQuery = useSavedReportsQuery();
  const createSavedMutation = useCreateSavedReportMutation();
  const updateSavedMutation = useUpdateSavedReportMutation();
  const deleteSavedMutation = useDeleteSavedReportMutation();
  const exportMutation = useExportReportMutation();

  const handleSelectPrebuilt = (type: PrebuiltReportType) => {
    setReportType(type);
    setSavedReportId(null);
    setConfig(defaultConfigForType(type));
    setActiveTab('viewer');
  };

  const handleSelectSaved = (saved: SavedReportDTO) => {
    setReportType(saved.reportType);
    setSavedReportId(saved.id);
    setConfig(saved.config);
    setActiveTab(saved.reportType === 'custom' ? 'builder' : 'viewer');
  };

  const handleOpenBuilder = () => {
    setReportType('custom');
    setSavedReportId(null);
    setConfig(defaultConfigForType('custom'));
    setActiveTab('builder');
  };

  const handleExport = async (format: ReportExportFormat) => {
    let chartImageDataUrl: string | undefined;
    if (format === 'pdf') {
      chartImageDataUrl = await captureChartContainerPng(chartContainerRef.current);
    }
    await exportMutation.mutateAsync({
      reportType,
      savedReportId: savedReportId ?? undefined,
      format,
      title: reportQuery.data?.title,
      config,
      chartImageDataUrl,
    });
  };

  const handleToggleDeductible = (categoryId: string) => {
    const currentIds =
      config.filters.deductibleCategoryIds.length > 0
        ? config.filters.deductibleCategoryIds
        : (reportQuery.data?.taxBreakdown?.deductibleCategoryIds ?? []);
    const exists = currentIds.includes(categoryId);
    const nextIds = exists
      ? currentIds.filter((id) => id !== categoryId)
      : [...currentIds, categoryId];
    setConfig({
      ...config,
      filters: {
        ...config.filters,
        deductibleCategoryIds: nextIds,
      },
    });
  };

  const handleSaveReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const created = await createSavedMutation.mutateAsync({
      name: saveName.trim(),
      description: saveDescription.trim(),
      reportType,
      config,
      isPinned: false,
    });
    setSavedReportId(created.id);
    setSaveModalOpen(false);
    setSaveName('');
    setSaveDescription('');
  };

  const activeTitle =
    reportQuery.data?.title ??
    (reportType === 'custom' ? 'Custom Report' : PREBUILT_REPORT_MAP[reportType].title);

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title="Financial Reports & Analytics"
          description="Explore 10 prebuilt financial statements, build custom cross-ledger views, compare periods, export PDF/Excel/CSV, or schedule automated emails."
          actions={
            <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-subtle border border-line">
              {(
                [
                  { id: 'gallery', label: 'Gallery', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
                  { id: 'viewer', label: 'Report View', icon: <BarChart3 className="h-3.5 w-3.5" /> },
                  {
                    id: 'builder',
                    label: 'Report Builder',
                    icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'builder' && reportType !== 'custom') {
                      handleOpenBuilder();
                    } else {
                      setActiveTab(tab.id);
                    }
                  }}
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                    activeTab === tab.id
                      ? 'bg-surface text-fg shadow-sm'
                      : 'text-fg-muted hover:text-fg',
                  )}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          }
        />
      </div>

      {activeTab === 'gallery' ? (
        <ReportGallery
          activeReportType={reportType}
          activeSavedReportId={savedReportId}
          savedReports={savedReportsQuery.data ?? []}
          savedLoading={savedReportsQuery.isLoading}
          onSelectPrebuilt={handleSelectPrebuilt}
          onSelectSaved={handleSelectSaved}
          onTogglePinSaved={(saved) =>
            updateSavedMutation.mutate({
              id: saved.id,
              input: { isPinned: !saved.isPinned },
            })
          }
          onDeleteSaved={(saved) => setDeleteTarget(saved)}
          onOpenBuilder={handleOpenBuilder}
        />
      ) : null}

      {activeTab === 'builder' ? (
        <ReportBuilderPanel
          config={config}
          filterOptions={reportQuery.data?.filterOptions}
          onChangeConfig={setConfig}
          onSaveClick={() => {
            setSaveName(activeTitle);
            setSaveModalOpen(true);
          }}
        />
      ) : null}

      {activeTab !== 'gallery' ? (
        <>
          <ReportFilterBar
            reportType={reportType}
            config={config}
            filterOptions={reportQuery.data?.filterOptions}
            isExporting={exportMutation.isPending}
            onChangeConfig={setConfig}
            onExport={(fmt) => void handleExport(fmt)}
            onPrint={() => window.print()}
            onOpenSchedule={() => setScheduleOpen(true)}
            onOpenShare={() => setShareOpen(true)}
            onOpenSaveModal={() => {
              setSaveName(activeTitle);
              setSaveModalOpen(true);
            }}
          />

          <ReportViewer
            report={reportQuery.data}
            isLoading={reportQuery.isLoading}
            error={reportQuery.error}
            chartType={config.chartType}
            chartContainerRef={chartContainerRef}
            onRetry={() => void reportQuery.refetch()}
            onToggleDeductibleCategory={
              reportType === 'tax_helper' ? handleToggleDeductible : undefined
            }
          />
        </>
      ) : null}

      {/* Save Report Modal */}
      <Modal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title="Save Report Configuration"
        description="Store this report's date range, grouping, filters, and chart style for instant reuse."
      >
        <form onSubmit={handleSaveReportSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-fg-muted">Report Name</label>
            <Input
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="e.g. Quarterly Travel & Dining Breakdown"
              required
              disabled={createSavedMutation.isPending}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-fg-muted">Description (optional)</label>
            <Input
              value={saveDescription}
              onChange={(e) => setSaveDescription(e.target.value)}
              placeholder="Short summary of what this report tracks"
              disabled={createSavedMutation.isPending}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setSaveModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={createSavedMutation.isPending}>
              Save Report
            </Button>
          </div>
        </form>
      </Modal>

      <ScheduleReportModal
        key={`sched-${reportType}-${savedReportId ?? 'none'}-${scheduleOpen ? '1' : '0'}`}
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        reportType={reportType}
        reportTitle={activeTitle}
        savedReportId={savedReportId}
        config={config}
      />

      <ShareReportModal
        key={`share-${reportType}-${savedReportId ?? 'none'}-${shareOpen ? '1' : '0'}`}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        reportType={reportType}
        reportTitle={activeTitle}
        savedReportId={savedReportId}
        config={config}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete saved report?"
        description={`"${deleteTarget?.name ?? ''}" will be removed from your saved reports list.`}
        confirmLabel="Delete Report"
        variant="danger"
        loading={deleteSavedMutation.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteSavedMutation.mutateAsync(deleteTarget.id);
          if (savedReportId === deleteTarget.id) setSavedReportId(null);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
