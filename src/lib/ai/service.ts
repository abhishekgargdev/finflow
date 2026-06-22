import crypto from 'node:crypto';
import { AI_SERVICE_LIMITS, type AiProviderName } from '@/constants/advisor';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { connectToDatabase } from '@/lib/mongoose';
import { AppError, ExternalServiceError, RateLimitError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rate-limit';
import { cacheGet, cacheSet, getRedisClient } from '@/lib/redis';
import { getEffectiveFeatureFlags } from '@/modules/admin/flags';
import { recordAiUsageLog } from '@/modules/admin/telemetry';
import { UserModel } from '@/modules/auth/model';
import { sanitizeMessagesForAi, stripPiiForAi } from './pii';
import { GeminiProvider } from './providers/gemini';
import { GrokProvider, NvidiaProvider } from './providers/openai-compat';
import type {
  AiGenerateRequest,
  AiGenerateResponse,
  AiJsonRequest,
  AiJsonResponse,
  AIProvider,
  AiStreamChunk,
  AiUsageSnapshot,
} from './types';

const localMonthlyUsage = new Map<string, number>();

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function buildContextHash(kind: string, request: AiGenerateRequest): string {
  const payload = JSON.stringify({
    kind,
    systemInstruction: request.systemInstruction,
    userPrompt: request.userPrompt,
    history: request.history ?? [],
    cacheContext: request.cacheContext ?? '',
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function isSchemaValidationFailure(error: unknown): boolean {
  if (error instanceof SyntaxError) return true;
  if (error instanceof Error && error.name === 'ZodError') return true;
  return false;
}

/**
 * Provider-agnostic AI orchestration service used across FinFlow.
 * Enforces PII scrubbing, user AI opt-out preferences, Upstash per-user rate limits,
 * monthly usage accounting, context-hash response caching, Zod validation with 1 automatic
 * corrective retry, and Gemini (6 rotating keys) -> Grok -> NVIDIA fallback.
 */
export class AiService {
  private readonly providers: readonly AIProvider[];

  constructor(providers?: readonly AIProvider[]) {
    this.providers = providers ?? [
      new GeminiProvider(),
      new GrokProvider(),
      new NvidiaProvider(),
    ];
  }

  public getConfiguredProviders(): AiProviderName[] {
    return this.providers.filter((provider) => provider.isConfigured()).map((p) => p.name);
  }

  public async isAiEnabledForUser(userId: string): Promise<boolean> {
    try {
      await connectToDatabase();
      const user = await UserModel.findOne({ _id: userId, deletedAt: null })
        .select('preferences.aiEnabled')
        .lean();
      if (!user) return true;
      return user.preferences?.aiEnabled !== false;
    } catch {
      return true;
    }
  }

  public async getMonthlyUsage(userId: string): Promise<AiUsageSnapshot> {
    const month = currentMonthKey();
    const key = CACHE_KEYS.AI_USER_MONTHLY_USAGE(userId, month);
    let used = localMonthlyUsage.get(key) ?? 0;

    const redis = getRedisClient();
    if (redis) {
      try {
        const stored = await redis.get<number | string>(key);
        if (stored !== null && stored !== undefined) {
          used = Number(stored) || 0;
        }
      } catch {
        // Use fallback counter
      }
    }

    const aiEnabled = await this.isAiEnabledForUser(userId);
    return {
      month,
      used,
      limit: AI_SERVICE_LIMITS.MONTHLY_CALL_SOFT_LIMIT,
      aiEnabled,
      configuredProviders: this.getConfiguredProviders(),
    };
  }

  private async incrementMonthlyUsage(userId?: string): Promise<void> {
    if (!userId) return;
    const month = currentMonthKey();
    const key = CACHE_KEYS.AI_USER_MONTHLY_USAGE(userId, month);
    localMonthlyUsage.set(key, (localMonthlyUsage.get(key) ?? 0) + 1);

    const redis = getRedisClient();
    if (!redis) return;
    try {
      const next = await redis.incr(key);
      if (next === 1) {
        await redis.expire(key, CACHE_TTL_SECONDS.AI_USAGE_COUNTER);
      }
    } catch (error) {
      logger.warn('Failed to increment Redis AI monthly usage counter', { error });
    }
  }

  private async runPreFlightGuards(request: AiGenerateRequest): Promise<void> {
    const globalFlags = await getEffectiveFeatureFlags();
    if (!globalFlags.aiEnabled) {
      throw new AppError(
        'AI features are temporarily paused by the administrator.',
        ERROR_CODES.SERVICE_UNAVAILABLE,
        HTTP_STATUS.SERVICE_UNAVAILABLE,
      );
    }

    if (request.userId && !request.skipOptOutCheck) {
      const enabled = await this.isAiEnabledForUser(request.userId);
      if (!enabled) {
        throw new AppError(
          'AI features are turned off in your settings. Enable AI Advisor in Settings to continue.',
          ERROR_CODES.FORBIDDEN,
          HTTP_STATUS.FORBIDDEN,
        );
      }
    }

    if (request.userId && !request.skipRateLimit) {
      const limit = await checkRateLimit('AI_STRICT', `user:${request.userId}`);
      if (!limit.allowed) {
        throw new RateLimitError(limit.retryAfterSeconds);
      }
    }

    const configured = this.providers.filter((p) => p.isConfigured());
    if (configured.length === 0) {
      throw new AppError(
        'AI provider is not configured yet. Add GEMINI_API_KEY (or GROK_API_KEY / NVIDIA_API_KEY) in Settings > Secrets.',
        ERROR_CODES.SERVICE_UNAVAILABLE,
        HTTP_STATUS.SERVICE_UNAVAILABLE,
      );
    }
  }

  private sanitizeRequest<T extends AiGenerateRequest>(request: T): T {
    return {
      ...request,
      systemInstruction: stripPiiForAi(request.systemInstruction),
      userPrompt: stripPiiForAi(request.userPrompt),
      history: request.history ? sanitizeMessagesForAi(request.history) : undefined,
    };
  }

  public async generate(request: AiGenerateRequest): Promise<AiGenerateResponse> {
    await this.runPreFlightGuards(request);
    const sanitized = this.sanitizeRequest(request);
    const shouldCache = sanitized.useCache !== false;
    const hash = shouldCache ? buildContextHash('text', sanitized) : null;

    if (hash) {
      const cached = await cacheGet<AiGenerateResponse>(CACHE_KEYS.AI_RESPONSE_CACHE(hash));
      if (cached) {
        logger.info('AI response served from cache', {
          operation: 'generate',
          provider: cached.provider,
          model: cached.model,
        });
        void recordAiUsageLog({
          userId: sanitized.userId,
          provider: cached.provider,
          model: cached.model,
          operation: 'generate',
          status: 'cached',
          durationMs: 0,
        });
        return { ...cached, cached: true };
      }
    }

    const startedAt = Date.now();
    let lastError: unknown = null;

    for (const provider of this.providers) {
      if (!provider.isConfigured()) continue;
      const attemptStartedAt = Date.now();
      try {
        const result = await provider.generate(sanitized);
        await this.incrementMonthlyUsage(sanitized.userId);
        if (hash) {
          await cacheSet(
            CACHE_KEYS.AI_RESPONSE_CACHE(hash),
            result,
            CACHE_TTL_SECONDS.AI_RESPONSE_CACHE,
          );
        }
        const durationMs = Date.now() - startedAt;
        logger.metric('ai.generate', {
          provider: result.provider,
          model: result.model,
          durationMs,
          attemptDurationMs: Date.now() - attemptStartedAt,
          cacheHit: false,
          status: 'success',
        });
        void recordAiUsageLog({
          userId: sanitized.userId,
          provider: result.provider,
          model: result.model,
          operation: 'generate',
          status: 'success',
          durationMs: Date.now() - attemptStartedAt,
        });
        return { ...result, cached: false };
      } catch (error) {
        lastError = error;
        logger.warn('AI provider failed during generate; trying fallback', {
          provider: provider.name,
          model: provider.defaultModel,
        });
        void recordAiUsageLog({
          userId: sanitized.userId,
          provider: provider.name,
          model: provider.defaultModel,
          operation: 'generate',
          status: 'failed',
          durationMs: Date.now() - attemptStartedAt,
          errorMessage: error instanceof Error ? error.message : 'Provider call failed',
        });
      }
    }

    logger.error('All AI providers failed during generate', { error: lastError });
    throw new ExternalServiceError(
      'AI',
      'Could not reach any configured AI provider. Please verify your API key and try again.',
    );
  }

  public async *stream(
    request: AiGenerateRequest,
  ): AsyncGenerator<AiStreamChunk, void, unknown> {
    await this.runPreFlightGuards(request);
    const sanitized = this.sanitizeRequest(request);
    const startedAt = Date.now();
    let lastError: unknown = null;

    for (const provider of this.providers) {
      if (!provider.isConfigured()) continue;
      let emittedAny = false;
      const attemptStartedAt = Date.now();
      try {
        for await (const chunk of provider.stream(sanitized)) {
          if (chunk.delta.length > 0) {
            emittedAny = true;
          }
          yield chunk;
        }
        await this.incrementMonthlyUsage(sanitized.userId);
        logger.info('AI stream completed', {
          operation: 'stream',
          provider: provider.name,
          model: provider.defaultModel,
          durationMs: Date.now() - startedAt,
        });
        void recordAiUsageLog({
          userId: sanitized.userId,
          provider: provider.name,
          model: provider.defaultModel,
          operation: 'stream',
          status: 'success',
          durationMs: Date.now() - attemptStartedAt,
        });
        return;
      } catch (error) {
        lastError = error;
        logger.warn('AI provider failed during stream', {
          provider: provider.name,
          emittedAny,
        });
        void recordAiUsageLog({
          userId: sanitized.userId,
          provider: provider.name,
          model: provider.defaultModel,
          operation: 'stream',
          status: 'failed',
          durationMs: Date.now() - attemptStartedAt,
          errorMessage: error instanceof Error ? error.message : 'Stream failed',
        });
        if (emittedAny) {
          throw error;
        }
      }
    }

    logger.error('All AI providers failed during stream', { error: lastError });
    throw new ExternalServiceError(
      'AI',
      'Could not stream from any configured AI provider. Please try again shortly.',
    );
  }

  public async generateJSON<T>(request: AiJsonRequest<T>): Promise<AiJsonResponse<T>> {
    await this.runPreFlightGuards(request);
    const sanitized = this.sanitizeRequest(request);
    const shouldCache = sanitized.useCache !== false;
    const hash = shouldCache ? buildContextHash('json', sanitized) : null;

    if (hash) {
      const cached = await cacheGet<{
        rawText: string;
        provider: AiProviderName;
        model: string;
      }>(CACHE_KEYS.AI_RESPONSE_CACHE(hash));
      if (cached) {
        const parsed = sanitized.schema.safeParse(JSON.parse(cached.rawText));
        if (parsed.success) {
          logger.info('AI JSON response served from cache', {
            operation: 'generateJSON',
            provider: cached.provider,
            model: cached.model,
          });
          void recordAiUsageLog({
            userId: sanitized.userId,
            provider: cached.provider,
            model: cached.model,
            operation: 'generateJSON',
            status: 'cached',
            durationMs: 0,
          });
          return {
            data: parsed.data,
            rawText: cached.rawText,
            provider: cached.provider,
            model: cached.model,
            cached: true,
          };
        }
      }
    }

    const startedAt = Date.now();
    let lastError: unknown = null;

    for (const provider of this.providers) {
      if (!provider.isConfigured()) continue;

      for (let attempt = 0; attempt < 2; attempt += 1) {
        const attemptStartedAt = Date.now();
        try {
          const attemptRequest: AiJsonRequest<T> =
            attempt === 0
              ? sanitized
              : {
                  ...sanitized,
                  userPrompt: `${sanitized.userPrompt}\n\nIMPORTANT: Your previous response was invalid JSON or did not satisfy the required schema (${lastError instanceof Error ? lastError.message.slice(0, 260) : 'validation error'}). Return ONLY a single valid JSON object matching every required field and type.`,
                };

          const result = await provider.generateJSON(attemptRequest);
          await this.incrementMonthlyUsage(sanitized.userId);

          if (hash) {
            await cacheSet(
              CACHE_KEYS.AI_RESPONSE_CACHE(hash),
              {
                rawText: JSON.stringify(result.data),
                provider: result.provider,
                model: result.model,
              },
              CACHE_TTL_SECONDS.AI_RESPONSE_CACHE,
            );
          }

          logger.info('AI structured JSON succeeded', {
            operation: 'generateJSON',
            provider: result.provider,
            model: result.model,
            attempt: attempt + 1,
            durationMs: Date.now() - startedAt,
          });
          void recordAiUsageLog({
            userId: sanitized.userId,
            provider: result.provider,
            model: result.model,
            operation: 'generateJSON',
            status: 'success',
            durationMs: Date.now() - attemptStartedAt,
          });

          return { ...result, cached: false };
        } catch (error) {
          lastError = error;
          const retryableValidation = attempt === 0 && isSchemaValidationFailure(error);
          logger.warn('AI provider generateJSON attempt failed', {
            provider: provider.name,
            attempt: attempt + 1,
            retryingValidation: retryableValidation,
          });
          void recordAiUsageLog({
            userId: sanitized.userId,
            provider: provider.name,
            model: provider.defaultModel,
            operation: 'generateJSON',
            status: 'failed',
            durationMs: Date.now() - attemptStartedAt,
            errorMessage: error instanceof Error ? error.message : 'Structured JSON failed',
          });
          if (!retryableValidation) {
            break;
          }
        }
      }
    }

    logger.error('All AI providers failed during generateJSON', { error: lastError });
    throw new ExternalServiceError(
      'AI',
      'Could not obtain a valid structured response from any configured AI provider.',
    );
  }
}

export const aiService = new AiService();
