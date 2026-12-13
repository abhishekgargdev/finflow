import { timingSafeEqual } from 'node:crypto';
import { jwtVerify } from 'jose';
import type { NextRequest } from 'next/server';
import { CACHE_KEYS } from '@/constants/cache';
import { NotFoundError, UnauthorizedError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { connectToDatabase } from '@/lib/mongoose';
import { getRedisClient } from '@/lib/redis';
import {
  BackgroundJobModel,
  JobRunModel,
  type BackgroundJobDocument,
  type BackgroundJobType,
  type JobRunTrigger,
} from '@/lib/jobs/models';
import { getRegisteredJob } from '@/lib/jobs/registry';

const localLocks = new Map<string, number>();

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

async function verifyQStashJwtSignature(token: string, requestUrl: string): Promise<boolean> {
  const keys = [
    process.env.QSTASH_CURRENT_SIGNING_KEY,
    process.env.QSTASH_NEXT_SIGNING_KEY,
  ].filter((val): val is string => typeof val === 'string' && val.trim().length > 0);

  if (keys.length === 0) return false;

  for (const key of keys) {
    try {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(key), {
        issuer: 'Upstash',
      });
      if (typeof payload.sub === 'string' && payload.sub.length > 0) {
        const expectedPath = new URL(requestUrl).pathname;
        const subUrl = payload.sub.startsWith('http') ? new URL(payload.sub).pathname : payload.sub;
        if (subUrl !== expectedPath) {
          continue;
        }
      }
      return true;
    } catch {
      // Try secondary signing key
    }
  }

  return false;
}

/**
 * Verifies inbound requests to /api/jobs/* or /api/cron/* via Upstash QStash signature
 * OR shared CRON_SECRET authorization header.
 */
export async function verifyJobTriggerAuth(
  req: NextRequest,
): Promise<{ trigger: JobRunTrigger }> {
  const qstashSignature = req.headers.get('upstash-signature')?.trim();
  if (qstashSignature) {
    const valid = await verifyQStashJwtSignature(qstashSignature, req.url);
    if (!valid) {
      throw new UnauthorizedError('Invalid Upstash-Signature header');
    }
    return { trigger: 'qstash' };
  }

  const configuredSecret = process.env.CRON_SECRET?.trim() ?? '';
  if (!configuredSecret) {
    throw new UnauthorizedError('CRON_SECRET or Upstash QStash signing key is required');
  }

  const authHeader = req.headers.get('authorization')?.trim() ?? '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cronHeader = req.headers.get('x-cron-secret')?.trim() ?? '';
  const candidate = bearerToken || cronHeader;

  if (!candidate || !timingSafeCompare(candidate, configuredSecret)) {
    throw new UnauthorizedError('Invalid job authorization secret');
  }

  return { trigger: 'cron' };
}

async function acquireJobLock(jobName: string, ttlSeconds: number, lockToken: string): Promise<boolean> {
  const lockKey = CACHE_KEYS.JOB_LOCK(jobName);
  const redis = getRedisClient();

  if (redis) {
    try {
      const res = await redis.set(lockKey, lockToken, { nx: true, ex: ttlSeconds });
      return res === 'OK';
    } catch (error) {
      logger.warn('Redis job lock fallback engaged', { jobName, error });
    }
  }

  const now = Date.now();
  const expiresAt = localLocks.get(lockKey);
  if (expiresAt && expiresAt > now) {
    return false;
  }
  localLocks.set(lockKey, now + ttlSeconds * 1000);
  return true;
}

async function releaseJobLock(jobName: string): Promise<void> {
  const lockKey = CACHE_KEYS.JOB_LOCK(jobName);
  localLocks.delete(lockKey);
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.del(lockKey);
    } catch {
      // Lock naturally expires via TTL
    }
  }
}

export interface ExecuteJobResult {
  jobName: string;
  runId: string;
  status: 'success' | 'failed' | 'skipped_locked';
  durationMs: number;
  summary: string;
  result?: Record<string, unknown>;
}

/**
 * Runs a registered job inside a Redis distributed lock and persists run telemetry
 * in JobRunModel.
 */
