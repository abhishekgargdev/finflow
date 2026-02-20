import crypto from 'node:crypto';
import { z } from 'zod';

const optionalNonEmptyString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const optionalUrl = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .pipe(z.string().url().optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z
    .string()
    .trim()
    .optional()
    .transform((value) => {
      if (!value) return 'http://localhost:3000';
      try {
        new URL(value);
        return value;
      } catch {
        return 'http://localhost:3000';
      }
    }),

  // Database
  MONGODB_URI: optionalNonEmptyString,

  // Upstash Redis
  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalNonEmptyString,

  // SMTP / Email
  SMTP_HOST: optionalNonEmptyString,
  SMTP_PORT: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? Number(value) : 587))
    .pipe(z.number().int().min(1).max(65535)),
  SMTP_USER: optionalNonEmptyString,
  SMTP_PASS: optionalNonEmptyString,
  EMAIL_FROM: z.string().trim().default('FinFlow <no-reply@finflow.app>'),

  // Auth & Cron
  AUTH_SECRET: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .pipe(z.string().min(32, 'AUTH_SECRET must be at least 32 characters').optional()),
  CRON_SECRET: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .pipe(z.string().min(16, 'CRON_SECRET must be at least 16 characters').optional()),

  // AI Providers (server-only)
  GEMINI_API_KEYS: z
    .string()
    .optional()
    .transform((raw) =>
      raw
        ? raw
            .split(',')
            .map((key) => key.trim())
            .filter((key) => key.length > 0 && !key.startsWith('key'))
        : [],
    ),
  GEMINI_API_KEY: optionalNonEmptyString,
  GROK_API_KEY: optionalNonEmptyString,
  NVIDIA_API_KEY: optionalNonEmptyString,

  // Google OAuth / Sheets & Token Encryption
  GOOGLE_CLIENT_ID: optionalNonEmptyString,
  GOOGLE_CLIENT_SECRET: optionalNonEmptyString,
  ENCRYPTION_KEY: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .pipe(z.string().min(32, 'ENCRYPTION_KEY must be at least 32 characters').optional()),

  // Optional Market Data & News Providers
  ALPHA_VANTAGE_API_KEY: optionalNonEmptyString,
  FINNHUB_API_KEY: optionalNonEmptyString,
  TWELVE_DATA_API_KEY: optionalNonEmptyString,
  COINGECKO_API_KEY: optionalNonEmptyString,
  NEWS_API_KEY: optionalNonEmptyString,

  // Cloudinary Unified Media Service (API secret is strictly server-side)
  CLOUDINARY_CLOUD_NAME: optionalNonEmptyString,
  CLOUDINARY_API_KEY: optionalNonEmptyString,
  CLOUDINARY_API_SECRET: optionalNonEmptyString,
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: optionalNonEmptyString,

  // Optional File Storage (Vercel Blob or S3-compatible) & Virus Scan Webhook
  BLOB_READ_WRITE_TOKEN: optionalNonEmptyString,
  S3_ENDPOINT: optionalUrl,
  S3_BUCKET: optionalNonEmptyString,
  S3_REGION: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : 'auto')),
  S3_ACCESS_KEY_ID: optionalNonEmptyString,
  S3_SECRET_ACCESS_KEY: optionalNonEmptyString,
  VIRUS_SCAN_WEBHOOK_URL: optionalUrl,

  // Optional Web Push (VAPID)
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: optionalNonEmptyString,
  VAPID_PRIVATE_KEY: optionalNonEmptyString,
  VAPID_SUBJECT: z.string().trim().default('mailto:support@finflow.app'),

  // Public Marketing, Contact, Admin Bootstrap & Feature Flags
  ADMIN_EMAIL: optionalNonEmptyString,
  CONTACT_OWNER_EMAIL: optionalNonEmptyString,
  NEXT_PUBLIC_SHOW_PRICING: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value === undefined || value === '' ? true : value !== 'false')),
  NEXT_PUBLIC_ANALYTICS_ID: optionalNonEmptyString,

  // Optional Bot Protection (Cloudflare Turnstile) & Observability
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: optionalNonEmptyString,
  TURNSTILE_SECRET_KEY: optionalNonEmptyString,
  SENTRY_DSN: optionalUrl,
  SLOW_QUERY_THRESHOLD_MS: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? Number(value) : 200))
    .pipe(z.number().int().min(10).max(30_000)),

  // Optional Upstash QStash (External Cron / Scheduled Job Sync via pnpm jobs:sync)
  QSTASH_URL: optionalUrl,
  QSTASH_TOKEN: optionalNonEmptyString,
  QSTASH_CURRENT_SIGNING_KEY: optionalNonEmptyString,
  QSTASH_NEXT_SIGNING_KEY: optionalNonEmptyString,
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;
let ephemeralAuthSecret: string | null = null;
let ephemeralEncryptionKey: string | null = null;

/**
 * Parses and caches process.env using Zod.
 * Uses graceful defaults for build-time static analysis while enforcing strict
 * types and format validation whenever environment values are present.
 */
export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

/**
 * Resets the cached parsed environment object (used by automated tests when toggling env vars).
 */
export function clearEnvCache(): void {
  cachedEnv = null;
}

/**
 * Returns the resolved list of rotating Gemini API keys (up to 6),
 * falling back to the single GEMINI_API_KEY if GEMINI_API_KEYS is empty.
 */
export function getGeminiApiKeys(): string[] {
  const current = getEnv();
  if (current.GEMINI_API_KEYS.length > 0) {
    return current.GEMINI_API_KEYS.slice(0, 6);
  }
  if (current.GEMINI_API_KEY && current.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
    return [current.GEMINI_API_KEY];
  }
  return [];
}

/**
 * Returns AUTH_SECRET from environment or an ephemeral per-process CSPRNG secret
 * in non-production environments so local preview boots safely without hardcoded keys.
 */
export function getAuthSecret(): string {
  const current = getEnv();
  if (current.AUTH_SECRET) {
    return current.AUTH_SECRET;
  }
  if (current.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET is required in production environments.');
  }
  if (!ephemeralAuthSecret) {
    ephemeralAuthSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralAuthSecret;
}

/**
 * Returns ENCRYPTION_KEY for AES-256-GCM encryption of stored third-party tokens.
 * In production, ENCRYPTION_KEY is mandatory; in development/test, falls back to an
 * in-memory CSPRNG key so local tests and preview never rely on hardcoded secrets.
 */
export function getEncryptionKeyMaterial(): string {
  const current = getEnv();
  if (current.ENCRYPTION_KEY) {
    return current.ENCRYPTION_KEY;
  }
  if (current.NODE_ENV === 'production') {
    throw new Error('ENCRYPTION_KEY is required in production environments.');
  }
  if (!ephemeralEncryptionKey) {
    ephemeralEncryptionKey = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralEncryptionKey;
}

/**
 * Asserts that a specific environment variable is configured before invoking
 * the backing service (e.g. MongoDB, SMTP, Upstash).
 */
export function requireEnvKey<K extends keyof Env>(key: K): NonNullable<Env[K]> {
  const current = getEnv();
  const value = current[key];
  if (value === undefined || value === null || value === '') {
    throw new Error(`Missing required environment variable: ${String(key)}`);
  }
  return value;
}

export const env = getEnv();
