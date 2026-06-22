import { GoogleGenAI, ThinkingLevel, type Content } from '@google/genai';
import { getGeminiApiKeys } from '@/config/env';
import { AI_PROVIDER_MODELS, AI_SERVICE_LIMITS } from '@/constants/advisor';
import { CACHE_KEYS } from '@/constants/cache';
import { logger } from '@/lib/logger';
import { getRedisClient } from '@/lib/redis';
import { extractJsonString } from '../pii';
import type {
  AiGenerateRequest,
  AiGenerateResponse,
  AiJsonRequest,
  AiJsonResponse,
  AIProvider,
  AiStreamChunk,
} from '../types';

let fallbackCursor = 0;
const localCooldowns = new Map<number, number>();

function isQuotaOrRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as { status?: number; code?: number | string; message?: string };
  if (record.status === 429 || record.code === 429) return true;
  const msg = String(record.message ?? '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('resource_exhausted')
  );
}

async function getNextStartIndex(keyCount: number): Promise<number> {
  if (keyCount <= 1) return 0;
  const redis = getRedisClient();
  if (redis) {
    try {
      const seq = await redis.incr(CACHE_KEYS.AI_GEMINI_CURSOR());
      return (seq - 1) % keyCount;
    } catch (error) {
      logger.warn('Redis Gemini cursor unavailable; falling back to local cursor', { error });
    }
  }
  const start = fallbackCursor % keyCount;
  fallbackCursor = (fallbackCursor + 1) % keyCount;
  return start;
}

async function isKeyCoolingDown(index: number): Promise<boolean> {
  const localUntil = localCooldowns.get(index);
  if (localUntil && localUntil > Date.now()) {
    return true;
  }
  if (localUntil) {
    localCooldowns.delete(index);
  }

  const redis = getRedisClient();
  if (!redis) return false;
  try {
    const flag = await redis.get<string>(CACHE_KEYS.AI_GEMINI_COOLDOWN(index));
    return Boolean(flag);
  } catch {
    return false;
  }
}

async function markKeyCooldown(index: number): Promise<void> {
  const ttl = AI_SERVICE_LIMITS.GEMINI_COOLDOWN_SECONDS;
  localCooldowns.set(index, Date.now() + ttl * 1000);
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.set(CACHE_KEYS.AI_GEMINI_COOLDOWN(index), '1', { ex: ttl });
  } catch (error) {
    logger.warn('Failed to persist Gemini key cooldown in Redis', { keyIndex: index, error });
  }
}

function buildContents(request: AiGenerateRequest): Content[] {
  const contents: Content[] = [];
  if (request.history) {
    for (const msg of request.history) {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      });
    }
  }
  contents.push({
    role: 'user',
    parts: [{ text: request.userPrompt }],
  });
  return contents;
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Google Gemini provider supporting up to 6 rotating API keys backed by Upstash Redis
 * round-robin cursor state and per-key cooldown windows on 429/quota failures.
 */
export class GeminiProvider implements AIProvider {
  public readonly name = 'gemini' as const;
  public readonly defaultModel = AI_PROVIDER_MODELS.gemini;

  public isConfigured(): boolean {
    return getGeminiApiKeys().length > 0;
  }

  private async getAttemptOrder(): Promise<Array<{ index: number; apiKey: string }>> {
    const keys = getGeminiApiKeys().slice(0, AI_SERVICE_LIMITS.MAX_GEMINI_KEYS);
    if (keys.length === 0) return [];

    const start = await getNextStartIndex(keys.length);
    const rotated: Array<{ index: number; apiKey: string }> = [];
    for (let offset = 0; offset < keys.length; offset += 1) {
      const idx = (start + offset) % keys.length;
      rotated.push({ index: idx, apiKey: keys[idx] });
    }

    const healthy: Array<{ index: number; apiKey: string }> = [];
    const cooling: Array<{ index: number; apiKey: string }> = [];
    for (const entry of rotated) {
      if (await isKeyCoolingDown(entry.index)) {
        cooling.push(entry);
      } else {
        healthy.push(entry);
      }
    }

    // Prefer non-cooling keys; only skip all if none are healthy.
    return healthy.length > 0 ? healthy : [];
  }

