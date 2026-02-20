import { getRequestContext } from '@/lib/request-context';
import { scrubSecretStrings } from '@/lib/sanitize';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  requestId?: string;
  context?: Record<string, unknown>;
}

const REDACTED_KEYS = new Set([
  'password',
  'pass',
  'secret',
  'token',
  'authorization',
  'cookie',
  'apikey',
  'api_key',
  'gemini_api_keys',
  'xai_api_key',
  'nvidia_api_key',
  'mongodb_uri',
  'smtp_pass',
  'auth_secret',
  'cron_secret',
  'encryption_key',
  'vapid_private_key',
  'upstash_redis_rest_token',
  'blob_read_write_token',
  's3_access_key_id',
  's3_secret_access_key',
  'google_client_secret',
  'refreshtoken',
  'refresh_token',
  'encryptedrefreshtoken',
  'totpsecret',
  'encryptedtotpsecret',
  'backupcodes',
  'accountnumber',
  'cardnumber',
  'cvv',
  'pan',
  'ssn',
]);

/**
 * Recursively redacts sensitive credential and financial PII keys before writing logs,
 * and scrubs embedded API keys / connection strings from error messages.
 */
function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    return scrubSecretStrings(value);
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: scrubSecretStrings(value.message),
      ...(process.env.NODE_ENV !== 'production' && value.stack
        ? { stack: scrubSecretStrings(value.stack) }
        : {}),
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }

  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      const normalizedKey = key.toLowerCase();
      if (
        REDACTED_KEYS.has(normalizedKey) ||
        normalizedKey.includes('secret') ||
        normalizedKey.includes('password') ||
        normalizedKey.endsWith('token')
      ) {
        clean[key] = '[REDACTED]';
      } else {
        clean[key] = redactValue(val, depth + 1);
      }
    }
    return clean;
  }

  return value;
}

function emit(level: LogLevel, message: string, context?: Record<string, unknown>): void {
  if (level === 'debug' && process.env.NODE_ENV === 'production') {
    return;
  }

  const reqCtx = getRequestContext();
  const requestId =
    (typeof context?.requestId === 'string' ? context.requestId : undefined) ??
    reqCtx?.requestId;

  const entry: LogEntry = {
    level,
    message: scrubSecretStrings(message),
    timestamp: new Date().toISOString(),
    ...(requestId ? { requestId } : {}),
    ...(context ? { context: redactValue(context) as Record<string, unknown> } : {}),
  };

  const payload = JSON.stringify(entry);
  if (typeof process !== 'undefined' && process.stdout && process.stderr) {
    if (level === 'error' || level === 'warn') {
      process.stderr.write(`${payload}\n`);
    } else {
      process.stdout.write(`${payload}\n`);
    }
  }
}

export const logger = {
  debug: (message: string, context?: Record<string, unknown>) => emit('debug', message, context),
  info: (message: string, context?: Record<string, unknown>) => emit('info', message, context),
  warn: (message: string, context?: Record<string, unknown>) => emit('warn', message, context),
  error: (message: string, context?: Record<string, unknown>) => emit('error', message, context),
  metric: (name: string, fields: Record<string, unknown>) =>
    emit('info', `metric:${name}`, { metric: name, ...fields }),
};
