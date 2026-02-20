import { Redis } from '@upstash/redis';
import { getEnv } from '@/config/env';
import { logger } from '@/lib/logger';

let redisClient: Redis | null = null;
let hasWarnedMissingRedis = false;

/**
 * Returns a singleton Upstash Redis client when credentials are configured,
 * or null in local environments without Redis credentials so callers degrade safely.
 */
export function getRedisClient(): Redis | null {
  if (redisClient) {
    return redisClient;
  }

  const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = getEnv();
  if (!UPSTASH_REDIS_REST_URL || !UPSTASH_REDIS_REST_TOKEN) {
    if (!hasWarnedMissingRedis) {
      hasWarnedMissingRedis = true;
      logger.warn('Upstash Redis credentials not configured; cache operations will bypass Redis');
    }
    return null;
  }

  redisClient = new Redis({
    url: UPSTASH_REDIS_REST_URL,
    token: UPSTASH_REDIS_REST_TOKEN,
  });

  return redisClient;
}

/**
 * Reads a typed JSON value from Redis cache; returns null on miss or failure.
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const value = await client.get<T>(key);
    return value ?? null;
  } catch (error) {
    logger.warn('Redis cacheGet failed', { key, error });
    return null;
  }
}

/**
 * Stores a JSON-serializable value in Redis with a bounded TTL in seconds.
 */
export async function cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    await client.set(key, value, { ex: ttlSeconds });
  } catch (error) {
    logger.warn('Redis cacheSet failed', { key, error });
  }
}

const DASHBOARD_SUMMARY_PREFIX = 'finflow:dashboard:summary:';

const INSIGHTS_SOURCE_KEY_PREFIXES: ReadonlyArray<{ prefix: string; sources: readonly string[] }> = [
  { prefix: 'finflow:expenses:summary:', sources: ['expenses', 'transactions', 'budgets'] },
  { prefix: 'finflow:income:summary:', sources: ['income', 'transactions'] },
  { prefix: 'finflow:accounts:balances:', sources: ['accounts', 'net_worth'] },
  { prefix: 'finflow:budgets:overview:', sources: ['budgets'] },
  { prefix: 'finflow:bills:summary:', sources: ['bills'] },
  { prefix: 'finflow:loans:summary:', sources: ['loans', 'net_worth'] },
  { prefix: 'finflow:groups:list:', sources: ['group_expenses'] },
  { prefix: 'finflow:investments:portfolio:', sources: ['investments', 'net_worth'] },
  { prefix: 'finflow:networth:', sources: ['net_worth'] },
];

/**
 * Deletes one or more cache keys on write invalidation.
 * Automatically bumps the versioned dashboard namespace and tagged Insights Studio
 * source cache versions whenever underlying financial collections change.
 */
export async function cacheDelete(...keys: string[]): Promise<void> {
  const client = getRedisClient();
  if (!client || keys.length === 0) return;

  try {
    const versionKeys = new Set<string>();
    for (const key of keys) {
      if (key.startsWith(DASHBOARD_SUMMARY_PREFIX)) {
        const userId = key.slice(DASHBOARD_SUMMARY_PREFIX.length);
        if (userId) {
          versionKeys.add(`finflow:dashboard:ver:${userId}`);
          versionKeys.add(`finflow:insights:srcver:${userId}:all`);
        }
      }
      for (const mapping of INSIGHTS_SOURCE_KEY_PREFIXES) {
        if (key.startsWith(mapping.prefix)) {
          const remainder = key.slice(mapping.prefix.length);
          const userId = remainder.split(':')[0];
          if (userId && !userId.startsWith('v')) {
            for (const source of mapping.sources) {
              versionKeys.add(`finflow:insights:srcver:${userId}:${source}`);
            }
          }
        }
      }
    }
    const versionBumps = Array.from(versionKeys).map((versionKey) => client.incr(versionKey));
    await Promise.all([client.del(...keys), ...versionBumps]);
  } catch (error) {
    logger.warn('Redis cacheDelete failed', { keys, error });
  }
}

/**
 * Reads the monotonic version token for a user's dashboard cache namespace.
 */
export async function getCacheVersion(versionKey: string): Promise<number> {
  const client = getRedisClient();
  if (!client) return 1;

  try {
    const raw = await client.get<number | string>(versionKey);
    const parsed = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(parsed) && parsed >= 1 ? Math.trunc(parsed) : 1;
  } catch (error) {
    logger.warn('Redis getCacheVersion failed', { versionKey, error });
    return 1;
  }
}

/**
 * Bumps a version key in O(1) to invalidate all range-scoped dashboard caches for a user.
 */
export async function bumpCacheVersion(versionKey: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    await client.incr(versionKey);
  } catch (error) {
    logger.warn('Redis bumpCacheVersion failed', { versionKey, error });
  }
}
