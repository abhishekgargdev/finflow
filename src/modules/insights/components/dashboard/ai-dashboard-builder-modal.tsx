'use client';

import { Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import type { AiDashboardGenerateResponseDTO } from '@/modules/insights/ai-dashboard-builder';
import { useCreateDashboardMutation } from '@/modules/insights/hooks';

interface AiDashboardBuilderModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (dashboardId: string) => void;
}

const PRESET_PROMPTS = [
  'Executive overview with cash flow, budgets, and health score',
  'Investments & wealth portfolio dashboard',
  'Budget & daily spending tracker',
  'Bills, loans, and shared expenses view',
] as const;

export function AiDashboardBuilderModal({
  open,
  onClose,
  onCreated,
}: AiDashboardBuilderModalProps) {
  const { toast } = useToast();
  const createMutation = useCreateDashboardMutation();

  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [draft, setDraft] = useState<AiDashboardGenerateResponseDTO | null>(null);
  const [draftName, setDraftName] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const selectedWidgets = useMemo(() => {
    if (!draft) return [];
    return draft.widgets
      .filter((w) => selectedIds.has(w.id))
      .map((w, idx) => ({ ...w, order: idx }));
  }, [draft, selectedIds]);

  const handleGenerate = async (promptOverride?: string) => {
    const query = (promptOverride ?? prompt).trim();
    if (query.length < 3) return;
    setGenerating(true);
    try {
      const res = await http.post<AiDashboardGenerateResponseDTO>(
        API_ROUTES.DASHBOARDS_AI_GENERATE,
        { prompt: query },
      );
      setDraft(res.data);
      setDraftName(res.data.name);
      setSelectedIds(new Set(res.data.widgets.map((w) => w.id)));
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not generate dashboard',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleWidget = (widgetId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(widgetId)) next.delete(widgetId);
      else next.add(widgetId);
      return next;
    });
  };

  const handleCreate = async () => {
    if (!draft || !draftName.trim() || selectedWidgets.length === 0) return;
    const created = await createMutation.mutateAsync({
      name: draftName.trim(),
      description: draft.description,
      isDefault: false,
      widgets: selectedWidgets,
    });
    setDraft(null);
    setPrompt('');
    onCreated(created.id);
    onClose();
  };

  const handleClose = () => {
    if (generating || createMutation.isPending) return;
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="AI Build Dashboard"
      description="Describe the view you want and AI will assemble a dashboard tab from built-in widgets and your saved Insights charts."
      size="lg"
      footer={
        draft ? (
          <>
            <Button
              variant="ghost"
              onClick={() => setDraft(null)}
              disabled={createMutation.isPending}
            >
              Back
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              disabled={!draftName.trim() || selectedWidgets.length === 0}
              onClick={() => void handleCreate()}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              Create Dashboard ({selectedWidgets.length} widgets)
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={handleClose} disabled={generating}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={generating}
              disabled={prompt.trim().length < 3}
              onClick={() => void handleGenerate()}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              Build Layout
            </Button>
          </>
        )
      }
    >
      {!draft ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ai-dashboard-prompt" className="text-xs font-medium text-fg-secondary">
              What should this dashboard focus on?
            </label>
            <Input
              id="ai-dashboard-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Monthly budget tracker with bills and recent expenses"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && prompt.trim().length >= 3) {
                  void handleGenerate();
                }
              }}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {PRESET_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setPrompt(chip);
                  void handleGenerate(chip);
                }}
                className="cursor-pointer rounded-full border border-line bg-surface-subtle/60 px-3 py-1.5 text-xs text-fg-secondary transition-colors hover:border-accent/50 hover:text-fg"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-accent/35 bg-accent-soft/10 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-fg">{draft.summary}</span>
              <span className="rounded-full border border-accent/30 bg-surface px-2 py-0.5 text-[10px] font-medium text-accent">
                {draft.source === 'ai'
                  ? `AI${draft.model ? ` · ${draft.model}` : ''}`
                  : 'Smart Rules'}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ai-dashboard-name" className="text-xs font-medium text-fg-secondary">
              Dashboard tab name
            </label>
            <Input
              id="ai-dashboard-name"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
            />
          </div>

          <div className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-surface">
            {draft.widgets.map((widget, idx) => {
              const meta = draft.widgetMeta[idx];
              const checked = selectedIds.has(widget.id);
              const widthLabel = widget.w >= 12 ? 'Full width' : `${widget.w} cols`;
              return (
                <label
                  key={widget.id}
                  htmlFor={`ai-dash-widget-${widget.id}`}
                  className="flex cursor-pointer items-start justify-between gap-3 p-3.5 hover:bg-surface-subtle/50"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <input
                      id={`ai-dash-widget-${widget.id}`}
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleWidget(widget.id)}
                      className="mt-1 shrink-0 rounded border-line accent-accent"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-fg">
                        {meta?.title ?? widget.refId}
                      </span>
                      <span className="block text-xs text-fg-muted">
                        {meta?.description ?? 'Dashboard widget'}
                      </span>
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-fg-muted uppercase">
                      {widget.kind}
                    </span>
                    <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-medium text-fg-secondary tabular-nums">
                      {widthLabel}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </Modal>
  );
}
