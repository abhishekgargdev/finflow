import '../src/lib/jobs/definitions';
import { listRegisteredJobs } from '../src/lib/jobs/registry';

interface QStashSchedule {
  scheduleId: string;
  cron: string;
  destination: string;
}

const QSTASH_ID_PREFIX = 'finflow-job-';

function toScheduleId(jobName: string): string {
  const slug = jobName
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${QSTASH_ID_PREFIX}${slug}`;
}

async function listExistingSchedules(
  qstashUrl: string,
  qstashToken: string,
): Promise<QStashSchedule[]> {
  const res = await fetch(`${qstashUrl.replace(/\/$/, '')}/v2/schedules`, {
    headers: { Authorization: `Bearer ${qstashToken}` },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to list QStash schedules (${res.status}): ${body}`);
  }
  return (await res.json()) as QStashSchedule[];
}

async function upsertSchedule(params: {
  qstashUrl: string;
  qstashToken: string;
  appUrl: string;
  cronSecret: string;
  jobName: string;
  schedule: string;
}): Promise<void> {
  const scheduleId = toScheduleId(params.jobName);
  const destination = `${params.appUrl.replace(/\/$/, '')}/api/jobs/${params.jobName}`;
  const endpoint = `${params.qstashUrl.replace(/\/$/, '')}/v2/schedules/${encodeURIComponent(destination)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.qstashToken}`,
      'Upstash-Cron': params.schedule,
      'Upstash-Method': 'POST',
      'Upstash-Schedule-Id': scheduleId,
      ...(params.cronSecret
        ? { 'Upstash-Forward-Authorization': `Bearer ${params.cronSecret}` }
        : {}),
    },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to sync ${scheduleId} (${res.status}): ${body}`);
  }
}

async function deleteSchedule(
  qstashUrl: string,
  qstashToken: string,
  scheduleId: string,
): Promise<void> {
  const res = await fetch(
    `${qstashUrl.replace(/\/$/, '')}/v2/schedules/${encodeURIComponent(scheduleId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${qstashToken}` },
    },
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to delete stale schedule ${scheduleId} (${res.status}): ${body}`);
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const dryRunRequested = args.has('--dry-run');
  const shouldPrune = args.has('--prune');

  const jobs = listRegisteredJobs();
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').trim();
  const qstashUrl = (process.env.QSTASH_URL || 'https://qstash.upstash.io').trim();
  const qstashToken = (process.env.QSTASH_TOKEN || '').trim();
  const cronSecret = (process.env.CRON_SECRET || '').trim();

  const isDryRun = dryRunRequested || !qstashToken;

  console.log(`FinFlow QStash Job Sync (${jobs.length} registered job(s))`);
  console.log(`Target APP_URL: ${appUrl}`);

  if (isDryRun) {
    console.log(
      dryRunRequested
        ? 'Mode: DRY RUN (--dry-run)'
        : 'Mode: DRY RUN (set QSTASH_TOKEN to push live schedules)',
    );
    for (const job of jobs) {
      const id = toScheduleId(job.name);
      console.log(`  - [DRY RUN] ${id} | ${job.schedule.padEnd(14)} -> ${appUrl}/api/jobs/${job.name}`);
    }
    return;
  }

  const desiredIds = new Set<string>();
  for (const job of jobs) {
    const id = toScheduleId(job.name);
    desiredIds.add(id);
    await upsertSchedule({
      qstashUrl,
      qstashToken,
      appUrl,
      cronSecret,
      jobName: job.name,
      schedule: job.schedule,
    });
    console.log(`  - [SYNCED] ${id} | ${job.schedule.padEnd(14)} -> ${appUrl}/api/jobs/${job.name}`);
  }

  if (shouldPrune) {
    const existing = await listExistingSchedules(qstashUrl, qstashToken);
    for (const item of existing) {
      if (item.scheduleId.startsWith(QSTASH_ID_PREFIX) && !desiredIds.has(item.scheduleId)) {
        await deleteSchedule(qstashUrl, qstashToken, item.scheduleId);
        console.log(`  - [PRUNED] ${item.scheduleId}`);
      }
    }
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`jobs:sync failed: ${message}`);
  process.exit(1);
});
