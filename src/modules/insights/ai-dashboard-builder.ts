import { z } from 'zod';
import {
  DASHBOARD_WIDGET_IDS,
  DASHBOARD_WIDGET_REGISTRY,
  type DashboardWidgetId,
} from '@/constants/dashboard';
import { AiSchemaType, generateStructuredJson, stripPiiForAi } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { connectToDatabase } from '@/lib/mongoose';
import { chartDefinitionRepository } from './repository';
import type { DashboardWidgetConfig } from './schema';

export const aiDashboardGenerateSchema = z.object({
  prompt: z.string().trim().min(3, 'Describe the dashboard you want to create').max(400),
});

export type AiDashboardGenerateInput = z.infer<typeof aiDashboardGenerateSchema>;

export interface AiDashboardWidgetSuggestion {
  kind: 'builtin' | 'custom';
  refId: string;
  title: string;
  description: string;
  w: number;
  h: number;
}

export interface AiDashboardGenerateResponseDTO {
  source: 'ai' | 'smart_rules';
  provider?: string;
  model?: string;
  name: string;
  description: string;
  summary: string;
  widgets: DashboardWidgetConfig[];
  widgetMeta: AiDashboardWidgetSuggestion[];
}

const VALID_SPANS = [4, 6, 8, 12] as const;

function snapSpan(raw: unknown, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return VALID_SPANS.reduce((best, curr) =>
    Math.abs(curr - num) < Math.abs(best - num) ? curr : best,
  );
}

function packWidgetConfigs(items: readonly AiDashboardWidgetSuggestion[]): DashboardWidgetConfig[] {
  let cursorX = 0;
  let cursorY = 0;

  return items.map((item, idx) => {
    const w = snapSpan(item.w, 6);
    const h = Math.min(8, Math.max(2, Math.round(item.h)));
    if (cursorX + w > 12) {
      cursorX = 0;
      cursorY += 4;
    }
    const config: DashboardWidgetConfig = {
      id: `${item.kind}-${item.refId}-${idx}`,
      kind: item.kind,
      refId: item.refId,
      x: cursorX,
      y: cursorY,
      w,
      h,
      order: idx,
      titleOverride: null,
      rangeMode: 'inherit',
      refreshSeconds: 0,
      hidden: false,
    };
    cursorX += w;
    if (cursorX >= 12) {
      cursorX = 0;
      cursorY += h;
    }
    return config;
  });
}

function toWidgetSuggestion(
  id: DashboardWidgetId,
  widthOverride?: number,
): AiDashboardWidgetSuggestion {
  const meta = DASHBOARD_WIDGET_REGISTRY[id];
  const h = id === 'kpi_summary' ? 2 : id === 'recent_transactions' ? 5 : 4;
  return {
    kind: 'builtin',
    refId: id,
    title: meta.title,
    description: meta.description,
    w: widthOverride ? snapSpan(widthOverride, meta.desktopSpan) : snapSpan(meta.desktopSpan, 6),
    h,
  };
}

/**
 * Deterministic keyword-based dashboard builder used when AI providers are unavailable.
 */
export function buildDeterministicDashboardLayout(prompt: string): AiDashboardGenerateResponseDTO {
  const lower = prompt.toLowerCase();

  let name = 'Executive Overview';
  let description = 'Balanced command center for cash flow, budgets, and net worth.';
  let selected: Array<[DashboardWidgetId, number]> = [
    ['kpi_summary', 12],
    ['income_vs_expense', 8],
    ['expense_by_category', 4],
    ['budget_progress', 6],
    ['cash_flow', 6],
    ['health_score', 6],
    ['recent_transactions', 6],
  ];

  if (/invest|portfolio|wealth|stock|sip|net.?worth|equity|mutual/.test(lower)) {
    name = 'Investments & Wealth';
    description = 'Focused view for holdings, net worth growth, and account liquidity.';
    selected = [
      ['kpi_summary', 12],
      ['investments_snapshot', 6],
      ['accounts_overview', 6],
      ['cash_flow', 8],
      ['health_score', 4],
      ['ai_insights', 12],
    ];
  } else if (/budget|spend|daily|saving|expense|minimal/.test(lower)) {
    name = 'Budget & Daily Spend';
    description = 'Track monthly caps, category spending, and day-to-day patterns.';
    selected = [
      ['kpi_summary', 12],
      ['budget_progress', 6],
      ['expense_by_category', 6],
      ['spending_heatmap', 8],
      ['upcoming_bills', 4],
      ['recent_transactions', 12],
    ];
  } else if (/bill|loan|lend|group|shared|due|emi|debt/.test(lower)) {
    name = 'Bills, Loans & Shared';
    description = 'Stay ahead of upcoming bills, lending balances, and group splits.';
    selected = [
      ['kpi_summary', 12],
      ['upcoming_bills', 6],
      ['lending_snapshot', 6],
      ['group_expenses', 6],
      ['accounts_overview', 6],
      ['recent_transactions', 12],
    ];
  }

  const widgetMeta = selected.map(([id, w]) => toWidgetSuggestion(id, w));
  const widgets = packWidgetConfigs(widgetMeta);

  return {
    source: 'smart_rules',
    name,
    description,
    summary: `Built a "${name}" layout with ${widgets.length} widgets tailored to your request.`,
    widgets,
    widgetMeta,
  };
}

