export interface JobExecutionContext {
  jobName: string;
  requestId: string;
  now: Date;
  payload?: Record<string, unknown>;
}

export interface JobDefinition {
  name: string;
  schedule: string;
  description: string;
  lockTtlSeconds: number;
  handler: (ctx: JobExecutionContext) => Promise<Record<string, unknown> | void>;
}

const jobRegistry = new Map<string, JobDefinition>();

/**
 * Registers a named scheduled job definition with cron cadence, distributed lock TTL,
 * and execution handler. Can be safely called across hot reloads.
 */
export function defineJob(definition: JobDefinition): JobDefinition {
  jobRegistry.set(definition.name, definition);
  return definition;
}

export function getRegisteredJob(name: string): JobDefinition | undefined {
  return jobRegistry.get(name);
}

export function listRegisteredJobs(): JobDefinition[] {
  return Array.from(jobRegistry.values());
}
