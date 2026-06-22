import { z } from 'zod';
import {
  AI_PROVIDER_NAMES,
  AI_SERVICE_LIMITS,
  GOAL_STATUSES,
  INSIGHT_CATEGORIES,
  INSIGHT_SEVERITIES,
  SIMULATOR_SCENARIOS,
} from '@/constants/advisor';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';

const objectIdString = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid resource ID');

export const advisorDeepLinkSchema = z.object({
  label: z.string().trim().min(2).max(80),
  href: z.string().trim().min(1).max(200),
  module: z.string().trim().min(2).max(40),
});

export const advisorStructuredAnswerSchema = z.object({
  what: z.string().trim().min(1).max(2000),
  why: z.string().trim().min(1).max(2500),
  where: z.array(advisorDeepLinkSchema).max(5).default([]),
});

export const chatRequestSchema = z.object({
  conversationId: objectIdString.optional(),
  message: z
    .string()
    .trim()
    .min(2, 'Please enter a question (at least 2 characters)')
    .max(AI_SERVICE_LIMITS.MAX_USER_MESSAGE_LENGTH),
  pageContext: z.string().trim().max(120).default('/advisor'),
});

export const conversationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const insightListQuerySchema = z.object({
  includeDismissed: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  category: z.enum(INSIGHT_CATEGORIES).optional(),
  severity: z.enum(INSIGHT_SEVERITIES).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const generateInsightsSchema = z.object({
  useAiEnrichment: z.boolean().default(true),
  forceRefresh: z.boolean().default(false),
});

export const dismissInsightSchema = z.object({
  dismissed: z.boolean().default(true),
});

export const aiInsightEnrichmentSchema = z.object({
  insights: z
    .array(
      z.object({
        category: z.enum(INSIGHT_CATEGORIES),
        title: z.string().trim().min(4).max(110),
        summary: z.string().trim().min(8).max(320),
        what: z.string().trim().min(6).max(260),
        why: z.string().trim().min(6).max(320),
      }),
    )
    .max(8),
});

export const createGoalSchema = z.object({
  name: z.string().trim().min(2, 'Goal name is required').max(80),
  targetMinor: z.coerce
    .number()
    .int('Target amount must be whole minor units')
    .positive('Target amount must be greater than zero'),
  currentMinor: z.coerce.number().int().min(0).default(0),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).default(DEFAULT_CURRENCY),
  deadline: z.coerce.date().refine(
    (d) => d.getTime() > Date.now() - 86_400_000,
    'Goal deadline must be today or in the future',
  ),
  linkedAccountId: objectIdString.nullable().optional(),
  monthlyContributionMinor: z.coerce.number().int().min(0).default(0),
  notes: z.string().trim().max(500).optional(),
});

export const updateGoalSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  targetMinor: z.coerce.number().int().positive().optional(),
  currentMinor: z.coerce.number().int().min(0).optional(),
  deadline: z.coerce.date().optional(),
  linkedAccountId: objectIdString.nullable().optional(),
  monthlyContributionMinor: z.coerce.number().int().min(0).optional(),
  status: z.enum(GOAL_STATUSES).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const goalListQuerySchema = z.object({
  status: z.enum(GOAL_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const aiGoalPlanSchema = z.object({
  summary: z.string().trim().min(10).max(500),
  feasibility: z.enum(['comfortable', 'stretch', 'aggressive']),
  milestones: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(80),
        targetMinor: z.number().int().nonnegative(),
        targetDate: z.string().trim().min(4).max(32),
      }),
    )
    .min(1)
    .max(5),
  tips: z.array(z.string().trim().min(6).max(220)).min(2).max(4),
});

export const whatIfSimulationSchema = z.object({
  scenario: z.enum(SIMULATOR_SCENARIOS),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).default(DEFAULT_CURRENCY),
  /** Starting corpus, loan balance, or current liquid reserve in minor units. */
  initialAmountMinor: z.coerce.number().int().min(0).default(0),
  /** Recurring monthly SIP, extra loan prepayment, or extra monthly savings in minor units. */
  monthlyAmountMinor: z.coerce.number().int().min(0).default(0),
  /** Annual expected return or loan interest rate in percent (0–35%). */
  annualRatePercent: z.coerce.number().min(0).max(35).default(10),
  /** Horizon in years (1–40). */
  years: z.coerce.number().int().min(1).max(AI_SERVICE_LIMITS.MAX_SIMULATION_YEARS).default(10),
  /** Optional annual SIP step-up percentage (0–25%). */
  annualStepUpPercent: z.coerce.number().min(0).max(25).default(0),
  /** Monthly expenses baseline (for emergency_runway) or baseline EMI (for loan_prepay) in minor units. */
  baselineMonthlyMinor: z.coerce.number().int().min(0).default(0),
  /** Whether to request a plain-language AI explanation of the deterministic math. */
  includeAiExplanation: z.boolean().default(true),
});

