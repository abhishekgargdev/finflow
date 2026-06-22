import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  AI_PROVIDER_NAMES,
  GOAL_STATUSES,
  INSIGHT_CATEGORIES,
  INSIGHT_SEVERITIES,
  type AiProviderName,
  type GoalStatus,
  type InsightCategory,
  type InsightSeverity,
} from '@/constants/advisor';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import type { SoftDeletableDocument } from '@/lib/base-repository';
import type { AdvisorStructuredAnswer, GoalPlanDTO } from './schema';

export interface ConversationDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  title: string;
  pageContext: string;
  lastMessageAt: Date;
  messageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  structured: AdvisorStructuredAnswer | null;
  provider: AiProviderName | null;
  model: string | null;
  disclaimer: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InsightDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  category: InsightCategory;
  severity: InsightSeverity;
  title: string;
  summary: string;
  what: string;
  why: string;
  actionLabel: string;
  actionHref: string;
  source: 'deterministic' | 'ai_enriched';
  dismissedAt: Date | null;
  idempotencyKey: string | null;
  generatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface GoalDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  name: string;
  targetMinor: number;
  currentMinor: number;
  currency: string;
  deadline: Date;
  linkedAccountId: string | null;
  monthlyContributionMinor: number;
  status: GoalStatus;
  notes: string | null;
  aiPlan: GoalPlanDTO | null;
  isDemo?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<ConversationDocument>(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    pageContext: { type: String, default: '/advisor', maxlength: 120 },
    lastMessageAt: { type: Date, default: () => new Date(), index: true },
    messageCount: { type: Number, default: 0, min: 0 },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, collection: 'ai_conversations' },
);

conversationSchema.index({ userId: 1, deletedAt: 1, lastMessageAt: -1 });

const deepLinkSubSchema = new Schema(
  {
    label: { type: String, required: true },
    href: { type: String, required: true },
    module: { type: String, required: true },
  },
  { _id: false },
);

const structuredSubSchema = new Schema(
  {
    what: { type: String, required: true },
    why: { type: String, required: true },
    where: { type: [deepLinkSubSchema], default: [] },
  },
  { _id: false },
);

const messageSchema = new Schema<MessageDocument>(
  {
    userId: { type: String, required: true, index: true },
    conversationId: { type: String, required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true, maxlength: 8000 },
    structured: { type: structuredSubSchema, default: null },
    provider: { type: String, enum: [...AI_PROVIDER_NAMES, null], default: null },
    model: { type: String, default: null },
    disclaimer: { type: String, default: null },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, collection: 'ai_messages' },
);

messageSchema.index({ userId: 1, conversationId: 1, deletedAt: 1, createdAt: 1 });

const insightSchema = new Schema<InsightDocument>(
  {
    userId: { type: String, required: true, index: true },
    category: { type: String, enum: INSIGHT_CATEGORIES, required: true },
    severity: { type: String, enum: INSIGHT_SEVERITIES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    summary: { type: String, required: true, trim: true, maxlength: 400 },
    what: { type: String, required: true, trim: true, maxlength: 350 },
    why: { type: String, required: true, trim: true, maxlength: 400 },
    actionLabel: { type: String, required: true, trim: true, maxlength: 80 },
    actionHref: { type: String, required: true, trim: true, maxlength: 220 },
    source: {
      type: String,
      enum: ['deterministic', 'ai_enriched'],
      default: 'deterministic',
    },
    dismissedAt: { type: Date, default: null },
    idempotencyKey: { type: String, default: null },
    generatedAt: { type: Date, default: () => new Date(), index: true },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, collection: 'ai_insights' },
);

insightSchema.index({ userId: 1, deletedAt: 1, dismissedAt: 1, generatedAt: -1 });
insightSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

const goalPlanMilestoneSubSchema = new Schema(
  {
    label: { type: String, required: true },
    targetMinor: { type: Number, required: true },
    targetDate: { type: String, required: true },
  },
  { _id: false },
);

const goalPlanSubSchema = new Schema(
  {
    summary: { type: String, required: true },
    monthlyRequiredMinor: { type: Number, required: true },
    feasibility: { type: String, enum: ['comfortable', 'stretch', 'aggressive'], required: true },
    milestones: { type: [goalPlanMilestoneSubSchema], default: [] },
    tips: { type: [String], default: [] },
    disclaimer: { type: String, required: true },
    generatedAt: { type: String, required: true },
  },
  { _id: false },
);

const goalSchema = new Schema<GoalDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    targetMinor: { type: Number, required: true, min: 1 },
    currentMinor: { type: Number, default: 0, min: 0 },
    currency: { type: String, enum: SUPPORTED_CURRENCY_CODES, default: DEFAULT_CURRENCY },
    deadline: { type: Date, required: true, index: true },
    linkedAccountId: { type: String, default: null },
    monthlyContributionMinor: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: GOAL_STATUSES, default: 'active' },
    notes: { type: String, default: null, maxlength: 500 },
    aiPlan: { type: goalPlanSubSchema, default: null },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, collection: 'financial_goals' },
);

goalSchema.index({ userId: 1, deletedAt: 1, status: 1, deadline: 1 });
goalSchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });

export const ConversationModel: Model<ConversationDocument> =
  (mongoose.models.AiConversation as Model<ConversationDocument> | undefined) ??
  mongoose.model<ConversationDocument>('AiConversation', conversationSchema);

export const MessageModel: Model<MessageDocument> =
  (mongoose.models.AiMessage as Model<MessageDocument> | undefined) ??
  mongoose.model<MessageDocument>('AiMessage', messageSchema);

export const InsightModel: Model<InsightDocument> =
  (mongoose.models.AiInsight as Model<InsightDocument> | undefined) ??
  mongoose.model<InsightDocument>('AiInsight', insightSchema);

export const GoalModel: Model<GoalDocument> =
  (mongoose.models.FinancialGoal as Model<GoalDocument> | undefined) ??
  mongoose.model<GoalDocument>('FinancialGoal', goalSchema);
