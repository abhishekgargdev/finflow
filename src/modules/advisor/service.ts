import { getEnv } from '@/config/env';
import {
  ADVISOR_DISCLAIMER,
  AI_SERVICE_LIMITS,
  type AiProviderName,
} from '@/constants/advisor';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { CURRENCIES, DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { aiService, stripPiiForAi } from '@/lib/ai';
import { connectToDatabase } from '@/lib/mongoose';
import { buildMonthlyFinancialReportTemplate } from '@/lib/email';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import { AccountModel } from '@/modules/accounts/model';
import { UserModel } from '@/modules/auth/model';
import { NotificationService } from '@/modules/notifications/service';
import type { PaginationMeta } from '@/types/api';
import {
  calculateGoalMetrics,
  detectDeterministicInsights,
  parseThreeSectionAnswer,
  runWhatIfSimulation,
  sanitizeInternalHref,
} from './calculations';
import { buildFinancialContext } from './context-builder';
import type {
  ConversationDocument,
  GoalDocument,
  InsightDocument,
  MessageDocument,
} from './model';
import {
  buildChatSystemPrompt,
  buildChatUserPrompt,
  buildGoalPlanSystemPrompt,
  buildGoalPlanUserPrompt,
  buildWeeklyInsightsSystemPrompt,
  buildWeeklyInsightsUserPrompt,
  buildWhatIfExplanationSystemPrompt,
  buildWhatIfExplanationUserPrompt,
} from './prompts';
import {
  conversationRepository,
  goalRepository,
  insightRepository,
  messageRepository,
} from './repository';
import {
  aiGoalPlanSchema,
  aiInsightEnrichmentSchema,
  aiSimulationExplanationSchema,
  type AiSettingsDTO,
  type ChatRequestInput,
  type ConversationDetailDTO,
  type ConversationDTO,
  type ConversationListQuery,
  type CreateGoalInput,
  type GenerateInsightsInput,
  type GoalDTO,
  type GoalListQuery,
  type GoalPlanDTO,
  type InsightDTO,
  type InsightListQuery,
  type MessageDTO,
  type UpdateAiSettingsInput,
  type UpdateGoalInput,
  type WhatIfResultDTO,
  type WhatIfSimulationInput,
} from './schema';

export type ChatStreamEvent =
  | {
      event: 'meta';
      data: { conversationId: string; title: string; userMessageId: string };
    }
  | {
      event: 'delta';
      data: { delta: string; provider: AiProviderName; model: string };
    }
  | {
      event: 'done';
      data: { conversationId: string; message: MessageDTO };
    }
  | {
      event: 'error';
      data: { message: string };
    };

function mapConversation(doc: ConversationDocument): ConversationDTO {
  return {
    id: String(doc._id),
    title: doc.title,
    pageContext: doc.pageContext,
    lastMessageAt: new Date(doc.lastMessageAt).toISOString(),
    messageCount: doc.messageCount,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

function mapMessage(doc: MessageDocument): MessageDTO {
  return {
    id: String(doc._id),
    conversationId: doc.conversationId,
    role: doc.role,
    content: doc.content,
    structured: doc.structured ?? null,
    provider: doc.provider ?? null,
    model: doc.model ?? null,
    disclaimer: doc.disclaimer ?? null,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

function mapInsight(doc: InsightDocument): InsightDTO {
  return {
    id: String(doc._id),
    category: doc.category,
    severity: doc.severity,
    title: doc.title,
    summary: doc.summary,
    what: doc.what,
    why: doc.why,
    actionLabel: doc.actionLabel,
    actionHref: sanitizeInternalHref(doc.actionHref) ?? ROUTES.DASHBOARD,
    dismissedAt: doc.dismissedAt ? new Date(doc.dismissedAt).toISOString() : null,
    generatedAt: new Date(doc.generatedAt).toISOString(),
    source: doc.source ?? 'deterministic',
  };
}

function mapGoal(
  doc: GoalDocument,
  accountMap: Map<string, { name: string; currentBalance: number }>,
): GoalDTO {
  const linked = doc.linkedAccountId ? accountMap.get(doc.linkedAccountId) : undefined;
  const effectiveCurrentMinor = linked ? Math.max(0, linked.currentBalance) : doc.currentMinor;
  const metrics = calculateGoalMetrics({
    targetMinor: doc.targetMinor,
    effectiveCurrentMinor,
    monthlyContributionMinor: doc.monthlyContributionMinor,
    deadline: new Date(doc.deadline),
  });

  return {
    id: String(doc._id),
    name: doc.name,
    targetMinor: doc.targetMinor,
    currentMinor: doc.currentMinor,
    effectiveCurrentMinor,
    remainingMinor: metrics.remainingMinor,
    progressPercent: metrics.progressPercent,
    monthsRemaining: metrics.monthsRemaining,
    requiredMonthlyMinor: metrics.requiredMonthlyMinor,
    onTrack: metrics.onTrack,
    currency: doc.currency,
    deadline: new Date(doc.deadline).toISOString(),
    linkedAccountId: doc.linkedAccountId ?? null,
    linkedAccountName: linked?.name ?? null,
    monthlyContributionMinor: doc.monthlyContributionMinor,
    status: doc.status,
    notes: doc.notes ?? null,
    aiPlan: doc.aiPlan ?? null,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function isoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function fmtCurrency(minor: number, currency: CurrencyCode): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES[DEFAULT_CURRENCY];
  const major = minor / cfg.minorUnitFactor;
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency: cfg.code,
      maximumFractionDigits: 0,
    }).format(major);
  } catch {
    return `${cfg.symbol}${Math.round(major)}`;
  }
}

export class AdvisorService {
  // ---------------------------------------------------------------------------
  // 1. Streaming Chat Advisor & Conversation History
  // ---------------------------------------------------------------------------

  public async *streamChat(
    userId: string,
    input: ChatRequestInput,
  ): AsyncGenerator<ChatStreamEvent, void, unknown> {
    await connectToDatabase();

    let conversation: ConversationDocument | null = null;
    if (input.conversationId) {
      conversation = await conversationRepository.findById(userId, input.conversationId);
      if (!conversation) {
        throw new NotFoundError('Conversation');
      }
    } else {
      const cleanTitle = stripPiiForAi(input.message).slice(0, 72) || 'Financial Advisory Chat';
      conversation = await conversationRepository.create(userId, {
        title: cleanTitle,
        pageContext: input.pageContext,
        lastMessageAt: new Date(),
        messageCount: 0,
      });
    }

    const conversationId = String(conversation._id);
    const sanitizedQuestion = stripPiiForAi(input.message);

    const historyDocs = await messageRepository.listForConversation(
      userId,
      conversationId,
      AI_SERVICE_LIMITS.MAX_CONVERSATION_HISTORY_MESSAGES,
    );

    const userMsgDoc = await messageRepository.create(userId, {
      conversationId,
      role: 'user',
      content: sanitizedQuestion,
      structured: null,
      provider: null,
      model: null,
      disclaimer: null,
    });
    await conversationRepository.incrementMessageCount(userId, conversationId, 1);

    yield {
      event: 'meta',
      data: {
        conversationId,
        title: conversation.title,
        userMessageId: String(userMsgDoc._id),
      },
    };

    const { snapshot } = await buildFinancialContext(userId);
    const systemInstruction = buildChatSystemPrompt();
    const userPrompt = buildChatUserPrompt({
      question: sanitizedQuestion,
      pageContext: input.pageContext,
      context: snapshot,
    });

    let accumulated = '';
    let usedProvider: AiProviderName = 'gemini';
    let usedModel = 'gemini-4-hydrogen';

    for await (const chunk of aiService.stream({
      systemInstruction,
      userPrompt,
      history: historyDocs.map((m) => ({ role: m.role, content: m.content })),
      userId,
      skipRateLimit: true,
    })) {
      usedProvider = chunk.provider;
      usedModel = chunk.model;
      if (chunk.delta.length > 0) {
        accumulated += chunk.delta;
        yield {
          event: 'delta',
          data: {
            delta: chunk.delta,
            provider: chunk.provider,
            model: chunk.model,
          },
        };
      }
    }

    const finalContent = accumulated.trim();
    const structured = parseThreeSectionAnswer(finalContent);

    const assistantMsgDoc = await messageRepository.create(userId, {
      conversationId,
      role: 'assistant',
      content: finalContent,
      structured,
      provider: usedProvider,
      model: usedModel,
      disclaimer: ADVISOR_DISCLAIMER,
    });
    await conversationRepository.incrementMessageCount(userId, conversationId, 1);

    yield {
      event: 'done',
      data: {
        conversationId,
        message: mapMessage(assistantMsgDoc),
      },
    };
  }

  public async listConversations(
    userId: string,
    query: ConversationListQuery,
  ): Promise<{ items: ConversationDTO[]; pagination: PaginationMeta }> {
    await connectToDatabase();
    const result = await conversationRepository.findPaginated(userId, {
      page: query.page,
      limit: query.limit,
      sortBy: 'lastMessageAt',
      sortOrder: 'desc',
    });
    return {
      items: result.items.map(mapConversation),
      pagination: result.pagination,
    };
  }

  public async getConversation(
    userId: string,
    conversationId: string,
  ): Promise<ConversationDetailDTO> {
    await connectToDatabase();
    const doc = await conversationRepository.findById(userId, conversationId);
    if (!doc) {
      throw new NotFoundError('Conversation');
    }
    const messages = await messageRepository.listForConversation(userId, conversationId, 100);
    return {
      ...mapConversation(doc),
      messages: messages.map(mapMessage),
    };
  }

  public async deleteConversation(userId: string, conversationId: string): Promise<void> {
    await connectToDatabase();
    const deleted = await conversationRepository.softDeleteById(userId, conversationId);
    if (!deleted) {
      throw new NotFoundError('Conversation');
    }
    await messageRepository.softDeleteForConversation(userId, conversationId);
  }

  // ---------------------------------------------------------------------------
  // 2. Proactive Insights Engine
  // ---------------------------------------------------------------------------

  public async listInsights(
    userId: string,
    query: InsightListQuery,
  ): Promise<{ items: InsightDTO[]; disclaimer: string }> {
    await connectToDatabase();

    const isDefaultQuery =
      !query.includeDismissed && !query.category && !query.severity && query.limit === 12;
    if (isDefaultQuery) {
      const cached = await cacheGet<InsightDTO[]>(CACHE_KEYS.AI_INSIGHTS_LIST(userId));
      if (cached) {
        return { items: cached, disclaimer: ADVISOR_DISCLAIMER };
      }
    }

    const docs = await insightRepository.listActive(userId, query);
    const items = docs.map(mapInsight);

    if (isDefaultQuery) {
      await cacheSet(
        CACHE_KEYS.AI_INSIGHTS_LIST(userId),
        items,
        CACHE_TTL_SECONDS.AI_INSIGHTS_LIST,
      );
    }

    return { items, disclaimer: ADVISOR_DISCLAIMER };
  }

  public async generateInsights(
    userId: string,
    input: GenerateInsightsInput,
  ): Promise<{ items: InsightDTO[]; aiEnriched: boolean; disclaimer: string }> {
    await connectToDatabase();

    const { snapshot, insightInput } = await buildFinancialContext(userId);
    const drafts = detectDeterministicInsights(insightInput);
    const weekStamp = isoWeekKey();

    let aiEnriched = false;
    const enrichedMap = new Map<
      string,
      { title: string; summary: string; what: string; why: string }
    >();

    if (input.useAiEnrichment) {
      const enabled = await aiService.isAiEnabledForUser(userId);
      const hasProvider = aiService.getConfiguredProviders().length > 0;
      if (enabled && hasProvider) {
        try {
          const response = await aiService.generateJSON({
            systemInstruction: buildWeeklyInsightsSystemPrompt(),
            userPrompt: buildWeeklyInsightsUserPrompt({
              context: snapshot,
              baselineDetections: drafts.map((d) => ({
                category: d.category,
                severity: d.severity,
                title: d.title,
                summary: d.summary,
                what: d.what,
                why: d.why,
              })),
            }),
            schema: aiInsightEnrichmentSchema,
            userId,
            useCache: !input.forceRefresh,
            skipRateLimit: true,
          });
          aiEnriched = true;
          for (const item of response.data.insights) {
            enrichedMap.set(item.category, item);
          }
        } catch (error) {
          logger.warn('AI insight enrichment unavailable; saving deterministic insights', {
            error,
          });
        }
      }
    }

    const now = new Date();
    const persisted: InsightDocument[] = [];
    for (const draft of drafts) {
      const refined = enrichedMap.get(draft.category);
      const idempotencyKey = `${weekStamp}:${draft.category}`;
      const saved = await insightRepository.upsertByIdempotencyKey(userId, idempotencyKey, {
        category: draft.category,
        severity: draft.severity,
        title: refined?.title ?? draft.title,
        summary: refined?.summary ?? draft.summary,
        what: refined?.what ?? draft.what,
        why: refined?.why ?? draft.why,
        actionLabel: draft.actionLabel,
        actionHref: sanitizeInternalHref(draft.actionHref) ?? ROUTES.DASHBOARD,
        source: refined ? 'ai_enriched' : 'deterministic',
        generatedAt: now,
        ...(input.forceRefresh ? { dismissedAt: null } : {}),
      });
      persisted.push(saved);
    }

    await cacheDelete(CACHE_KEYS.AI_INSIGHTS_LIST(userId));

    return {
      items: persisted.map(mapInsight),
      aiEnriched,
      disclaimer: ADVISOR_DISCLAIMER,
    };
  }

  public async dismissInsight(
    userId: string,
    insightId: string,
    dismissed: boolean,
  ): Promise<InsightDTO> {
    await connectToDatabase();
    const updated = await insightRepository.setDismissed(userId, insightId, dismissed);
    if (!updated) {
      throw new NotFoundError('Insight');
    }
    await cacheDelete(CACHE_KEYS.AI_INSIGHTS_LIST(userId));
    return mapInsight(updated);
  }

  // ---------------------------------------------------------------------------
  // 3. Financial Goals CRUD + AI Monthly Plan
  // ---------------------------------------------------------------------------

  private async loadAccountMap(
    userId: string,
  ): Promise<Map<string, { name: string; currentBalance: number }>> {
    const accounts = await AccountModel.find({ userId, deletedAt: null })
      .select('_id name currentBalance')
      .lean();
    const map = new Map<string, { name: string; currentBalance: number }>();
    for (const acc of accounts) {
      map.set(String(acc._id), { name: acc.name, currentBalance: acc.currentBalance });
    }
    return map;
  }

  public async listGoals(
    userId: string,
    query: GoalListQuery,
  ): Promise<{ items: GoalDTO[]; pagination: PaginationMeta }> {
    await connectToDatabase();
    const filter = query.status ? { status: query.status } : {};
    const [result, accountMap] = await Promise.all([
      goalRepository.findPaginated(userId, {
        filter,
        page: query.page,
        limit: query.limit,
        sortBy: 'deadline',
        sortOrder: 'asc',
      }),
      this.loadAccountMap(userId),
    ]);

    return {
      items: result.items.map((doc) => mapGoal(doc, accountMap)),
      pagination: result.pagination,
    };
  }

  public async getGoalById(userId: string, goalId: string): Promise<GoalDTO> {
    await connectToDatabase();
    const [doc, accountMap] = await Promise.all([
      goalRepository.findById(userId, goalId),
      this.loadAccountMap(userId),
    ]);
    if (!doc) {
      throw new NotFoundError('Goal');
    }
    return mapGoal(doc, accountMap);
  }

  public async createGoal(userId: string, input: CreateGoalInput): Promise<GoalDTO> {
    await connectToDatabase();

    if (input.linkedAccountId) {
      const account = await AccountModel.findOne({
        _id: input.linkedAccountId,
        userId,
        deletedAt: null,
      }).lean();
      if (!account) {
        throw new ValidationError('Linked account was not found in your workspace');
      }
    }

    const doc = await goalRepository.create(userId, {
      name: input.name,
      targetMinor: input.targetMinor,
      currentMinor: input.currentMinor,
      currency: input.currency,
      deadline: input.deadline,
      linkedAccountId: input.linkedAccountId ?? null,
      monthlyContributionMinor: input.monthlyContributionMinor,
      status: input.currentMinor >= input.targetMinor ? 'completed' : 'active',
      notes: input.notes ?? null,
      aiPlan: null,
    });

    const accountMap = await this.loadAccountMap(userId);
    return mapGoal(doc, accountMap);
  }

  public async updateGoal(
    userId: string,
    goalId: string,
    input: UpdateGoalInput,
  ): Promise<GoalDTO> {
    await connectToDatabase();

    if (input.linkedAccountId) {
      const account = await AccountModel.findOne({
        _id: input.linkedAccountId,
        userId,
        deletedAt: null,
      }).lean();
      if (!account) {
        throw new ValidationError('Linked account was not found in your workspace');
      }
    }

    const updated = await goalRepository.updateById(userId, goalId, input);
    if (!updated) {
      throw new NotFoundError('Goal');
    }

    const accountMap = await this.loadAccountMap(userId);
    const dto = mapGoal(updated, accountMap);

    // Emit milestone celebration notifications at 50%, 75%, or 100% progress
    const milestone =
      dto.progressPercent >= 100
        ? 100
        : dto.progressPercent >= 75
          ? 75
          : dto.progressPercent >= 50
            ? 50
            : null;
    if (milestone !== null) {
      const goalCurrency = dto.currency as CurrencyCode;
      await NotificationService.notify(userId, {
        type: 'goal_progress',
        severity: milestone === 100 ? 'success' : 'info',
        title:
          milestone === 100
            ? `Goal reached: ${dto.name}`
            : `${dto.name} reached ${milestone}%`,
        body:
          milestone === 100
            ? `Congratulations! You reached your ${fmtCurrency(dto.targetMinor, goalCurrency)} target for ${dto.name}.`
            : `You have saved ${fmtCurrency(dto.effectiveCurrentMinor, goalCurrency)} toward your ${fmtCurrency(dto.targetMinor, goalCurrency)} goal.`,
        link: ROUTES.AI_ADVISOR,
        dedupeKey: `goal-milestone:${dto.id}:${milestone}`,
        metadata: { goalId: dto.id, milestone },
      }).catch((err) => logger.warn('Goal milestone notification failed', { goalId: dto.id, err }));
    }

    return dto;
  }

  public async deleteGoal(userId: string, goalId: string): Promise<void> {
    await connectToDatabase();
    const deleted = await goalRepository.softDeleteById(userId, goalId);
    if (!deleted) {
      throw new NotFoundError('Goal');
    }
  }

  public async generateGoalPlan(userId: string, goalId: string): Promise<GoalDTO> {
    await connectToDatabase();
    const goal = await this.getGoalById(userId, goalId);
    const { snapshot } = await buildFinancialContext(userId);

    const response = await aiService.generateJSON({
      systemInstruction: buildGoalPlanSystemPrompt(),
      userPrompt: buildGoalPlanUserPrompt({
        goal: {
          name: goal.name,
          currency: goal.currency,
          targetMinor: goal.targetMinor,
          effectiveCurrentMinor: goal.effectiveCurrentMinor,
          remainingMinor: goal.remainingMinor,
          monthsRemaining: goal.monthsRemaining,
          requiredMonthlyMinor: goal.requiredMonthlyMinor,
          monthlyContributionMinor: goal.monthlyContributionMinor,
          deadline: goal.deadline,
        },
        context: snapshot,
      }),
      schema: aiGoalPlanSchema,
      userId,
      useCache: false,
      skipRateLimit: true,
    });

    const plan: GoalPlanDTO = {
      summary: response.data.summary,
      monthlyRequiredMinor: goal.requiredMonthlyMinor,
      feasibility: response.data.feasibility,
      milestones: response.data.milestones,
      tips: response.data.tips,
      disclaimer: ADVISOR_DISCLAIMER,
      generatedAt: new Date().toISOString(),
    };

    const updated = await goalRepository.updateById(userId, goalId, { aiPlan: plan });
    if (!updated) {
      throw new NotFoundError('Goal');
    }

    const accountMap = await this.loadAccountMap(userId);
    return mapGoal(updated, accountMap);
  }

  // ---------------------------------------------------------------------------
  // 4. What-If Simulator (Deterministic Math + Optional AI Explanation)
  // ---------------------------------------------------------------------------

  public async simulateWhatIf(
    userId: string,
    input: WhatIfSimulationInput,
  ): Promise<WhatIfResultDTO> {
    const deterministic = runWhatIfSimulation(input);

    let aiExplanation: WhatIfResultDTO['aiExplanation'] = null;
    if (input.includeAiExplanation) {
      const enabled = await aiService.isAiEnabledForUser(userId);
      const hasProvider = aiService.getConfiguredProviders().length > 0;
      if (enabled && hasProvider) {
        try {
          const { snapshot } = await buildFinancialContext(userId);
          const aiRes = await aiService.generateJSON({
            systemInstruction: buildWhatIfExplanationSystemPrompt(),
            userPrompt: buildWhatIfExplanationUserPrompt({
              input,
              deterministicMetrics: deterministic.summaryMetrics,
              context: snapshot,
            }),
            schema: aiSimulationExplanationSchema,
            userId,
            useCache: true,
            skipRateLimit: true,
          });
          aiExplanation = {
            ...aiRes.data,
            provider: aiRes.provider,
          };
        } catch (error) {
          logger.warn('What-if AI explanation unavailable; returning deterministic results', {
            error,
          });
        }
      }
    }

    return {
      scenario: input.scenario,
      currency: input.currency,
      summaryMetrics: deterministic.summaryMetrics,
      series: deterministic.series,
      aiExplanation,
      disclaimer: deterministic.disclaimer,
    };
  }

  // ---------------------------------------------------------------------------
  // 5. AI Settings & Monthly Usage Counter
  // ---------------------------------------------------------------------------

  public async getAiSettings(userId: string): Promise<AiSettingsDTO> {
    await connectToDatabase();
    return aiService.getMonthlyUsage(userId);
  }

  public async updateAiSettings(
    userId: string,
    input: UpdateAiSettingsInput,
  ): Promise<AiSettingsDTO> {
    await connectToDatabase();
    const updated = await UserModel.findOneAndUpdate(
      { _id: userId, deletedAt: null },
      { $set: { 'preferences.aiEnabled': input.aiEnabled } },
      { new: true },
    ).lean();
    if (!updated) {
      throw new NotFoundError('User');
    }
    return aiService.getMonthlyUsage(userId);
  }

  // ---------------------------------------------------------------------------
  // 6. Weekly Insights & Monthly Financial Health Report Cron
  // ---------------------------------------------------------------------------

  public async runWeeklyInsightsCron(options?: {
    sendMonthlyReport?: boolean;
  }): Promise<{
    usersProcessed: number;
    insightsUpserted: number;
    monthlyReportsSent: number;
  }> {
    await connectToDatabase();
    const users = await UserModel.find({ deletedAt: null })
      .select('_id name email preferences currency')
      .limit(200)
      .lean();

    const now = new Date();
    const isFirstWeekOfMonth = now.getUTCDate() <= 7;
    const shouldSendMonthly = options?.sendMonthlyReport ?? isFirstWeekOfMonth;
    const monthLabel = now.toLocaleString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const appUrl = getEnv().APP_URL.replace(/\/$/, '');

    let usersProcessed = 0;
    let insightsUpserted = 0;
    let monthlyReportsSent = 0;

    for (const user of users) {
      const userId = String(user._id);
      try {
        const aiAllowed = user.preferences?.aiEnabled !== false;
        const generated = await this.generateInsights(userId, {
          useAiEnrichment: aiAllowed,
          forceRefresh: false,
        });
        usersProcessed += 1;
        insightsUpserted += generated.items.length;

        const weekKey = now.toISOString().slice(0, 10);
        if (generated.items.length > 0) {
          const topInsight = generated.items[0];
          await NotificationService.notify(userId, {
            type: 'ai_insight',
            severity:
              topInsight.severity === 'critical'
                ? 'critical'
                : topInsight.severity === 'warning'
                  ? 'warning'
                  : topInsight.severity === 'positive'
                    ? 'success'
                    : 'info',
            title: `New AI insight: ${topInsight.title}`,
            body: `${generated.items.length} fresh financial insight${generated.items.length === 1 ? '' : 's'} ready in AI Advisor — ${topInsight.summary}`,
            link: ROUTES.AI_ADVISOR,
            dedupeKey: `ai-weekly-insight:${weekKey}`,
            metadata: { count: generated.items.length },
          }).catch((err) => logger.warn('Weekly AI insight notification failed', { userId, err }));
        }

        if (shouldSendMonthly) {
          const { rawMinor } = await buildFinancialContext(userId);
          const template = buildMonthlyFinancialReportTemplate({
            ownerName: user.name || 'FinFlow Member',
            monthLabel,
            healthScore: rawMinor.healthScore,
            healthBand: rawMinor.healthBand,
            formattedIncome: fmtCurrency(rawMinor.monthlyIncomeMinor, rawMinor.currency),
            formattedExpense: fmtCurrency(rawMinor.monthlyExpenseMinor, rawMinor.currency),
            formattedSavings: fmtCurrency(rawMinor.monthlySavingsMinor, rawMinor.currency),
            savingsRatePercent: rawMinor.savingsRatePercent,
            topInsights: generated.items.slice(0, 3).map((item) => item.title),
            advisorUrl: `${appUrl}${ROUTES.AI_ADVISOR}`,
          });

          try {
            const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
            const notifyRes = await NotificationService.notify(userId, {
              type: 'ai_insight',
              severity: 'info',
              title: `${monthLabel} Financial Health Report`,
              body: `Health score ${rawMinor.healthScore}/100 (${rawMinor.healthBand}) · Savings rate ${rawMinor.savingsRatePercent}%.`,
              link: ROUTES.AI_ADVISOR,
              dedupeKey: `ai-monthly-report:${monthKey}`,
              emailTemplate: template,
              metadata: { monthKey, healthScore: rawMinor.healthScore },
            });
            if (notifyRes.delivery.email === 'sent') {
              monthlyReportsSent += 1;
            }
          } catch (mailErr) {
            logger.warn('Monthly health report notification skipped', {
              error: mailErr,
            });
          }
        }
      } catch (error) {
        logger.error('Weekly AI insight cron failed for user', { error });
      }
    }

    return { usersProcessed, insightsUpserted, monthlyReportsSent };
  }
}

export const advisorService = new AdvisorService();
