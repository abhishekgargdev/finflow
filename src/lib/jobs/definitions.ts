import { drainOutboxEvents } from '@/lib/events/bus';
import { defineJob, listRegisteredJobs } from '@/lib/jobs/registry';
import { executeRegisteredCronJob } from '@/modules/admin/cron-runner';

defineJob({
  name: 'heartbeat',
  schedule: '0 0 * * *',
  description: 'Daily Vercel Hobby heartbeat and outbox safety sweep',
  lockTtlSeconds: 120,
  handler: async () => {
    const outbox = await drainOutboxEvents(100);
    return { ok: true, outboxProcessed: outbox.processed, outboxFailed: outbox.failed };
  },
});

defineJob({
  name: 'outbox-drain',
  schedule: '*/5 * * * *',
  description: 'Drain crash-safe domain event outbox retries',
  lockTtlSeconds: 120,
  handler: async () => drainOutboxEvents(100),
});

defineJob({
  name: 'fx-daily-refresh',
  schedule: '15 0 * * *',
  description: 'Refresh daily multi-currency FX rates into Redis and MongoDB cache',
  lockTtlSeconds: 300,
  handler: async () => {
    const { fxService } = await import('@/modules/fx/service');
    return fxService.refreshDailyRates('INR');
  },
});

defineJob({
  name: 'recurring',
  schedule: '0 0 * * *',
  description: 'Materialize due recurring income and expense entries',
  lockTtlSeconds: 300,
  handler: async () =>
    executeRegisteredCronJob('recurring', { trigger: 'cron' }) as unknown as Record<
      string,
      unknown
    >,
});

defineJob({
  name: 'bills',
  schedule: '0 1 * * *',
  description: 'Dispatch upcoming bill and subscription due reminders',
  lockTtlSeconds: 300,
  handler: async () =>
    executeRegisteredCronJob('bills', { trigger: 'cron' }) as unknown as Record<string, unknown>,
});

defineJob({
  name: 'google-sheets-sync',
  schedule: '0 2 * * *',
  description: 'Synchronize linked Google Sheets spreadsheets',
  lockTtlSeconds: 600,
  handler: async () =>
    executeRegisteredCronJob('google-sheets-sync', { trigger: 'cron' }) as unknown as Record<
      string,
      unknown
    >,
});

defineJob({
  name: 'trash-purge',
  schedule: '30 2 * * *',
  description: 'Purge soft-deleted records past the retention window',
  lockTtlSeconds: 300,
  handler: async () =>
    executeRegisteredCronJob('trash-purge', { trigger: 'cron' }) as unknown as Record<
      string,
      unknown
    >,
});

defineJob({
  name: 'loans-overdue',
  schedule: '0 3 * * *',
  description: 'Evaluate overdue lending and borrowing installments',
  lockTtlSeconds: 300,
  handler: async () =>
    executeRegisteredCronJob('loans-overdue', { trigger: 'cron' }) as unknown as Record<
      string,
      unknown
    >,
});

defineJob({
  name: 'data-retention',
  schedule: '15 3 * * *',
  description: 'Process scheduled account deletions and retention rules',
  lockTtlSeconds: 300,
  handler: async () => {
    const { privacyService } = await import('@/modules/privacy/service');
    return (await privacyService.runDataRetentionPurge()) as unknown as Record<string, unknown>;
  },
});

defineJob({
  name: 'investments-refresh',
  schedule: '0 */4 * * *',
  description: 'Refresh stock, ETF, mutual fund, and commodity quotes',
  lockTtlSeconds: 300,
  handler: async () =>
    executeRegisteredCronJob('investments-refresh', { trigger: 'cron' }) as unknown as Record<
      string,
      unknown
    >,
});

defineJob({
  name: 'ai-weekly-insights',
  schedule: '0 4 * * 1',
  description: 'Generate weekly AI spending and portfolio commentary',
  lockTtlSeconds: 600,
  handler: async () =>
    executeRegisteredCronJob('ai-weekly-insights', { trigger: 'cron' }) as unknown as Record<
      string,
      unknown
    >,
});

defineJob({
  name: 'documents-expiry',
  schedule: '0 5 * * *',
  description: 'Check expiring policies, warranties, and KYC documents',
  lockTtlSeconds: 300,
  handler: async () =>
    executeRegisteredCronJob('documents-expiry', { trigger: 'cron' }) as unknown as Record<
      string,
      unknown
    >,
});

defineJob({
  name: 'digest',
  schedule: '0 6 * * *',
  description: 'Send daily and weekly notification email digests',
  lockTtlSeconds: 300,
  handler: async () =>
    executeRegisteredCronJob('digest', { trigger: 'cron' }) as unknown as Record<string, unknown>,
});

defineJob({
  name: 'reports',
  schedule: '30 6 * * *',
  description: 'Run scheduled workspace PDF and Excel report exports',
  lockTtlSeconds: 300,
  handler: async () =>
    executeRegisteredCronJob('reports', { trigger: 'cron' }) as unknown as Record<string, unknown>,
});

defineJob({
  name: 'networth',
  schedule: '0 7 * * *',
  description: 'Capture periodic workspace net worth snapshots',
  lockTtlSeconds: 300,
  handler: async () =>
    executeRegisteredCronJob('networth', { trigger: 'cron' }) as unknown as Record<string, unknown>,
});

defineJob({
  name: 'media-delete-retry',
  schedule: '*/15 * * * *',
  description: 'Retry failed Cloudinary asset deletions queued in BackgroundJob',
  lockTtlSeconds: 180,
  handler: async () => {
    const { mediaService } = await import('@/modules/media/service');
    return mediaService.retryPendingDeletions(50);
  },
});

defineJob({
  name: 'media-orphan-cleanup',
  schedule: '0 * * * *',
  description: 'Delete unregistered media upload intents and expired import files older than 24h',
  lockTtlSeconds: 300,
  handler: async (ctx) => {
    const { mediaService } = await import('@/modules/media/service');
    return mediaService.cleanupOrphanedUploads(ctx.now);
  },
});

export function getAllJobDefinitions() {
  return listRegisteredJobs();
}
