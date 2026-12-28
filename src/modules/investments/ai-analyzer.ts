import { z } from 'zod';
import { INVESTMENT_DISCLAIMER } from '@/constants/investments';
import { AiSchemaType, generateStructuredJson, stripPiiForAi } from '@/lib/ai';
import { formatMoney } from '@/lib/money';
import type {
  HoldingAiAnalysisDTO,
  HoldingDTO,
  MarketNewsItemDTO,
} from '@/modules/investments/schema';

const aiAnalysisPayloadSchema = z.object({
  summary: z.string().min(10).max(600),
  reasons: z.array(z.string().min(3).max(240)).min(1).max(5),
  risks: z.array(z.string().min(3).max(240)).min(1).max(5),
  whatToWatch: z.array(z.string().min(3).max(240)).min(1).max(5),
});

/**
 * Explains a holding's recent price move using strictly real portfolio/market figures
 * and recent news headlines through FinFlow's provider-agnostic AI chain.
 * Strips PII before sending context and always returns the mandatory educational disclaimer.
 */
export async function analyzeHoldingMove(params: {
  holding: HoldingDTO;
  headlines: MarketNewsItemDTO[];
}): Promise<HoldingAiAnalysisDTO> {
  const { holding, headlines } = params;

  const formattedCurrentPrice = formatMoney(holding.currentPriceMinor, {
    currency: holding.currency,
  });
  const formattedAvgBuy = formatMoney(holding.avgBuyPriceMinor, { currency: holding.currency });
  const formattedInvested = formatMoney(holding.investedMinor, { currency: holding.currency });
  const formattedCurrentValue = formatMoney(holding.currentValueMinor, {
    currency: holding.currency,
  });
  const formattedPnl = formatMoney(holding.unrealizedPnlMinor, { currency: holding.currency });

  const cleanHeadlines = headlines.slice(0, 6).map((h) => ({
    title: stripPiiForAi(h.title),
    source: stripPiiForAi(h.source),
    sentiment: h.sentiment,
    publishedAt: h.publishedAt.slice(0, 10),
  }));

  const factualContext = {
    symbol: holding.symbol,
    name: stripPiiForAi(holding.name),
    assetType: holding.assetType,
    exchange: holding.exchange,
    currency: holding.currency,
    currentPrice: formattedCurrentPrice,
    avgBuyPrice: formattedAvgBuy,
    dayChangePercent: holding.dayChangePercent,
    invested: formattedInvested,
    currentValue: formattedCurrentValue,
    unrealizedPnl: formattedPnl,
    unrealizedPnlPercent: holding.unrealizedPnlPercent,
    xirrPercent: holding.xirrPercent,
    isStalePrice: holding.isStalePrice,
    priceProvider: holding.priceProvider,
    headlines: cleanHeadlines,
  };

  const systemInstruction = [
    'You are an objective financial educator inside FinFlow.',
    'Explain the recent move and position status of the user holding in plain, calm English.',
    'STRICT RULES:',
    '1. NEVER invent or hallucinate prices, revenue figures, PE ratios, or percentages that are not present in the provided JSON context.',
    '2. Cite only the supplied numbers and headlines. If no headlines are supplied, explain the move using the supplied price metrics and general asset-class dynamics without fabricating news.',
    '3. Do NOT give buy, sell, or hold recommendations. Keep guidance purely educational.',
    '4. Return valid JSON matching the exact schema: { summary, reasons, risks, whatToWatch }.',
  ].join('\n');

  const userPrompt = `Analyze this holding snapshot and recent headlines:\n${JSON.stringify(factualContext, null, 2)}`;

  const aiResult = await generateStructuredJson({
    systemInstruction,
    userPrompt,
    geminiSchema: {
      type: AiSchemaType.OBJECT,
      properties: {
        summary: { type: AiSchemaType.STRING },
        reasons: {
          type: AiSchemaType.ARRAY,
          items: { type: AiSchemaType.STRING },
        },
        risks: {
          type: AiSchemaType.ARRAY,
          items: { type: AiSchemaType.STRING },
        },
        whatToWatch: {
          type: AiSchemaType.ARRAY,
          items: { type: AiSchemaType.STRING },
        },
      },
      required: ['summary', 'reasons', 'risks', 'whatToWatch'],
    },
  });

  const parsedJson: unknown = JSON.parse(aiResult.text);
  const validated = aiAnalysisPayloadSchema.parse(parsedJson);

  return {
    holdingId: holding.id,
    symbol: holding.symbol,
    name: holding.name,
    summary: validated.summary,
    reasons: validated.reasons,
    risks: validated.risks,
    whatToWatch: validated.whatToWatch,
    headlinesUsed: cleanHeadlines.map((h) => ({
      title: h.title,
      source: h.source,
      sentiment: h.sentiment,
    })),
    provider: aiResult.provider,
    model: aiResult.model,
    generatedAt: new Date().toISOString(),
    disclaimer: INVESTMENT_DISCLAIMER,
  };
}

