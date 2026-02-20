import { Ratelimit } from '@upstash/ratelimit';
import { RATE_LIMIT_CONFIG, type RateLimitPresetName } from '@/constants/cache';
import { getRedisClient } from '@/lib/redis';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

const upstashLimiters = new Map<RateLimitPresetName, Ratelimit>();
const memoryBuckets = new Map<string, number[]>();

function getUpstashLimiter(preset: RateLimitPresetName): Ratelimit | null {
  const redis = getRedisClient();
  if (!redis) return null;

  const existing = upstashLimiters.get(preset);
  if (existing) return existing;

  const cfg = RATE_LIMIT_CONFIG[preset];
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(cfg.requests, `${cfg.windowSeconds} s`),
    prefix: cfg.prefix,
    analytics: false,
  });

  upstashLimiters.set(preset, limiter);
  return limiter;
}

/**
 * In-memory sliding-window fallback when Upstash Redis is not yet configured.
 */
function checkMemoryLimit(preset: RateLimitPresetName, identifier: string): RateLimitResult {
  const cfg = RATE_LIMIT_CONFIG[preset];
  const now = Date.now();
  const windowMs = cfg.windowSeconds * 1000;
  const bucketKey = `${cfg.prefix}:${identifier}`;

  const timestamps = (memoryBuckets.get(bucketKey) ?? []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= cfg.requests) {
    const oldest = timestamps[0] ?? now;
    const resetAt = oldest + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    memoryBuckets.set(bucketKey, timestamps);
    return {
      allowed: false,
      limit: cfg.requests,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
    };
  }

  timestamps.push(now);
  memoryBuckets.set(bucketKey, timestamps);
  return {
    allowed: true,
    limit: cfg.requests,
    remaining: Math.max(0, cfg.requests - timestamps.length),
    resetAt: now + windowMs,
    retryAfterSeconds: 0,
  };
}

/**
 * Enforces sliding-window rate limits using Upstash Redis (or local memory fallback).
 */
export async function checkRateLimit(
  preset: RateLimitPresetName,
  identifier: string,
): Promise<RateLimitResult> {
  const limiter = getUpstashLimiter(preset);
  if (!limiter) {
    return checkMemoryLimit(preset, identifier);
  }

  const result = await limiter.limit(identifier);
  const retryAfterSeconds = result.success
    ? 0
    : Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));

  return {
    allowed: result.success,
    limit: result.limit,
    remaining: result.remaining,
    resetAt: result.reset,
    retryAfterSeconds,
  };
}

export const rateLimitPresets = {
  authStrict: (identifier: string) => checkRateLimit('AUTH_STRICT', identifier),
  loginAttempt: (identifier: string) => checkRateLimit('LOGIN_ATTEMPT', identifier),
  apiNormal: (identifier: string) => checkRateLimit('API_NORMAL', identifier),
  aiStrict: (identifier: string) => checkRateLimit('AI_STRICT', identifier),
} as const;
