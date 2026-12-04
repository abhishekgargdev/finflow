'use client';

import {
  ArrowLeft,
  Copy,
  History,
  Pin,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { DATA_SOURCE_REGISTRY } from '@/constants/insights';
import { ROUTES } from '@/constants/routes';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import {
  useAddDashboardWidgetMutation,
  useChartVersionsQuery,
  useCreateChartMutation,
  useDashboardsQuery,
  useDeleteChartMutation,
  useDuplicateChartMutation,
  useRestoreChartVersionMutation,
  useUpdateChartMutation,
} from '@/modules/insights/hooks';
import type { ChartDefinitionDTO } from '@/modules/insights/schema';
import { ConfigPanel } from './config-panel';
import { FieldsPanel } from './fields-panel';
import { PreviewPanel } from './preview-panel';
import { useChartBuilder } from './use-chart-builder';

interface ChartBuilderWorkspaceProps {
  existingChart?: ChartDefinitionDTO;
}

export function ChartBuilderWorkspace({ existingChart }: ChartBuilderWorkspaceProps) {
  const router = useRouter();
  const isEditing = Boolean(existingChart?.id);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [pinMenuOpen, setPinMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const builder = useChartBuilder(existingChart);
  useUnsavedChangesGuard(builder.isDirty);

  const createMutation = useCreateChartMutation();
  const updateMutation = useUpdateChartMutation(existingChart?.id ?? '');
  const duplicateMutation = useDuplicateChartMutation();
  const deleteMutation = useDeleteChartMutation();
  const restoreVersionMutation = useRestoreChartVersionMutation(existingChart?.id ?? '');
  const versionsQuery = useChartVersionsQuery(existingChart?.id ?? null, versionsOpen);
  const dashboardsQuery = useDashboardsQuery();
  const addWidgetMutation = useAddDashboardWidgetMutation();

  const handleSave = () => {
    if (!builder.validation.valid || !builder.validation.data) return;
    if (isEditing && existingChart) {
      updateMutation.mutate(builder.validation.data, {
        onSuccess: () => builder.markSaved(),
      });
    } else {
      createMutation.mutate(builder.validation.data, {
        onSuccess: (created) => {
          builder.markSaved();
          router.push(`${ROUTES.INSIGHTS}/${created.id}/edit`);
        },
      });
    }
  };

  const handlePinToDashboard = (dashboardId: string) => {
    if (!existingChart?.id) return;
    addWidgetMutation.mutate(
      {
        dashboardId,
        widget: {
          kind: 'custom',
          refId: existingChart.id,
          w: builder.definition.chartType === 'kpi_card' ? 4 : 6,
          h: builder.definition.chartType === 'kpi_card' ? 2 : 4,
          rangeMode: 'inherit',
          refreshSeconds: 0,
        },
      },
      { onSuccess: () => setPinMenuOpen(false) },
    );
  };

  const handleAddDimension = (dimKey: string) => {
    builder.commit((prev) => {
      if (prev.dimensions.includes(dimKey)) {
        return { ...prev, dimensions: prev.dimensions.filter((d) => d !== dimKey) };
      }
      return { ...prev, dimensions: [...prev.dimensions, dimKey].slice(-3) };
    });
  };

  const handleAddMetric = (metricKey: string) => {
    const spec = DATA_SOURCE_REGISTRY[builder.definition.source].metrics.find(
      (m) => m.key === metricKey,
    );
    if (!spec) return;
    builder.commit((prev) => {
      const uniqueId = prev.metrics.some((m) => m.id === spec.key)
        ? `${spec.key}_${prev.metrics.length + 1}`
        : spec.key;
      return {
        ...prev,
        metrics: [
          ...prev.metrics,
          {
            id: uniqueId,
            field: spec.key,
            aggregation: spec.allowedAggregations[0] ?? 'sum',
            label: spec.label,
            axis: 'left',
          },
        ].slice(0, 6),
      };
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={isEditing ? `Edit Chart · ${existingChart?.name}` : 'New Custom Chart'}
        description="Build custom charts, KPI cards, and pivot tables from any FinFlow module and pin them to your dashboards."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={ROUTES.INSIGHTS}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-line text-xs font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Library
            </Link>
            <Button
              size="sm"
              variant="ghost"
              disabled={!builder.canUndo}
              onClick={builder.undo}
              aria-label="Undo"
            >
              <Undo2 className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!builder.canRedo}
              onClick={builder.redo}
              aria-label="Redo"
            >
              <Redo2 className="h-4 w-4" />
            </Button>

            {isEditing && existingChart ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<History className="h-3.5 w-3.5" />}
                  onClick={() => setVersionsOpen(true)}
                >
                  v{existingChart.version}
                </Button>
                <div className="relative">
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Pin className="h-3.5 w-3.5" />}
                    onClick={() => setPinMenuOpen((v) => !v)}
                  >
                    Pin
                  </Button>
                  {pinMenuOpen ? (
                    <div className="absolute right-0 mt-2 w-56 rounded-xl border border-line bg-surface shadow-xl p-1.5 z-40">
                      <p className="px-2.5 py-1 text-[11px] font-medium text-fg-muted">
                        Pin to dashboard
                      </p>
                      {(dashboardsQuery.data ?? []).map((dash) => (
                        <button
                          key={dash.id}
                          type="button"
                          onClick={() => handlePinToDashboard(dash.id)}
                          className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                        >
                          {dash.name}
                          {dash.isDefault ? ' (Default)' : ''}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={duplicateMutation.isPending}
                  leftIcon={<Copy className="h-3.5 w-3.5" />}
                  onClick={() =>
                    duplicateMutation.mutate(existingChart.id, {
                      onSuccess: (copy) => router.push(`${ROUTES.INSIGHTS}/${copy.id}/edit`),
                    })
                  }
                >
                  Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDeleteOpen(true)}
                  aria-label="Delete chart"
                  className="text-loss hover:bg-loss/10"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </>
            ) : null}

            <Button
              size="sm"
              variant="primary"
              loading={createMutation.isPending || updateMutation.isPending}
              disabled={!builder.validation.valid}
              leftIcon={<Save className="h-3.5 w-3.5" />}
              onClick={handleSave}
            >
              {isEditing ? 'Save Changes' : 'Save Chart'}
            </Button>
          </div>
        }
      />

      {/* 3-Pane Desktop / Stacked Mobile Builder Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-3 order-2 xl:order-1">
          <FieldsPanel
            definition={builder.definition}
            onSelectSource={builder.setSource}
            onAddDimension={handleAddDimension}
            onAddMetric={handleAddMetric}
            onApplyTemplate={builder.applyTemplate}
            onAiDraftReady={builder.applyFullDefinition}
          />
        </div>

        <div className="xl:col-span-4 order-3 xl:order-2">
          <ConfigPanel
            definition={builder.definition}
            recommendedChartTypes={builder.recommendedChartTypes}
            onSelectChartType={builder.setChartType}
            onCommit={builder.commit}
          />
        </div>

        <div className="xl:col-span-5 order-1 xl:order-3">
          <PreviewPanel
            definition={builder.definition}
            debouncedDefinition={builder.debouncedDefinition}
            validationErrors={builder.validation.errors}
          />
        </div>
      </div>

      {/* Version History Drawer */}
      <Drawer
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        title="Version History"
        description="Restore any previous chart snapshot."
      >
        <div className="space-y-2.5">
          {(versionsQuery.data ?? []).map((v) => (
            <div
              key={v.id}
              className="rounded-xl border border-line bg-surface-subtle/60 p-3 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-semibold text-fg">
                  v{v.version} · {v.snapshot.name}
                </p>
                <p className="text-xs text-fg-muted">
                  {v.snapshot.chartType} · {new Date(v.createdAt).toLocaleString()}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                loading={restoreVersionMutation.isPending}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() =>
                  restoreVersionMutation.mutate(v.version, {
                    onSuccess: (restored) => {
                      builder.applyFullDefinition(restored);
                      builder.markSaved();
                      setVersionsOpen(false);
                    },
                  })
                }
              >
                Restore
              </Button>
            </div>
          ))}
        </div>
      </Drawer>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        variant="danger"
        title="Delete custom chart?"
        description="This chart will move to Trash and be unpinned from any dashboards."
        confirmLabel="Delete chart"
        onConfirm={async () => {
          if (!existingChart) return;
          await deleteMutation.mutateAsync(existingChart.id);
          builder.markSaved();
          router.push(ROUTES.INSIGHTS);
        }}
      />
    </div>
  );
}