export async function executeDefinedJob(
  jobName: string,
  options: {
    trigger?: JobRunTrigger;
    triggeredBy?: string | null;
    requestId?: string;
    payload?: Record<string, unknown>;
  } = {},
): Promise<ExecuteJobResult> {
  const def = getRegisteredJob(jobName);
  if (!def) {
    throw new NotFoundError(`Scheduled job "${jobName}"`);
  }

  const requestId = options.requestId ?? crypto.randomUUID();
  const startedAt = new Date();
  const acquired = await acquireJobLock(jobName, def.lockTtlSeconds, requestId);

  if (!acquired) {
    return {
      jobName,
      runId: requestId,
      status: 'skipped_locked',
      durationMs: 0,
      summary: 'Skipped because another worker holds the job lock',
    };
  }

  await connectToDatabase();
  const runDoc = await JobRunModel.create({
    jobName,
    trigger: options.trigger ?? 'cron',
    status: 'running',
    requestId,
    triggeredBy: options.triggeredBy ?? null,
    startedAt,
  });

  try {
    const rawResult = await def.handler({
      jobName,
      requestId,
      now: startedAt,
      payload: options.payload,
    });
    const resultObj =
      rawResult && typeof rawResult === 'object' ? rawResult : { completed: true };
    const finishedAt = new Date();
    const durationMs = Math.max(0, finishedAt.getTime() - startedAt.getTime());
    const summary = JSON.stringify(resultObj).slice(0, 300);

    await JobRunModel.updateOne(
      { _id: runDoc._id },
      {
        $set: {
          status: 'success',
          finishedAt,
          durationMs,
          summary,
        },
      },
    ).exec();

    return {
      jobName,
      runId: String(runDoc._id),
      status: 'success',
      durationMs,
      summary,
      result: resultObj,
    };
  } catch (error) {
    const finishedAt = new Date();
    const durationMs = Math.max(0, finishedAt.getTime() - startedAt.getTime());
    const errorMessage = error instanceof Error ? error.message : 'Job execution error';

    await JobRunModel.updateOne(
      { _id: runDoc._id },
      {
        $set: {
          status: 'failed',
          finishedAt,
          durationMs,
          errorMessage: errorMessage.slice(0, 500),
        },
      },
    ).exec();

    throw error;
  } finally {
    await releaseJobLock(jobName);
  }
}

export interface EnqueueBackgroundJobInput {
  type: BackgroundJobType;
  workspaceId: string;
  userId: string;
  payload?: Record<string, unknown>;
}

export interface BackgroundJobDto {
  id: string;
  workspaceId: string;
  userId: string;
  type: BackgroundJobType;
  status: BackgroundJobDocument['status'];
  progressPct: number;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

function toBackgroundJobDto(doc: BackgroundJobDocument): BackgroundJobDto {
  return {
    id: String(doc._id),
    workspaceId: doc.workspaceId,
    userId: doc.userId,
    type: doc.type,
    status: doc.status,
    progressPct: doc.progressPct,
    payload: doc.payload ?? {},
    result: doc.result ?? null,
    errorMessage: doc.errorMessage ?? null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

/**
 * Enqueues an asynchronous background job (import, export, sheets_sync, fx_recalc)
 * tracked via BackgroundJobModel so the UI can poll GET /api/jobs/status/:id.
 */
export async function enqueueBackgroundJob(
  input: EnqueueBackgroundJobInput,
): Promise<BackgroundJobDto> {
  await connectToDatabase();
  const created = await BackgroundJobModel.create({
    workspaceId: input.workspaceId,
    userId: input.userId,
    type: input.type,
    status: 'queued',
    progressPct: 0,
    payload: input.payload ?? {},
  });

  return toBackgroundJobDto(created.toObject() as BackgroundJobDocument);
}

/**
 * Returns tenant-scoped background job progress and completion payload.
 */
export async function getBackgroundJobStatus(
  workspaceId: string,
  jobId: string,
): Promise<BackgroundJobDto> {
  await connectToDatabase();
  const doc = await BackgroundJobModel.findOne({ _id: jobId, workspaceId })
    .lean<BackgroundJobDocument>()
    .exec();

  if (!doc) {
    throw new NotFoundError('Background job');
  }

  return toBackgroundJobDto(doc);
}