export const aiSimulationExplanationSchema = z.object({
  headline: z.string().trim().min(8).max(160),
  what: z.string().trim().min(10).max(400),
  why: z.string().trim().min(10).max(500),
  caveats: z.array(z.string().trim().min(6).max(200)).min(1).max(3),
});

export const updateAiSettingsSchema = z.object({
  aiEnabled: z.boolean(),
});

export type AdvisorDeepLink = z.infer<typeof advisorDeepLinkSchema>;
export type AdvisorStructuredAnswer = z.infer<typeof advisorStructuredAnswerSchema>;
export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
export type ConversationListQuery = z.infer<typeof conversationListQuerySchema>;
export type InsightListQuery = z.infer<typeof insightListQuerySchema>;
export type GenerateInsightsInput = z.infer<typeof generateInsightsSchema>;
export type CreateGoalInput = z.infer<typeof createGoalSchema>;
export type UpdateGoalInput = z.infer<typeof updateGoalSchema>;
export type GoalListQuery = z.infer<typeof goalListQuerySchema>;
export type AiGoalPlanPayload = z.infer<typeof aiGoalPlanSchema>;
export type WhatIfSimulationInput = z.infer<typeof whatIfSimulationSchema>;
export type UpdateAiSettingsInput = z.infer<typeof updateAiSettingsSchema>;

export interface ConversationDTO {
  id: string;
  title: string;
  pageContext: string;
  lastMessageAt: string;
  messageCount: number;
  createdAt: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  structured: AdvisorStructuredAnswer | null;
  provider: (typeof AI_PROVIDER_NAMES)[number] | null;
  model: string | null;
  disclaimer: string | null;
  createdAt: string;
}

export interface ConversationDetailDTO extends ConversationDTO {
  messages: MessageDTO[];
}

export interface InsightDTO {
  id: string;
  category: (typeof INSIGHT_CATEGORIES)[number];
  severity: (typeof INSIGHT_SEVERITIES)[number];
  title: string;
  summary: string;
  what: string;
  why: string;
  actionLabel: string;
  actionHref: string;
  dismissedAt: string | null;
  generatedAt: string;
  source: 'deterministic' | 'ai_enriched';
}

export interface GoalPlanDTO {
  summary: string;
  monthlyRequiredMinor: number;
  feasibility: 'comfortable' | 'stretch' | 'aggressive';
  milestones: Array<{
    label: string;
    targetMinor: number;
    targetDate: string;
  }>;
  tips: string[];
  disclaimer: string;
  generatedAt: string;
}

export interface GoalDTO {
  id: string;
  name: string;
  targetMinor: number;
  currentMinor: number;
  effectiveCurrentMinor: number;
  remainingMinor: number;
  progressPercent: number;
  monthsRemaining: number;
  requiredMonthlyMinor: number;
  onTrack: boolean;
  currency: string;
  deadline: string;
  linkedAccountId: string | null;
  linkedAccountName: string | null;
  monthlyContributionMinor: number;
  status: (typeof GOAL_STATUSES)[number];
  notes: string | null;
  aiPlan: GoalPlanDTO | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatIfSeriesPoint {
  periodIndex: number;
  label: string;
  contributedMinor: number;
  projectedMinor: number;
  baselineMinor: number;
}

export interface WhatIfMetric {
  label: string;
  valueMinor?: number;
  formattedValue: string;
  tone?: 'default' | 'gain' | 'loss' | 'accent';
}

export interface WhatIfResultDTO {
  scenario: (typeof SIMULATOR_SCENARIOS)[number];
  currency: string;
  summaryMetrics: WhatIfMetric[];
  series: WhatIfSeriesPoint[];
  aiExplanation: {
    headline: string;
    what: string;
    why: string;
    caveats: string[];
    provider: (typeof AI_PROVIDER_NAMES)[number];
  } | null;
  disclaimer: string;
}

export interface AiSettingsDTO {
  aiEnabled: boolean;
  month: string;
  used: number;
  limit: number;
  configuredProviders: Array<(typeof AI_PROVIDER_NAMES)[number]>;
}
