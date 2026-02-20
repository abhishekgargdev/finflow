import { getEnv } from '@/config/env';
import { ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';

export interface TurnstileVerifyResult {
  enforced: boolean;
  verified: boolean;
}

/**
 * Verifies an optional Cloudflare Turnstile bot-protection token on public signup/contact forms.
 * Passes cleanly when TURNSTILE_SECRET_KEY is not configured; enforces verification when set.
 */
export async function verifyTurnstileToken(
  token: string | undefined | null,
  remoteIp?: string,
): Promise<TurnstileVerifyResult> {
  const secret = getEnv().TURNSTILE_SECRET_KEY;
  if (!secret) {
    return { enforced: false, verified: true };
  }

  const trimmed = token?.trim();
  if (!trimmed) {
    throw new ValidationError('Please complete the human verification check and try again.');
  }

  try {
    const formData = new URLSearchParams();
    formData.set('secret', secret);
    formData.set('response', trimmed);
    if (remoteIp && remoteIp !== 'unknown') {
      formData.set('remoteip', remoteIp);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      logger.warn('Cloudflare Turnstile siteverify HTTP error', { status: response.status });
      throw new ValidationError('Bot verification service is temporarily unavailable. Please retry.');
    }

    const result = (await response.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!result.success) {
      logger.warn('Turnstile verification failed', { codes: result['error-codes'] ?? [] });
      throw new ValidationError('Verification check failed or expired. Please try again.');
    }

    return { enforced: true, verified: true };
  } catch (error) {
    if (error instanceof ValidationError) {
      throw error;
    }
    logger.warn('Turnstile verification request failed', { error });
    throw new ValidationError('Could not complete verification check. Please try again.');
  }
}
