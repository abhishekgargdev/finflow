'use client';

import { Database, Plus, Sparkles, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DATA_SOURCE_REGISTRY,
  INSIGHTS_DATA_SOURCES,
  INSIGHTS_TEMPLATES,
  type InsightsDataSource,
} from '@/constants/insights';
import { cn } from '@/lib/utils';
import { useAiGenerateChartMutation } from '@/modules/insights/hooks';
import type { ChartDefinitionInput } from '@/modules/insights/schema';

interface FieldsPanelProps {
  definition: ChartDefinitionInput;
  onSelectSource: (source: InsightsDataSource) => void;
  onAddDimension: (dimKey: string) => void;
  onAddMetric: (metricKey: string) => void;
  onApplyTemplate: (templateId: string) => void;
  onAiDraftReady: (draft: ChartDefinitionInput) => void;
}

export function FieldsPanel({
  definition,
  onSelectSource,
  onAddDimension,
  onAddMetric,
  onApplyTemplate,
  onAiDraftReady,
}: FieldsPanelProps) {
  const [aiPrompt, setAiPrompt] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);
  const aiMutation = useAiGenerateChartMutation();
  const sourceCfg = DATA_SOURCE_REGISTRY[definition.source];

  const handleGenerate = () => {
    if (aiPrompt.trim().length < 5) return;
    aiMutation.mutate(aiPrompt.trim(), {
      onSuccess: (res) => {
        onAiDraftReady(res.definition);
        setAiPrompt('');
      },
    });
  };

  return (
    <aside className="space-y-5">
      {/* AI Assist */}
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-accent" />
            AI Chart Assist
          </h2>
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            className="text-xs font-medium text-accent hover:underline cursor-pointer"
          >
            {showTemplates ? 'Hide templates' : 'Templates (12)'}
          </button>
        </div>

        <textarea
          value={aiPrompt}
          onChange={(e) => setAiPrompt(e.target.value)}
          rows={2}
          placeholder="Describe the chart you want, e.g. monthly food spending for the last 6 months compared to last year"
          className="w-full rounded-xl border border-line bg-surface-subtle px-3 py-2 text-xs text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-accent resize-none"
        />
        <Button
          variant="primary"
          size="sm"
          loading={aiMutation.isPending}
          disabled={aiPrompt.trim().length < 5}
          onClick={handleGenerate}
          leftIcon={<Wand2 className="h-3.5 w-3.5" />}
          className="w-full justify-center"
        >
          Draft chart with AI
        </Button>
      </div>

      {/* Starter Template Gallery */}
      {showTemplates ? (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-2.5 max-h-72 overflow-y-auto">
          <p className="text-xs font-semibold text-fg">Starter Templates</p>
          <div className="space-y-1.5">
            {INSIGHTS_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onApplyTemplate(tpl.id);
                  setShowTemplates(false);
                }}
                className="w-full text-left rounded-xl border border-line/70 hover:border-accent/50 bg-surface-subtle/60 hover:bg-surface-subtle px-3 py-2 transition-colors cursor-pointer"
              >
                <p className="text-xs font-medium text-fg">{tpl.name}</p>
                <p className="text-[11px] text-fg-muted line-clamp-1">{tpl.description}</p>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Data Source Selector */}
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <label htmlFor="insight-source-select" className="text-xs font-semibold text-fg flex items-center gap-1.5">
          <Database className="h-3.5 w-3.5 text-accent" />
          Data Source
        </label>
        <select
          id="insight-source-select"
          value={definition.source}
          onChange={(e) => onSelectSource(e.target.value as InsightsDataSource)}
          className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
        >
          {INSIGHTS_DATA_SOURCES.map((srcKey) => (
            <option key={srcKey} value={srcKey}>
              {DATA_SOURCE_REGISTRY[srcKey].label}
            </option>
          ))}
        </select>
        <p className="text-xs text-fg-muted leading-relaxed">{sourceCfg.description}</p>
      </div>

      {/* Clickable Dimensions & Metrics Field Palette */}
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-fg">Dimensions (Group By)</p>
          <div className="flex flex-wrap gap-1.5">
            {sourceCfg.dimensions.map((dim) => {
              const active = definition.dimensions.includes(dim.key);
              return (
                <button
                  key={dim.key}
                  type="button"
                  onClick={() => onAddDimension(dim.key)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-accent text-white'
                      : 'bg-surface-subtle text-fg-secondary hover:text-fg border border-line',
                  )}
                >
                  <Plus className="h-3 w-3" />
                  {dim.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-line space-y-2">
          <p className="text-xs font-semibold text-fg">Metrics (Values)</p>
          <div className="space-y-1.5">
            {sourceCfg.metrics.map((metric) => (
              <button
                key={metric.key}
                type="button"
                onClick={() => onAddMetric(metric.key)}
                className="w-full flex items-center justify-between rounded-lg border border-line bg-surface-subtle/60 hover:bg-surface-subtle px-2.5 py-2 text-xs text-fg transition-colors cursor-pointer"
              >
                <span className="font-medium truncate">{metric.label}</span>
                <span className="text-[11px] text-fg-muted shrink-0 ml-2">{metric.valueType}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