/**
 * Uses FinFlow's AI service to assemble a custom dashboard tab layout from built-in
 * widgets and the user's saved custom Insights charts, with deterministic fallback.
 */
export async function generateAiDashboardLayout(
  userId: string,
  input: AiDashboardGenerateInput,
): Promise<AiDashboardGenerateResponseDTO> {
  await connectToDatabase();

  const safePrompt = stripPiiForAi(input.prompt);
  const fallback = buildDeterministicDashboardLayout(safePrompt);

  const customResult = await chartDefinitionRepository.listFiltered(userId, {
    page: 1,
    limit: 15,
    sortBy: 'updatedAt',
    sortOrder: 'desc',
    favoritesOnly: false,
    pinnedOnly: false,
  });
  const customCharts = customResult.items;
  const customById = new Map(customCharts.map((c) => [String(c._id), c]));

  const builtinCatalog = DASHBOARD_WIDGET_IDS.map((id) => {
    const meta = DASHBOARD_WIDGET_REGISTRY[id];
    return `- kind:builtin | refId:${id} | title:${meta.title} | defaultW:${meta.desktopSpan} | desc:${meta.description}`;
  }).join('\n');

  const customCatalog = customCharts
    .slice(0, 15)
    .map(
      (c) =>
        `- kind:custom | refId:${String(c._id)} | title:${c.name} | desc:${c.description ?? 'Custom chart'}`,
    )
    .join('\n');

  const systemInstruction = [
    'You are FinFlow AI Dashboard Builder.',
    'Given a user request, design a focused dashboard tab using ONLY widget IDs from the provided catalog.',
    'Pick 4 to 8 widgets. Allowed widths (w) are 4, 6, 8, or 12.',
    'Return ONLY valid JSON matching the requested schema.',
  ].join('\n');

  const userPrompt = [
    `Request: "${safePrompt}"`,
    'Built-in Widget Catalog:',
    builtinCatalog,
    ...(customCatalog ? ['User Saved Custom Charts:', customCatalog] : []),
  ].join('\n');

  try {
    const aiRes = await generateStructuredJson({
      userId,
      systemInstruction,
      userPrompt,
      geminiSchema: {
        type: AiSchemaType.OBJECT,
        properties: {
          name: { type: AiSchemaType.STRING },
          description: { type: AiSchemaType.STRING },
          summary: { type: AiSchemaType.STRING },
          widgets: {
            type: AiSchemaType.ARRAY,
            items: {
              type: AiSchemaType.OBJECT,
              properties: {
                kind: { type: AiSchemaType.STRING },
                refId: { type: AiSchemaType.STRING },
                w: { type: AiSchemaType.NUMBER },
              },
              required: ['kind', 'refId'],
            },
          },
        },
        required: ['name', 'widgets'],
      },
    });

    const parsed = JSON.parse(aiRes.text) as {
      name?: unknown;
      description?: unknown;
      summary?: unknown;
      widgets?: Array<{ kind?: unknown; refId?: unknown; w?: unknown }>;
    };

    const rawWidgets = Array.isArray(parsed.widgets) ? parsed.widgets : [];
    const seen = new Set<string>();
    const widgetMeta: AiDashboardWidgetSuggestion[] = [];

    for (const item of rawWidgets) {
      const refId = typeof item.refId === 'string' ? item.refId.trim() : '';
      const kind = item.kind === 'custom' ? 'custom' : 'builtin';
      if (!refId || seen.has(`${kind}:${refId}`)) continue;

      if (kind === 'builtin' && (DASHBOARD_WIDGET_IDS as readonly string[]).includes(refId)) {
        widgetMeta.push(toWidgetSuggestion(refId as DashboardWidgetId, Number(item.w)));
        seen.add(`builtin:${refId}`);
      } else if (kind === 'custom' && customById.has(refId)) {
        const chart = customById.get(refId)!;
        widgetMeta.push({
          kind: 'custom',
          refId,
          title: chart.name,
          description: chart.description ?? 'Custom Insights Studio chart',
          w: snapSpan(item.w, 6),
          h: 4,
        });
        seen.add(`custom:${refId}`);
      }
      if (widgetMeta.length >= 10) break;
    }

    if (widgetMeta.length < 2) {
      return fallback;
    }

    const name =
      typeof parsed.name === 'string' && parsed.name.trim().length >= 2
        ? parsed.name.trim().slice(0, 60)
        : fallback.name;
    const description =
      typeof parsed.description === 'string' && parsed.description.trim()
        ? parsed.description.trim().slice(0, 200)
        : fallback.description;

    return {
      source: 'ai',
      provider: aiRes.provider,
      model: aiRes.model,
      name,
      description,
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 260)
          : `Built "${name}" with ${widgetMeta.length} widgets.`,
      widgets: packWidgetConfigs(widgetMeta),
      widgetMeta,
    };
  } catch (error) {
    logger.warn('AI dashboard builder unavailable; falling back to smart rules', { error });
    return fallback;
  }
}
