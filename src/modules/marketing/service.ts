import crypto from 'node:crypto';
import { getEnv } from '@/config/env';
import { ROUTES } from '@/constants/routes';
import {
  buildContactAckTemplate,
  buildContactOwnerNotificationTemplate,
  buildNewsletterConfirmTemplate,
  sendEmail,
} from '@/lib/email';
import { ForbiddenError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { sanitizePlainText } from '@/lib/sanitize';
import { getSiteUrl } from '@/lib/seo';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { marketingRepository } from './repository';
import type {
  AdminOverviewDTO,
  ContactMessageInput,
  ContactSubmissionResult,
  NewsletterSubscribeInput,
  NewsletterSubscribeResult,
} from './schema';

const NEWSLETTER_TOKEN_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

function generateTokenPair(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  return { raw, hash };
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function isSmtpConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

/**
 * Persists a public contact inquiry and dispatches sender acknowledgement + owner notification emails.
 * Silently accepts honeypot bot payloads without persisting or emailing.
 */
export async function submitContactMessage(
  input: ContactMessageInput,
  meta: { ipAddress: string; userAgent: string },
): Promise<ContactSubmissionResult> {
  if (input.website && input.website.trim().length > 0) {
    logger.warn('Blocked contact submission via honeypot field');
    return {
      id: 'filtered',
      deliveredNotification: false,
      message: 'Thanks for reaching out. Your message has been received.',
    };
  }

  const turnstile = await verifyTurnstileToken(input.turnstileToken, meta.ipAddress);
  if (!turnstile.verified) {
    throw new ForbiddenError('Bot verification failed. Please retry.');
  }

  const cleanName = sanitizePlainText(input.name).slice(0, 80);
  const cleanSubject = sanitizePlainText(input.subject).slice(0, 140);
  const cleanMessage = sanitizePlainText(input.message).slice(0, 3000);

  const saved = await marketingRepository.createContactMessage({
    name: cleanName,
    email: input.email,
    subject: cleanSubject,
    message: cleanMessage,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent.slice(0, 240),
  });

  let acknowledgementSent = false;
  let ownerNotified = false;

  if (isSmtpConfigured()) {
    const env = getEnv();
    const appUrl = getSiteUrl();
    const ownerEmail = env.CONTACT_OWNER_EMAIL ?? env.SMTP_USER;

    const ack = buildContactAckTemplate({
      senderName: cleanName,
      subject: cleanSubject,
      appUrl,
    });

    try {
      await sendEmail({
        to: input.email,
        subject: ack.subject,
        html: ack.html,
        text: ack.text,
      });
      acknowledgementSent = true;
    } catch (error) {
      logger.warn('Contact acknowledgement email failed', { error });
    }

    if (ownerEmail) {
      const ownerMail = buildContactOwnerNotificationTemplate({
        senderName: cleanName,
        senderEmail: input.email,
        subject: cleanSubject,
        message: cleanMessage,
        adminUrl: `${appUrl}${ROUTES.ADMIN}`,
      });
      try {
        await sendEmail({
          to: ownerEmail,
          subject: ownerMail.subject,
          html: ownerMail.html,
          text: ownerMail.text,
        });
        ownerNotified = true;
      } catch (error) {
        logger.warn('Contact owner notification email failed', { error });
      }
    }

    await marketingRepository.markContactEmailDelivery(String(saved._id), {
      acknowledgementSent,
      ownerNotified,
    });
  } else {
    logger.info('Contact message stored; SMTP not configured so email dispatch skipped');
  }

  return {
    id: String(saved._id),
    deliveredNotification: acknowledgementSent || ownerNotified,
    message:
      'Thank you! Your message has been saved and a confirmation will be sent to your inbox.',
  };
}

/**
 * Initiates a double opt-in newsletter subscription and dispatches a verification email.
 */
export async function subscribeNewsletter(
  input: NewsletterSubscribeInput,
): Promise<NewsletterSubscribeResult> {
  if (input.website && input.website.trim().length > 0) {
    logger.warn('Blocked newsletter subscription via honeypot field');
    return {
      status: 'pending_confirmation',
      message: 'Please check your inbox to confirm your FinFlow newsletter subscription.',
    };
  }

  const existing = await marketingRepository.findSubscriberByEmail(input.email);
  if (existing && existing.status === 'active') {
    return {
      status: 'already_subscribed',
      message: 'You are already subscribed to FinFlow updates.',
    };
  }

  const confirmPair = generateTokenPair();
  const unsubscribePair = generateTokenPair();
  const expiresAt = new Date(Date.now() + NEWSLETTER_TOKEN_TTL_MS);

  await marketingRepository.upsertPendingSubscriber({
    email: input.email,
    source: input.source,
    confirmTokenHash: confirmPair.hash,
    confirmTokenExpiresAt: expiresAt,
    unsubscribeTokenHash: unsubscribePair.hash,
  });

  if (isSmtpConfigured()) {
    const appUrl = getSiteUrl();
    const confirmUrl = `${appUrl}${ROUTES.NEWSLETTER_CONFIRM}?token=${encodeURIComponent(confirmPair.raw)}`;
    const unsubscribeUrl = `${appUrl}${ROUTES.NEWSLETTER_UNSUBSCRIBE}?token=${encodeURIComponent(unsubscribePair.raw)}`;
    const template = buildNewsletterConfirmTemplate({ confirmUrl, unsubscribeUrl });

    try {
      await sendEmail({
        to: input.email,
        subject: template.subject,
        html: template.html,
        text: template.text,
      });
    } catch (error) {
      logger.warn('Newsletter confirmation email dispatch failed', { error });
    }
  } else {
    logger.info('Pending newsletter subscriber stored; SMTP not configured');
  }

  return {
    status: 'pending_confirmation',
    message: 'Almost done — check your inbox for a confirmation link to activate updates.',
  };
}

/**
 * Completes double opt-in newsletter verification using a single-use token.
 */
export async function confirmNewsletterSubscription(rawToken: string): Promise<{ email: string }> {
  const tokenHash = hashToken(rawToken);
  const confirmed = await marketingRepository.confirmSubscriberByTokenHash(tokenHash);
  if (!confirmed) {
    throw new ValidationError('This confirmation link is invalid or has expired.');
  }
  return { email: confirmed.email };
}

/**
 * Unsubscribes a newsletter recipient using their unique unsubscribe token.
 */
export async function unsubscribeNewsletter(rawToken: string): Promise<{ email: string }> {
  const tokenHash = hashToken(rawToken);
  const updated = await marketingRepository.unsubscribeByTokenHash(tokenHash);
  if (!updated) {
    throw new ValidationError('This unsubscribe link is invalid or already inactive.');
  }
  return { email: updated.email };
}

/**
 * Returns admin-only marketing & platform summary metrics.
 */
export async function getAdminOverview(role: 'user' | 'admin'): Promise<AdminOverviewDTO> {
  if (role !== 'admin') {
    throw new ForbiddenError('Administrator privileges are required for this endpoint.');
  }
  return marketingRepository.getAdminSummary();
}
