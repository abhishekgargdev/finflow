import { z } from 'zod';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { EXPENSE_LIMITS } from '@/constants/expenses';
import { AiSchemaType, generateStructuredJson, stripPiiForAi } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { fromMinor, toMinor } from '@/lib/money';
import { connectToDatabase } from '@/lib/mongoose';
import { CategoryModel } from '@/modules/categories/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { IncomeModel } from '@/modules/income/model';

export const aiBudgetPlanRequestSchema = z.object({
  monthlyIncomeMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  savingsGoalPercent: z.number().int().min(0).max(80).default(20),
  prompt: z.string().trim().max(400).optional(),
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
});

export type AiBudgetPlanRequest = z.infer<typeof aiBudgetPlanRequestSchema>;

export interface AiBudgetSuggestionDTO {
  categoryId: string | null;
  label: string;
  amountMinor: number;
  alertThreshold: number;
  avgSpendMinor: number;
  existingBudgetId: string | null;
  existingAmountMinor: number | null;
  action: 'create' | 'update';
  reason: string;
}

export interface AiBudgetPlanResponseDTO {
  source: 'ai' | 'smart_rules';
  provider?: string;
  model?: string;
  summary: string;
  currency: CurrencyCode;
  monthlyIncomeMinor: number;
  targetSavingsPercent: number;
  estimatedSavingsMinor: number;
  suggestions: AiBudgetSuggestionDTO[];
}

export interface BudgetPlanInputCategory {
  id: string;
  name: string;
  avgMonthlySpendMinor: number;
  existingBudgetId: string | null;
  existingAmountMinor: number | null;
}

function roundBudgetMinor(minor: number, currency: CurrencyCode): number {
  const unit = currency === 'JPY' ? 100 : 10_000; // ₹100 / $100 clean increments
  if (minor <= 0) return unit;
  const rounded = Math.round(minor / unit) * unit;
  return Math.max(currency === 'JPY' ? 100 : 100, rounded);
}

/**
 * Deterministic fallback budget planner using historical 3-month spending averages
 * and the user's target savings percentage (default 20%, i.e., 80% spendable cap).
 */
