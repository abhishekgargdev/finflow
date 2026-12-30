'use client';

import {
  Check,
  Copy,
  Edit3,
  MoreHorizontal,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, type DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import {
  useCreateDashboardMutation,
  useDeleteDashboardMutation,
  useUpdateDashboardMutation,
} from '@/modules/insights/hooks';
import type { DashboardLayoutDTO } from '@/modules/insights/schema';
import { AiDashboardBuilderModal } from './ai-dashboard-builder-modal';

interface DashboardTabsBarProps {
  dashboards: DashboardLayoutDTO[];
  activeDashboardId: string | null;
  editMode: boolean;
  onSelectDashboard: (id: string) => void;
  onToggleEditMode: () => void;
  onOpenAddWidget: () => void;
}

/**
 * Multi-dashboard tab strip supporting Overview plus custom views (Investments, Family, etc.),
 * Edit Mode toggling, Add Widget trigger, and dashboard create/rename/duplicate/default/delete.
 */
export function DashboardTabsBar({
  dashboards,
  activeDashboardId,
  editMode,
  onSelectDashboard,
  onToggleEditMode,
  onOpenAddWidget,
}: DashboardTabsBarProps) {
  const createMutation = useCreateDashboardMutation();
  const updateMutation = useUpdateDashboardMutation();
  const deleteMutation = useDeleteDashboardMutation();

  const [createOpen, setCreateOpen] = useState(false);
  const [aiBuilderOpen, setAiBuilderOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [duplicateCurrent, setDuplicateCurrent] = useState(false);

  const [renameTarget, setRenameTarget] = useState<DashboardLayoutDTO | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DashboardLayoutDTO | null>(null);

  const activeDashboard =
    dashboards.find((d) => d.id === activeDashboardId) ?? dashboards[0] ?? null;

  const handleCreate = async () => {
    if (!newName.trim()) return;
    const created = await createMutation.mutateAsync({
      name: newName.trim(),
      description: '',
      duplicateFromId: duplicateCurrent && activeDashboard ? activeDashboard.id : undefined,
      isDefault: false,
      widgets: [],
    });
    setNewName('');
    setDuplicateCurrent(false);
    setCreateOpen(false);
    onSelectDashboard(created.id);
  };

  const handleRename = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    await updateMutation.mutateAsync({
      id: renameTarget.id,
      patch: { name: renameValue.trim() },
    });
    setRenameTarget(null);
    setRenameValue('');
  };

  const activeMenuItems: DropdownMenuItem[] = activeDashboard
    ? [
        {
          id: 'rename',
          label: 'Rename dashboard',
          icon: <Edit3 className="h-3.5 w-3.5" />,
          onSelect: () => {
            setRenameTarget(activeDashboard);
            setRenameValue(activeDashboard.name);
          },
        },
        {
          id: 'duplicate',
          label: 'Duplicate dashboard',
          icon: <Copy className="h-3.5 w-3.5" />,
          onSelect: () => {
            void createMutation
              .mutateAsync({
                name: `${activeDashboard.name} (Copy)`,
                description: '',
                duplicateFromId: activeDashboard.id,
                isDefault: false,
                widgets: [],
              })
              .then((created) => onSelectDashboard(created.id));
          },
        },
        {
          id: 'default',
          label: activeDashboard.isDefault ? 'Default dashboard' : 'Set as default',
          icon: <Star className="h-3.5 w-3.5" />,
          disabled: activeDashboard.isDefault,
          onSelect: () =>
            updateMutation.mutate({ id: activeDashboard.id, patch: { isDefault: true } }),
        },
        {
          id: 'delete',
          label: 'Delete dashboard',
          icon: <Trash2 className="h-3.5 w-3.5" />,
          danger: true,
          dividerBefore: true,
          disabled: dashboards.length <= 1,
          onSelect: () => setDeleteTarget(activeDashboard),
        },
      ]
    : [];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {dashboards.map((dash) => {
            const isActive = dash.id === activeDashboard?.id;
            return (
              <button
                key={dash.id}
                type="button"
                onClick={() => onSelectDashboard(dash.id)}
                className={cn(
                  'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap transition-colors',
                  isActive
                    ? 'text-bg bg-accent shadow-xs'
                    : 'text-fg-secondary hover:bg-surface-subtle hover:text-fg',
                )}
              >
                <span>{dash.name}</span>
                {dash.isDefault ? (
                  <Star className="h-3 w-3 opacity-80" aria-label="Default dashboard" />
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            aria-label="Create new dashboard tab"
            className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border border-dashed border-line px-3 text-xs font-medium whitespace-nowrap text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Tab</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => setAiBuilderOpen(true)}>
            <Sparkles className="mr-1.5 h-3.5 w-3.5 text-accent" />
            AI Build Dashboard
          </Button>

          <Link href={ROUTES.INSIGHTS_NEW}>
            <Button variant="ghost" size="sm">
              <Sparkles className="mr-1.5 h-3.5 w-3.5 text-accent" />
              New Chart
            </Button>
          </Link>

          <Button variant="secondary" size="sm" onClick={onOpenAddWidget}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add Widget
          </Button>

          <Button variant={editMode ? 'primary' : 'secondary'} size="sm" onClick={onToggleEditMode}>
            {editMode ? (
              <>
                <Check className="mr-1.5 h-3.5 w-3.5" />
                Done Editing
              </>
            ) : (
              <>
                <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
                Edit Layout
              </>
            )}
          </Button>

          {activeMenuItems.length > 0 ? (
            <DropdownMenu
              label="Dashboard tab options"
              items={activeMenuItems}
              trigger={
                <Button variant="ghost" size="sm" aria-label="Dashboard options">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              }
            />
          ) : null}
        </div>
      </div>

      <AiDashboardBuilderModal
        open={aiBuilderOpen}
        onClose={() => setAiBuilderOpen(false)}
        onCreated={(id) => onSelectDashboard(id)}
      />

      {/* Create Dashboard Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Dashboard Tab"
        description="Organize your widgets into focused views like Investments, Family Budget, or Tax Prep."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              disabled={!newName.trim()}
              onClick={() => void handleCreate()}
            >
              Create
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-dashboard-name" className="text-xs font-medium text-fg-secondary">
              Dashboard name
            </label>
            <Input
              id="new-dashboard-name"
              placeholder="e.g., Investments"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          {activeDashboard ? (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-secondary">
              <input
                type="checkbox"
                checked={duplicateCurrent}
                onChange={(e) => setDuplicateCurrent(e.target.checked)}
                className="rounded border-line accent-accent"
              />
              <span>Copy widgets from &quot;{activeDashboard.name}&quot;</span>
            </label>
          ) : null}
        </div>
      </Modal>

      {/* Rename Dashboard Modal */}
      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename Dashboard"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={updateMutation.isPending}
              disabled={!renameValue.trim()}
              onClick={() => void handleRename()}
            >
              Save Name
            </Button>
          </>
        }
      >
        <div className="space-y-1.5">
          <label htmlFor="rename-dashboard-input" className="text-xs font-medium text-fg-secondary">
            New name
          </label>
          <Input
            id="rename-dashboard-input"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
          />
        </div>
      </Modal>

      {/* Delete Dashboard ConfirmDialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync(deleteTarget.id);
          const fallback = dashboards.find((d) => d.id !== deleteTarget.id);
          if (fallback) onSelectDashboard(fallback.id);
          setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? 'dashboard'}"?`}
        description="This removes the dashboard tab and its widget arrangement. Your saved charts stay safe in Insights Studio."
        confirmLabel="Delete Dashboard"
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </>
  );
}
