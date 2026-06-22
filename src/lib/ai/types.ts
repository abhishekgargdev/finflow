import type { Schema } from '@google/genai';
import type { ZodType } from 'zod';
import type { AiProviderName } from '@/constants/advisor';

export type { AiProviderName };

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiGenerateRequest {
  systemInstruction: string;
  userPrompt: string;
  history?: readonly AiChatMessage[];
  /** Optional user scope for opt-out enforcement, rate limiting, and monthly usage tracking. */
  userId?: string;
  /** Optional deterministic context seed for response caching. */
  cacheContext?: string;
  /** Set false to bypass response cache (e.g. fresh regeneration). */
  useCache?: boolean;
  /** Override rate limit enforcement when the route already enforced AI_STRICT. */
  skipRateLimit?: boolean;
  /** Skip checking User.preferences.aiEnabled (used for internal tests). */
  skipOptOutCheck?: boolean;
}

export interface AiGenerateResponse {
  text: string;
  provider: AiProviderName;
  model: string;
  cached?: boolean;
}

export interface AiStreamChunk {
  delta: string;
  provider: AiProviderName;
  model: string;
  done?: boolean;
}

export interface AiJsonRequest<T> extends AiGenerateRequest {
  schema: ZodType<T>;
  /** Optional Gemini native responseSchema for stricter JSON generation. */
  geminiSchema?: Schema;
}

export interface AiJsonResponse<T> {
  data: T;
  rawText: string;
  provider: AiProviderName;
  model: string;
  cached?: boolean;
}

export interface AiUsageSnapshot {
  month: string;
  used: number;
  limit: number;
  aiEnabled: boolean;
  configuredProviders: AiProviderName[];
}

export interface AIProvider {
  readonly name: AiProviderName;
  readonly defaultModel: string;
  isConfigured(): boolean;
  generate(request: AiGenerateRequest): Promise<AiGenerateResponse>;
  stream(request: AiGenerateRequest): AsyncGenerator<AiStreamChunk, void, unknown>;
  generateJSON<T>(request: AiJsonRequest<T>): Promise<AiJsonResponse<T>>;
}

/** Backwards-compatible request shape for existing callers of generateStructuredJson. */
export interface StructuredJsonRequest {
  systemInstruction: string;
  userPrompt: string;
  geminiSchema?: Schema;
  userId?: string;
  useCache?: boolean;
}

/** Backwards-compatible response shape for existing callers of generateStructuredJson. */
export interface StructuredJsonResponse {
  text: string;
  provider: AiProviderName;
  model: string;
  cached?: boolean;
}
