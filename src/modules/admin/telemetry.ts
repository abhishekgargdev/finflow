import { REGISTERED_CRON_JOB_MAP, type CronRunStatus, type EmailLogStatus } from '@/constants/admin';
import type { AiProviderName } from '@/constants/advisor';
import { logger } from '@/lib/logger';
import { connectToDatabase } from '@/lib/mongoose';
import { estimateAiCallCostUsd } from './calculations';
import { AiUsageLogModel, CronJobRunModel, EmailLogModel } from './model';

/**
 * Fire-and-forget safe recorder for outbound email delivery attempts.
 */
export async function recordEmailDeliveryLog(input: {
  to: string;
  subject: string;
  template?: string;
  status: EmailLogStatus;
  messageId?: string | null;
  errorMessage?: string | null;
  retryCount?: number;
}): Promise<void> {
  try {
    await connectToDatabase();
    await EmailLogModel.create({
      to: input.to.slice(0, 240),
      subject: input.subject.slice(0, 240),
      template: (input.template ?? 'transactional').slice(0, 80),
      status: input.status,
      messageId: input.messageId ?? null,
      errorMessage: input.errorMessage ? input.errorMessage.slice(0, 500) : null,
      retryCount: input.retryCount ?? 0,
      lastAttemptAt: new Date(),
    });
  } catch (error) {
    logger.warn('Failed to persist email delivery log', { error });
  }
}

/**
 * Fire-and-forget safe recorder for AI provider invocations (no prompt/response PII stored).
 */
export async function recordAiUsageLog(input: {
  userId?: string | null;
  provider: AiProviderName;
  model: string;
  operation: 'generate' | 'stream' | 'generateJSON';
  status: 'success' | 'failed' | 'cached';
  keyIndex?: number | null;
  durationMs: number;
  errorMessage?: string | null;
}): Promise<void> {
  try {
    await connectToDatabase();
    const monthKey = new Date().toISOString().slice(0, 7);
    await AiUsageLogModel.create({
      userId: input.userId ?? null,
      provider: input.provider,
      aiModel: input.model.slice(0, 100),
      operation: input.operation,
      status: input.status,
      keyIndex: input.keyIndex ?? null,
      durationMs: Math.max(0, Math.round(input.durationMs)),
      estimatedCostUsd: estimateAiCallCostUsd(input.provider, input.status),
      errorMessage: input.errorMessage ? input.errorMessage.slice(0, 400) : null,
      monthKey,
    });
  } catch (error) {
    logger.warn('Failed to persist AI usage telemetry log', { error });
  }
}

/**
 * Records a cron job run (either scheduled or manually triggered by an admin).
 */
export async function recordCronJobRun(input: {
  jobKey: string;
  status: CronRunStatus;
  trigger: 'cron' | 'manual';
  triggeredBy?: string | null;
  startedAt: Date;
  finishedAt?: Date | null;
  summary?: string | null;
  errorMessage?: string | null;
}): Promise<void> {
  try {
    const job = REGISTERED_CRON_JOB_MAP.get(input.jobKey);
    await connectToDatabase();
    const finishedAt = input.finishedAt ?? new Date();
    const durationMs = Math.max(0, finishedAt.getTime() - input.startedAt.getTime());

    await CronJobRunModel.create({
      jobKey: input.jobKey,
      path: job?.path ?? `/api/cron/${input.jobKey}`,
      schedule: job?.schedule ?? 'manual',
      status: input.status,
      trigger: input.trigger,
      triggeredBy: input.triggeredBy ?? null,
      durationMs,
      summary: input.summary ? input.summary.slice(0, 400) : null,
      errorMessage: input.errorMessage ? input.errorMessage.slice(0, 500) : null,
      startedAt: input.startedAt,
      finishedAt,
    });
  } catch (error) {
    logger.warn('Failed to persist cron job run record', { jobKey: input.jobKey, error });
  }
}
