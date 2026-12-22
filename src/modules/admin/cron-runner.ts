import { REGISTERED_CRON_JOB_MAP } from '@/constants/admin';
import { NotFoundError } from '@/lib/errors';
import { recordCronJobRun } from './telemetry';

export interface CronExecutionResult {
  jobKey: string;
  status: 'success' | 'failed';
  durationMs: number;
  summary: string;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string;
}

function summarizeResult(result: unknown): string {
  if (!result || typeof result !== 'object') {
    return 'Completed';
  }
  const entries = Object.entries(result as Record<string, unknown>)
    .filter(([, v]) => typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean')
    .slice(0, 6)
    .map(([k, v]) => `${k}: ${String(v)}`);
  return entries.length > 0 ? entries.join(' · ') : 'Completed';
}

/**
 * Executes one of the 11 allowlisted Vercel cron jobs directly through its domain service
 * and persists the run outcome in CronJobRunModel.
 */
export async function executeRegisteredCronJob(
  jobKey: string,
  options: { trigger: 'cron' | 'manual'; triggeredBy?: string | null },
): Promise<CronExecutionResult> {
  const definition = REGISTERED_CRON_JOB_MAP.get(jobKey);
  if (!definition) {
    throw new NotFoundError('Cron job');
  }

  const startedAt = new Date();

  try {
    let rawResult: unknown;
    const now = new Date();

    switch (jobKey) {
      case 'recurring': {
        const [{ incomeService }, { expenseService }] = await Promise.all([
          import('@/modules/income/service'),
          import('@/modules/expenses/service'),
        ]);
        const [incomeRes, expenseRes] = await Promise.all([
          incomeService.processRecurringCron(now),
          expenseService.processRecurringCron(now),
        ]);
        rawResult = {
          incomesCreated: incomeRes.createdOccurrences ?? 0,
          expensesCreated: expenseRes.createdOccurrences ?? 0,
        };
        break;
      }
      case 'bills': {
        const { billsService } = await import('@/modules/bills/service');
        rawResult = await billsService.runBillsReminderCron();
        break;
      }
      case 'google-sheets-sync': {
        const { googleSheetsService } = await import('@/modules/google-sheets/service');
        rawResult = await googleSheetsService.runDailyCronSync();
        break;
      }
      case 'trash-purge': {
        const { trashService } = await import('@/modules/trash/service');
        rawResult = await trashService.purgeExpiredItems();
        break;
      }
      case 'loans-overdue': {
        const { loansService } = await import('@/modules/loans/service');
        rawResult = await loansService.processOverdueCron(now);
        break;
      }
      case 'investments-refresh': {
        const { investmentsService } = await import('@/modules/investments/service');
        rawResult = await investmentsService.processPriceRefreshCron();
        break;
      }
      case 'ai-weekly-insights': {
        const { advisorService } = await import('@/modules/advisor/service');
        rawResult = await advisorService.runWeeklyInsightsCron({ sendMonthlyReport: false });
        break;
      }
      case 'documents-expiry': {
        const { documentService } = await import('@/modules/documents/service');
        rawResult = await documentService.runExpiryRemindersCron();
        break;
      }
      case 'digest': {
        const { notificationService } = await import('@/modules/notifications/service');
        rawResult = await notificationService.runDigestCron('auto');
        break;
      }
      case 'reports': {
        const { reportsService } = await import('@/modules/reports/service');
        rawResult = await reportsService.runScheduledReportsCron();
        break;
      }
      case 'networth': {
        const { netWorthService } = await import('@/modules/networth/service');
        rawResult = await netWorthService.runMonthlyCron();
        break;
      }
      default:
        throw new NotFoundError('Cron job');
    }

    const finishedAt = new Date();
    const durationMs = Math.max(0, finishedAt.getTime() - startedAt.getTime());
    const summary = summarizeResult(rawResult);

    await recordCronJobRun({
      jobKey,
      status: 'success',
      trigger: options.trigger,
      triggeredBy: options.triggeredBy ?? null,
      startedAt,
      finishedAt,
      summary,
    });

    return {
      jobKey,
      status: 'success',
      durationMs,
      summary,
      errorMessage: null,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
    };
  } catch (error) {
    const finishedAt = new Date();
    const durationMs = Math.max(0, finishedAt.getTime() - startedAt.getTime());
    const errorMessage = error instanceof Error ? error.message : 'Cron execution failed';

    await recordCronJobRun({
      jobKey,
      status: 'failed',
      trigger: options.trigger,
      triggeredBy: options.triggeredBy ?? null,
      startedAt,
      finishedAt,
      errorMessage,
    });

    return {
      jobKey,
      status: 'failed',
      durationMs,
      summary: 'Failed',
      errorMessage,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
    };
  }
}