const portfolioAuditLlmSchema = z.object({
  healthScore: z.number().min(0).max(100),
  diversificationRating: z.enum(['Well Diversified', 'Moderately Diversified', 'Concentrated']),
  portfolioSummary: z.string().min(10).max(600),
  topActionables: z.array(z.string().min(5).max(200)).min(1).max(5),
  holdingsReview: z
    .array(
      z.object({
        symbol: z.string().min(1),
        status: z.enum(['Healthy', 'Monitor', 'Review']),
        note: z.string().min(3).max(200),
      }),
    )
    .max(50),
});

export interface PortfolioAuditResultDTO {
  source: 'ai' | 'deterministic';
  provider?: string;
  model?: string;
  healthScore: number;
  diversificationRating: 'Well Diversified' | 'Moderately Diversified' | 'Concentrated';
  portfolioSummary: string;
  topActionables: string[];
  holdingsReview: Array<{
    symbol: string;
    name: string;
    assetType: string;
    currentValueMinor: number;
    unrealizedPnlPercent: number;
    status: 'Healthy' | 'Monitor' | 'Review';
    note: string;
  }>;
  generatedAt: string;
  disclaimer: string;
}

/**
 * Pure deterministic portfolio audit fallback (also used as baseline scoring).
 */
export function buildDeterministicPortfolioAudit(
  holdings: readonly HoldingDTO[],
): PortfolioAuditResultDTO {
  const totalValue = holdings.reduce((s, h) => s + Math.max(0, h.currentValueMinor), 0);
  const byType = new Map<string, number>();
  for (const h of holdings) {
    byType.set(h.assetType, (byType.get(h.assetType) ?? 0) + Math.max(0, h.currentValueMinor));
  }

  const distinctTypes = byType.size;
  const maxShare =
    totalValue > 0
      ? Math.max(...Array.from(byType.values()).map((v) => (v / totalValue) * 100))
      : 100;

  let score = 50;
  if (distinctTypes >= 4) score += 25;
  else if (distinctTypes >= 2) score += 12;
  if (maxShare <= 45) score += 20;
  else if (maxShare <= 70) score += 10;
  else score -= 10;
  const negativeCount = holdings.filter((h) => h.unrealizedPnlPercent < -10).length;
  score -= Math.min(20, negativeCount * 5);
  const healthScore = Math.max(10, Math.min(100, Math.round(score)));

  const diversificationRating: PortfolioAuditResultDTO['diversificationRating'] =
    distinctTypes >= 4 && maxShare <= 50
      ? 'Well Diversified'
      : distinctTypes >= 2 && maxShare <= 75
        ? 'Moderately Diversified'
        : 'Concentrated';

  const topActionables: string[] = [];
  if (maxShare > 65 && totalValue > 0) {
    const dominant =
      Array.from(byType.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'one asset class';
    topActionables.push(
      `Your largest asset class (${dominant}) accounts for ${maxShare.toFixed(1)}% of portfolio value — review concentration periodically.`,
    );
  }
  if (distinctTypes < 3) {
    topActionables.push(
      'Consider evaluating whether additional uncorrelated asset classes fit your risk horizon.',
    );
  }
  if (negativeCount > 0) {
    topActionables.push(
      `${negativeCount} holding${negativeCount === 1 ? ' is' : 's are'} down more than 10% unrealized — verify your original thesis and time horizon.`,
    );
  }
  if (topActionables.length === 0) {
    topActionables.push(
      'Maintain regular portfolio rebalancing and track upcoming fixed-tenure maturities.',
    );
  }

  return {
    source: 'deterministic',
    healthScore,
    diversificationRating,
    portfolioSummary: `Portfolio spans ${holdings.length} holding${holdings.length === 1 ? '' : 's'} across ${distinctTypes} asset class${distinctTypes === 1 ? '' : 'es'}. Largest class concentration is ${maxShare.toFixed(1)}%.`,
    topActionables,
    holdingsReview: holdings.map((h) => {
      const share = totalValue > 0 ? (Math.max(0, h.currentValueMinor) / totalValue) * 100 : 0;
      const status: 'Healthy' | 'Monitor' | 'Review' =
        h.unrealizedPnlPercent <= -15
          ? 'Review'
          : h.unrealizedPnlPercent < 0 || share > 40
            ? 'Monitor'
            : 'Healthy';
      const note =
        status === 'Review'
          ? `Unrealized return ${h.unrealizedPnlPercent.toFixed(1)}% — review position thesis.`
          : status === 'Monitor'
            ? `Weight ${share.toFixed(1)}% · return ${h.unrealizedPnlPercent.toFixed(1)}%.`
            : `Performing steadily (${h.unrealizedPnlPercent >= 0 ? '+' : ''}${h.unrealizedPnlPercent.toFixed(1)}%).`;
      return {
        symbol: h.symbol,
        name: h.name,
        assetType: h.assetType,
        currentValueMinor: h.currentValueMinor,
        unrealizedPnlPercent: h.unrealizedPnlPercent,
        status,
        note,
      };
    }),
    generatedAt: new Date().toISOString(),
    disclaimer: INVESTMENT_DISCLAIMER,
  };
}

/**
 * Runs a full portfolio-level AI audit using strictly factual holdings data.
 * Gracefully falls back to deterministic scoring if AI providers are unavailable.
 */
export async function analyzePortfolioAudit(
  holdings: readonly HoldingDTO[],
  userId?: string,
): Promise<PortfolioAuditResultDTO> {
  const baseline = buildDeterministicPortfolioAudit(holdings);
  if (holdings.length === 0) return baseline;

  try {
    const context = holdings.slice(0, 35).map((h) => ({
      symbol: h.symbol,
      name: stripPiiForAi(h.name),
      assetType: h.assetType,
      invested: formatMoney(h.investedMinor, { currency: h.currency }),
      currentValue: formatMoney(h.currentValueMinor, { currency: h.currency }),
      pnlPercent: h.unrealizedPnlPercent,
      maturityDate: h.fixedReturn?.maturityDate?.slice(0, 10) ?? null,
    }));

    const aiRes = await generateStructuredJson({
      userId,
      systemInstruction: [
        'You are FinFlow Portfolio Educator. Evaluate the portfolio snapshot factually.',
        'NEVER fabricate market prices, news, or give buy/sell financial advice.',
        'Provide an educational healthScore (0-100), diversificationRating, concise portfolioSummary, 2-5 topActionables, and per-holding status (Healthy|Monitor|Review) + short note.',
        'Return valid JSON matching: { healthScore, diversificationRating, portfolioSummary, topActionables, holdingsReview }.',
      ].join('\n'),
      userPrompt: `Audit this portfolio:\n${JSON.stringify(context)}`,
    });

    const parsedJson: unknown = JSON.parse(aiRes.text);
    const validated = portfolioAuditLlmSchema.parse(parsedJson);
    const reviewBySym = new Map(validated.holdingsReview.map((r) => [r.symbol.toUpperCase(), r]));

    return {
      source: 'ai',
      provider: aiRes.provider,
      model: aiRes.model,
      healthScore: Math.round(validated.healthScore),
      diversificationRating: validated.diversificationRating,
      portfolioSummary: validated.portfolioSummary,
      topActionables: validated.topActionables,
      holdingsReview: baseline.holdingsReview.map((base) => {
        const aiItem = reviewBySym.get(base.symbol.toUpperCase());
        return aiItem ? { ...base, status: aiItem.status, note: aiItem.note } : base;
      }),
      generatedAt: new Date().toISOString(),
      disclaimer: INVESTMENT_DISCLAIMER,
    };
  } catch {
    return baseline;
  }
}
