import { Type } from '@google/genai';
import { z } from 'zod';
import { aiService } from './service';
import type { StructuredJsonRequest, StructuredJsonResponse } from './types';

export { extractJsonString, sanitizeJsonForAi, sanitizeMessagesForAi, stripPiiForAi } from './pii';
export { GeminiProvider } from './providers/gemini';
export { GrokProvider, NvidiaProvider } from './providers/openai-compat';
export { AiService, aiService } from './service';
export type {
  AiChatMessage,
  AiGenerateRequest,
  AiGenerateResponse,
  AiJsonRequest,
  AiJsonResponse,
  AIProvider,
  AiProviderName,
  AiStreamChunk,
  AiUsageSnapshot,
  StructuredJsonRequest,
  StructuredJsonResponse,
} from './types';

const anyJsonObjectSchema = z.record(z.string(), z.unknown());

/**
 * Backwards-compatible structured JSON helper used by Expenses Smart Add,
 * Dashboard Advisor, and Investments AI Analyzer.
 * Routes all requests through the unified provider-agnostic AiService.
 */
export async function generateStructuredJson(
  request: StructuredJsonRequest,
): Promise<StructuredJsonResponse> {
  const result = await aiService.generateJSON({
    systemInstruction: request.systemInstruction,
    userPrompt: request.userPrompt,
    geminiSchema: request.geminiSchema,
    schema: anyJsonObjectSchema,
    userId: request.userId,
    useCache: request.useCache ?? false,
    skipRateLimit: true,
  });

  return {
    text: JSON.stringify(result.data),
    provider: result.provider,
    model: result.model,
    cached: result.cached,
  };
}

export { Type as AiSchemaType };
