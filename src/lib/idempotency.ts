import { createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { ConflictError, ValidationError } from '@/lib/errors';
import { cacheGet, cacheSet } from '@/lib/redis';

export interface StoredIdempotencyRecord {
  requestHash: string;
  status: number;
  body: unknown;
  contentType: string;
  createdAt: string;
}

const localIdempotencyStore = new Map<string, { record: StoredIdempotencyRecord; expiresAt: number }>();

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function pruneLocalStore(): void {
  const now = Date.now();
  for (const [key, entry] of localIdempotencyStore.entries()) {
    if (entry.expiresAt <= now) {
      localIdempotencyStore.delete(key);
    }
  }
}

export function extractIdempotencyKey(req: NextRequest): string | null {
  const raw = req.headers.get('idempotency-key')?.trim();
  if (!raw) return null;
  if (raw.length < 8 || raw.length > 128) {
    throw new ValidationError('Idempotency-Key header must be between 8 and 128 characters');
  }
  return raw;
}

export function computeIdempotencyRequestHash(
  method: string,
  pathname: string,
  parsedBody: unknown,
): string {
  const serialized = JSON.stringify({
    method: method.toUpperCase(),
    pathname,
    body: parsedBody ?? null,
  });
  return createHash('sha256').update(serialized).digest('hex');
}

export function buildIdempotencyScopeKey(userId: string | undefined, method: string, pathname: string): string {
  const actor = userId ? `user:${userId}` : 'anon';
  return `${actor}:${method.toUpperCase()}:${pathname}`;
}

export async function getStoredIdempotencyRecord(
  scopeKey: string,
  idempotencyKey: string,
): Promise<StoredIdempotencyRecord | null> {
  const redisKey = CACHE_KEYS.IDEMPOTENCY_RESPONSE(scopeKey, idempotencyKey);
  const fromRedis = await cacheGet<StoredIdempotencyRecord>(redisKey);
  if (fromRedis) {
    return fromRedis;
  }

  pruneLocalStore();
  const local = localIdempotencyStore.get(redisKey);
  return local ? local.record : null;
}

export async function saveIdempotencyRecord(
  scopeKey: string,
  idempotencyKey: string,
  record: StoredIdempotencyRecord,
): Promise<void> {
  const redisKey = CACHE_KEYS.IDEMPOTENCY_RESPONSE(scopeKey, idempotencyKey);
  await cacheSet(redisKey, record, CACHE_TTL_SECONDS.IDEMPOTENCY_RESPONSE);

  pruneLocalStore();
  localIdempotencyStore.set(redisKey, {
    record,
    expiresAt: Date.now() + CACHE_TTL_SECONDS.IDEMPOTENCY_RESPONSE * 1000,
  });
}

export function assertIdempotencyMatchOrReplay(
  existing: StoredIdempotencyRecord,
  requestHash: string,
): NextResponse {
  if (existing.requestHash !== requestHash) {
    throw new ConflictError(
      'Idempotency-Key was already used with a different request payload',
      { reason: 'IDEMPOTENCY_PAYLOAD_MISMATCH' },
    );
  }

  return NextResponse.json(existing.body, {
    status: existing.status,
    headers: {
      'X-Idempotent-Replayed': 'true',
      'X-Idempotency-Created-At': existing.createdAt,
    },
  });
}

export function isMutatingMethod(method: string): boolean {
  return MUTATING_METHODS.has(method.toUpperCase());
}

export function clearLocalIdempotencyStoreForTests(): void {
  localIdempotencyStore.clear();
}