export function buildDeterministicBudgetPlan(params: {
  currency: CurrencyCode;
  monthlyIncomeMinor: number;
  savingsGoalPercent: number;
  categories: readonly BudgetPlanInputCategory[];
  overallExistingBudgetId: string | null;
  overallExistingAmountMinor: number | null;
}): AiBudgetPlanResponseDTO {
  const { currency, monthlyIncomeMinor, categories } = params;
  const targetSavingsPercent = Math.min(80, Math.max(0, Math.trunc(params.savingsGoalPercent)));
  const totalAvgSpendMinor = categories.reduce(
    (sum, c) => sum + Math.max(0, c.avgMonthlySpendMinor),
    0,
  );

  // Spendable pool derived from income minus savings goal, or fallback to historical spend
  const spendableCapMinor =
    monthlyIncomeMinor > 0
      ? Math.max(0, Math.round(monthlyIncomeMinor * ((100 - targetSavingsPercent) / 100)))
      : totalAvgSpendMinor;

  const overallCapMinor = spendableCapMinor > 0 ? roundBudgetMinor(spendableCapMinor, currency) : 0;

  const suggestions: AiBudgetSuggestionDTO[] = [];

  if (overallCapMinor > 0) {
    suggestions.push({
      categoryId: null,
      label: 'Overall Monthly Budget',
      amountMinor: overallCapMinor,
      alertThreshold: EXPENSE_LIMITS.DEFAULT_BUDGET_ALERT_THRESHOLD,
      avgSpendMinor: totalAvgSpendMinor,
      existingBudgetId: params.overallExistingBudgetId,
      existingAmountMinor: params.overallExistingAmountMinor,
      action: params.overallExistingBudgetId ? 'update' : 'create',
      reason:
        monthlyIncomeMinor > 0
          ? `Targets saving ${targetSavingsPercent}% of your monthly income.`
          : 'Based on your 3-month average total spending.',
    });
  }

  const ranked = [...categories].sort((a, b) => b.avgMonthlySpendMinor - a.avgMonthlySpendMinor);
  const scaleFactor =
    monthlyIncomeMinor > 0 && totalAvgSpendMinor > spendableCapMinor && totalAvgSpendMinor > 0
      ? spendableCapMinor / totalAvgSpendMinor
      : 1;

  const topWithSpend = ranked.filter((c) => c.avgMonthlySpendMinor > 0).slice(0, 10);

  if (topWithSpend.length > 0) {
    for (const cat of topWithSpend) {
      const scaled = Math.round(cat.avgMonthlySpendMinor * scaleFactor);
      const amountMinor = roundBudgetMinor(scaled, currency);
      suggestions.push({
        categoryId: cat.id,
        label: cat.name,
        amountMinor,
        alertThreshold: EXPENSE_LIMITS.DEFAULT_BUDGET_ALERT_THRESHOLD,
        avgSpendMinor: cat.avgMonthlySpendMinor,
        existingBudgetId: cat.existingBudgetId,
        existingAmountMinor: cat.existingAmountMinor,
        action: cat.existingBudgetId ? 'update' : 'create',
        reason:
          scaleFactor < 0.99
            ? `Trimmed from your 3-month avg to hit your ${targetSavingsPercent}% savings target.`
            : 'Aligned with your 3-month average spend for this category.',
      });
    }
  } else if (spendableCapMinor > 0) {
    // New workspace with income set but no expense history yet: distribute evenly across top categories
    const starterCats = ranked.slice(0, 6);
    if (starterCats.length > 0) {
      const perCat = roundBudgetMinor(Math.floor(spendableCapMinor / starterCats.length), currency);
      for (const cat of starterCats) {
        suggestions.push({
          categoryId: cat.id,
          label: cat.name,
          amountMinor: perCat,
          alertThreshold: EXPENSE_LIMITS.DEFAULT_BUDGET_ALERT_THRESHOLD,
          avgSpendMinor: 0,
          existingBudgetId: cat.existingBudgetId,
          existingAmountMinor: cat.existingAmountMinor,
          action: cat.existingBudgetId ? 'update' : 'create',
          reason: 'Starter allocation derived from your spendable monthly budget.',
        });
      }
    }
  }

  const estimatedSavingsMinor = Math.max(0, monthlyIncomeMinor - overallCapMinor);

  return {
    source: 'smart_rules',
    summary:
      monthlyIncomeMinor > 0
        ? `Generated ${suggestions.length} monthly budget targets aimed at saving ${targetSavingsPercent}% of your income.`
        : `Generated ${suggestions.length} monthly budget targets from your 3-month spending history.`,
    currency,
    monthlyIncomeMinor,
    targetSavingsPercent,
    estimatedSavingsMinor,
    suggestions,
  };
}

/**
 * Generates personalized monthly budget suggestions from 3 months of actual user
 * income and expense history via FinFlow's AI service, with deterministic fallback.
 */
