import { getEnv } from '@/config/env';
import { logger } from '@/lib/logger';
import { scrubSecretStrings } from '@/lib/sanitize';

export interface ErrorReportContext {
  requestId?: string;
  userId?: string;
  route?: string;
  method?: string;
  statusCode?: number;
  tags?: Record<string, string>;
}

interface ParsedSentryDsn {
  endpoint: string;
  publicKey: string;
}

function parseSentryDsn(dsn: string): ParsedSentryDsn | null {
  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    if (!parsed.username || !projectId) return null;
    return {
      endpoint: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
      publicKey: parsed.username,
    };
  } catch {
    return null;
  }
}

/**
 * Lightweight, zero-dependency error reporting adapter supporting optional Sentry ingestion.
 * Never throws or blocks request responses; scrubs secret patterns before emitting.
 */
export async function captureServerException(
  error: unknown,
  context: ErrorReportContext = {},
): Promise<{ reported: boolean }> {
  const err = error instanceof Error ? error : new Error(String(error));
  const safeMessage = scrubSecretStrings(err.message);
  const dsn = getEnv().SENTRY_DSN;

  if (!dsn) {
    logger.debug('Error reporting skipped (SENTRY_DSN not configured)', {
      requestId: context.requestId,
      route: context.route,
    });
    return { reported: false };
  }

  const parsed = parseSentryDsn(dsn);
  if (!parsed) {
    logger.warn('Invalid SENTRY_DSN format; skipping error report');
    return { reported: false };
  }

  const eventId = crypto.randomUUID().replace(/-/g, '');
  const nowSec = Math.floor(Date.now() / 1000);

  const envelopeHeader = JSON.stringify({
    event_id: eventId,
    sent_at: new Date().toISOString(),
    dsn,
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const eventPayload = JSON.stringify({
    event_id: eventId,
    timestamp: nowSec,
    level: 'error',
    platform: 'node',
    environment: getEnv().NODE_ENV,
    exception: {
      values: [
        {
          type: err.name || 'Error',
          value: safeMessage,
        },
      ],
    },
    tags: {
      requestId: context.requestId ?? 'unknown',
      route: context.route ?? 'unknown',
      method: context.method ?? 'UNKNOWN',
      ...(context.statusCode ? { statusCode: String(context.statusCode) } : {}),
      ...context.tags,
    },
    ...(context.userId ? { user: { id: context.userId } } : {}),
  });

  const body = `${envelopeHeader}\n${itemHeader}\n${eventPayload}\n`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const response = await fetch(parsed.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=finflow/1.9, sentry_key=${parsed.publicKey}`,
      },
      body,
      signal: controller.signal,
    });
    clearTimeout(timer);
    return { reported: response.ok };
  } catch (reportErr) {
    logger.warn('Failed to dispatch error envelope to Sentry', {
      requestId: context.requestId,
      error: reportErr,
    });
    return { reported: false };
  }
}
