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