export async function generateAiBudgetPlan(
  userId: string,
  input: AiBudgetPlanRequest,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): Promise<AiBudgetPlanResponseDTO> {
  await connectToDatabase();

  const lookbackStart = new Date();
  lookbackStart.setUTCMonth(lookbackStart.getUTCMonth() - 3);
  lookbackStart.setUTCDate(1);
  lookbackStart.setUTCHours(0, 0, 0, 0);

  const [categories, existingBudgets, expenseAgg, incomeAgg] = await Promise.all([
    CategoryModel.find({ userId, type: 'expense', isArchived: false, deletedAt: null })
      .sort({ sortOrder: 1, name: 1 })
      .lean()
      .exec(),
    BudgetModel.find({ userId, period: 'monthly', deletedAt: null }).lean().exec(),
    ExpenseModel.aggregate<{ _id: string; totalMinor: number }>([
      {
        $match: {
          userId,
          deletedAt: null,
          date: { $gte: lookbackStart },
        },
      },
      {
        $group: {
          _id: '$categoryId',
          totalMinor: { $sum: '$amount' },
        },
      },
    ]).exec(),
    IncomeModel.aggregate<{ _id: null; totalMinor: number }>([
      {
        $match: {
          userId,
          deletedAt: null,
          status: 'received',
          date: { $gte: lookbackStart },
        },
      },
      {
        $group: {
          _id: null,
          totalMinor: { $sum: '$amount' },
        },
      },
    ]).exec(),
  ]);

  const spendByCat = new Map(
    expenseAgg.map((r) => [String(r._id), Math.round((r.totalMinor ?? 0) / 3)]),
  );
  const existingByCat = new Map(existingBudgets.map((b) => [b.categoryId ?? '__overall__', b]));

  const derivedIncomeMinor =
    input.monthlyIncomeMinor !== null && input.monthlyIncomeMinor !== undefined
      ? Math.trunc(input.monthlyIncomeMinor)
      : Math.round((incomeAgg[0]?.totalMinor ?? 0) / 3);

  const catInputs: BudgetPlanInputCategory[] = categories.map((cat) => {
    const id = String(cat._id);
    const existing = existingByCat.get(id);
    return {
      id,
      name: cat.name,
      avgMonthlySpendMinor: spendByCat.get(id) ?? 0,
      existingBudgetId: existing ? String(existing._id) : null,
      existingAmountMinor: existing ? Math.trunc(existing.amount) : null,
    };
  });

  const overallExisting = existingByCat.get('__overall__') ?? null;

  const fallback = buildDeterministicBudgetPlan({
    currency,
    monthlyIncomeMinor: derivedIncomeMinor,
    savingsGoalPercent: input.savingsGoalPercent,
    categories: catInputs,
    overallExistingBudgetId: overallExisting ? String(overallExisting._id) : null,
    overallExistingAmountMinor: overallExisting ? Math.trunc(overallExisting.amount) : null,
  });

  if (categories.length === 0) {
    return fallback;
  }

  const catByName = new Map(catInputs.map((c) => [c.name.trim().toLowerCase(), c]));
  const catById = new Map(catInputs.map((c) => [c.id, c]));

  const catalogLines = catInputs
    .slice(0, 25)
    .map(
      (c) =>
        `- id:${c.id} | name:${c.name} | avg3m:${fromMinor(c.avgMonthlySpendMinor, currency)} ${currency} | existingBudget:${c.existingAmountMinor !== null ? fromMinor(c.existingAmountMinor, currency) : 'none'}`,
    )
    .join('\n');

  const safePrompt = input.prompt ? stripPiiForAi(input.prompt) : '';
  const systemInstruction = [
    'You are FinFlow AI Budget Planner.',
    'Propose realistic monthly spending budgets in MAJOR currency units based strictly on the user categories, 3-month average spend, monthly income, and target savings percentage.',
    'Include an overall cap (categoryId = "OVERALL") plus up to 10 key category budgets.',
    'Each alertThreshold must be an integer between 50 and 99 (typically 75-85).',
    'Return ONLY valid JSON matching the schema.',
  ].join('\n');

  const userPrompt = [
    `Currency: ${currency}`,
    `Monthly Income: ${fromMinor(derivedIncomeMinor, currency)} ${currency}`,
    `Target Savings: ${input.savingsGoalPercent}%`,
    safePrompt ? `User Goal: ${safePrompt}` : 'User Goal: Balanced sustainable monthly budget.',
    'Expense Categories:',
    catalogLines,
  ].join('\n');

  try {
    const aiRes = await generateStructuredJson({
      userId,
      systemInstruction,
      userPrompt,
      geminiSchema: {
        type: AiSchemaType.OBJECT,
        properties: {
          summary: { type: AiSchemaType.STRING },
          overallBudgetMajor: { type: AiSchemaType.NUMBER },
          items: {
            type: AiSchemaType.ARRAY,
            items: {
              type: AiSchemaType.OBJECT,
              properties: {
                categoryId: { type: AiSchemaType.STRING },
                categoryName: { type: AiSchemaType.STRING },
                amountMajor: { type: AiSchemaType.NUMBER },
                alertThreshold: { type: AiSchemaType.NUMBER },
                reason: { type: AiSchemaType.STRING },
              },
              required: ['categoryName', 'amountMajor'],
            },
          },
        },
        required: ['summary', 'items'],
      },
    });

    const parsed = JSON.parse(aiRes.text) as {
      summary?: unknown;
      overallBudgetMajor?: unknown;
      items?: Array<{
        categoryId?: unknown;
        categoryName?: unknown;
        amountMajor?: unknown;
        alertThreshold?: unknown;
        reason?: unknown;
      }>;
    };

    const items = Array.isArray(parsed.items) ? parsed.items : [];
    const seen = new Set<string>();
    const suggestions: AiBudgetSuggestionDTO[] = [];

    const overallMajor = Number(parsed.overallBudgetMajor);
    if (Number.isFinite(overallMajor) && overallMajor > 0) {
      const totalAvg = catInputs.reduce((s, c) => s + c.avgMonthlySpendMinor, 0);
      suggestions.push({
        categoryId: null,
        label: 'Overall Monthly Budget',
        amountMinor: toMinor(overallMajor, currency),
        alertThreshold: EXPENSE_LIMITS.DEFAULT_BUDGET_ALERT_THRESHOLD,
        avgSpendMinor: totalAvg,
        existingBudgetId: overallExisting ? String(overallExisting._id) : null,
        existingAmountMinor: overallExisting ? Math.trunc(overallExisting.amount) : null,
        action: overallExisting ? 'update' : 'create',
        reason: `Overall monthly spending cap aligned with ${input.savingsGoalPercent}% savings goal.`,
      });
      seen.add('__overall__');
    }

    for (const raw of items) {
      const amountMajor = Number(raw.amountMajor);
      if (!Number.isFinite(amountMajor) || amountMajor <= 0) continue;

      const rawId = typeof raw.categoryId === 'string' ? raw.categoryId.trim() : '';
      const rawName = typeof raw.categoryName === 'string' ? raw.categoryName.trim() : '';

      if (rawId.toUpperCase() === 'OVERALL' || rawName.toLowerCase() === 'overall') {
        if (!seen.has('__overall__')) {
          const totalAvg = catInputs.reduce((s, c) => s + c.avgMonthlySpendMinor, 0);
          suggestions.push({
            categoryId: null,
            label: 'Overall Monthly Budget',
            amountMinor: toMinor(amountMajor, currency),
            alertThreshold: clampThreshold(raw.alertThreshold),
            avgSpendMinor: totalAvg,
            existingBudgetId: overallExisting ? String(overallExisting._id) : null,
            existingAmountMinor: overallExisting ? Math.trunc(overallExisting.amount) : null,
            action: overallExisting ? 'update' : 'create',
            reason:
              typeof raw.reason === 'string' && raw.reason.trim()
                ? raw.reason.trim().slice(0, 180)
                : 'Overall monthly spending target.',
          });
          seen.add('__overall__');
        }
        continue;
      }

      const matched = catById.get(rawId) ?? catByName.get(rawName.toLowerCase());
      if (!matched || seen.has(matched.id)) continue;
      seen.add(matched.id);

      suggestions.push({
        categoryId: matched.id,
        label: matched.name,
        amountMinor: toMinor(amountMajor, currency),
        alertThreshold: clampThreshold(raw.alertThreshold),
        avgSpendMinor: matched.avgMonthlySpendMinor,
        existingBudgetId: matched.existingBudgetId,
        existingAmountMinor: matched.existingAmountMinor,
        action: matched.existingBudgetId ? 'update' : 'create',
        reason:
          typeof raw.reason === 'string' && raw.reason.trim()
            ? raw.reason.trim().slice(0, 180)
            : 'Recommended by AI Budget Planner.',
      });
    }

    if (suggestions.length === 0) {
      return fallback;
    }

    const overallSuggestion = suggestions.find((s) => s.categoryId === null);
    const sumCatMinor = suggestions
      .filter((s) => s.categoryId !== null)
      .reduce((sum, s) => sum + s.amountMinor, 0);
    const estimatedSpendMinor = overallSuggestion?.amountMinor ?? sumCatMinor;

    return {
      source: 'ai',
      provider: aiRes.provider,
      model: aiRes.model,
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 320)
          : fallback.summary,
      currency,
      monthlyIncomeMinor: derivedIncomeMinor,
      targetSavingsPercent: input.savingsGoalPercent,
      estimatedSavingsMinor: Math.max(0, derivedIncomeMinor - estimatedSpendMinor),
      suggestions,
    };
  } catch (error) {
    logger.warn('AI budget planner unavailable; falling back to smart rules', { error });
    return fallback;
  }
}

function clampThreshold(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return EXPENSE_LIMITS.DEFAULT_BUDGET_ALERT_THRESHOLD;
  return Math.min(99, Math.max(50, Math.round(num)));
}
