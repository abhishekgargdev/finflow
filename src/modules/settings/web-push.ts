import * as webpush from 'web-push';
import { getEnv } from '@/config/env';
import { ExternalServiceError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';

let vapidConfigured = false;

export function isWebPushConfigured(): boolean {
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = getEnv();
  return Boolean(NEXT_PUBLIC_VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
}

export function getPublicVapidKey(): string | null {
  return getEnv().NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null;
}

/**
 * Validates that a browser push subscription endpoint is a public HTTPS URL
 * (blocks localhost, private IPs, and non-HTTPS schemes).
 */
export function validatePushEndpointUrl(rawEndpoint: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawEndpoint);
  } catch {
    throw new ValidationError('Invalid Web Push subscription endpoint URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new ValidationError('Web Push subscription endpoint must use HTTPS.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new ValidationError('Web Push endpoint host is not allowed.');
  }

  return parsed.toString();
}

export interface WebPushDispatchResult {
  delivered: boolean;
  expired: boolean;
  statusCode?: number;
}

/**
 * Dispatches a VAPID-signed Web Push notification to a browser subscription.
 * Returns `{ expired: true }` on HTTP 404/410 so callers can prune stale subscriptions.
 */
export async function sendWebPushNotification(
  subscription: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  },
  payload: {
    title: string;
    body: string;
    url?: string;
    tag?: string;
    severity?: string;
    notificationId?: string;
  },
): Promise<WebPushDispatchResult> {
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = getEnv();
  if (!NEXT_PUBLIC_VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    throw new ExternalServiceError(
      'Web Push',
      'Web Push VAPID keys are not configured (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).',
    );
  }

  if (!vapidConfigured) {
    webpush.setVapidDetails(VAPID_SUBJECT, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    vapidConfigured = true;
  }

  const safeEndpoint = validatePushEndpointUrl(subscription.endpoint);

  try {
    const response = await webpush.sendNotification(
      {
        endpoint: safeEndpoint,
        keys: subscription.keys,
      },
      JSON.stringify({
        title: payload.title,
        body: payload.body,
        url: payload.url && payload.url.startsWith('/') ? payload.url : '/',
        tag: payload.tag,
        severity: payload.severity ?? 'info',
        notificationId: payload.notificationId,
      }),
      { TTL: 3600 },
    );

    return {
      delivered: true,
      expired: false,
      statusCode: response.statusCode,
    };
  } catch (error) {
    const statusCode =
      error && typeof error === 'object' && 'statusCode' in error
        ? Number((error as { statusCode?: number }).statusCode)
        : undefined;

    if (statusCode === 404 || statusCode === 410) {
      return { delivered: false, expired: true, statusCode };
    }

    logger.warn('Web Push dispatch failed', { statusCode, error });
    return { delivered: false, expired: false, statusCode };
  }
}