  public async generate(request: AiGenerateRequest): Promise<AiGenerateResponse> {
    const order = await this.getAttemptOrder();
    if (order.length === 0) {
      throw new Error('No healthy Gemini API keys available');
    }

    let lastError: unknown = null;
    for (const { index, apiKey } of order) {
      try {
        const ai = createGeminiClient(apiKey);
        const response = await ai.models.generateContent({
          model: this.defaultModel,
          contents: buildContents(request),
          config: {
            systemInstruction: request.systemInstruction,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        });

        const text = response.text?.trim();
        if (!text) {
          throw new Error('Empty response from Gemini');
        }

        return {
          text,
          provider: this.name,
          model: this.defaultModel,
        };
      } catch (error) {
        lastError = error;
        if (isQuotaOrRateLimitError(error)) {
          await markKeyCooldown(index);
        }
        logger.warn('Gemini key attempt failed; rotating to next key', {
          provider: this.name,
          keyIndex: index,
          quotaError: isQuotaOrRateLimitError(error),
        });
      }
    }

    throw lastError instanceof Error ? lastError : new Error('All Gemini keys failed');
  }

  public async *stream(
    request: AiGenerateRequest,
  ): AsyncGenerator<AiStreamChunk, void, unknown> {
    const order = await this.getAttemptOrder();
    if (order.length === 0) {
      throw new Error('No healthy Gemini API keys available');
    }

    let lastError: unknown = null;
    for (const { index, apiKey } of order) {
      let emittedAny = false;
      try {
        const ai = createGeminiClient(apiKey);
        const streamResult = await ai.models.generateContentStream({
          model: this.defaultModel,
          contents: buildContents(request),
          config: {
            systemInstruction: request.systemInstruction,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        });

        for await (const chunk of streamResult) {
          const delta = chunk.text ?? '';
          if (delta.length > 0) {
            emittedAny = true;
            yield {
              delta,
              provider: this.name,
              model: this.defaultModel,
              done: false,
            };
          }
        }

        if (!emittedAny) {
          throw new Error('Empty stream from Gemini');
        }

        yield {
          delta: '',
          provider: this.name,
          model: this.defaultModel,
          done: true,
        };
        return;
      } catch (error) {
        lastError = error;
        if (isQuotaOrRateLimitError(error)) {
          await markKeyCooldown(index);
        }
        logger.warn('Gemini streaming attempt failed', {
          provider: this.name,
          keyIndex: index,
          emittedAny,
          quotaError: isQuotaOrRateLimitError(error),
        });
        if (emittedAny) {
          throw error;
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error('All Gemini keys failed for streaming');
  }

  public async generateJSON<T>(request: AiJsonRequest<T>): Promise<AiJsonResponse<T>> {
    const order = await this.getAttemptOrder();
    if (order.length === 0) {
      throw new Error('No healthy Gemini API keys available');
    }

    let lastError: unknown = null;
    for (const { index, apiKey } of order) {
      try {
        const ai = createGeminiClient(apiKey);
        const response = await ai.models.generateContent({
          model: this.defaultModel,
          contents: buildContents(request),
          config: {
            systemInstruction: request.systemInstruction,
            responseMimeType: 'application/json',
            ...(request.geminiSchema ? { responseSchema: request.geminiSchema } : {}),
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        });

        const rawText = response.text?.trim();
        if (!rawText) {
          throw new Error('Empty JSON response from Gemini');
        }

        const parsed: unknown = JSON.parse(extractJsonString(rawText));
        const validated = request.schema.parse(parsed);

        return {
          data: validated,
          rawText,
          provider: this.name,
          model: this.defaultModel,
        };
      } catch (error) {
        lastError = error;
        if (isQuotaOrRateLimitError(error)) {
          await markKeyCooldown(index);
        }
        logger.warn('Gemini JSON attempt failed', {
          provider: this.name,
          keyIndex: index,
          quotaError: isQuotaOrRateLimitError(error),
        });
        // If it failed due to Zod/JSON parsing rather than network/quota, propagate so AiService triggers corrective retry.
        if (error instanceof SyntaxError || (error instanceof Error && error.name === 'ZodError')) {
          throw error;
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error('All Gemini keys failed for JSON');
  }
}
