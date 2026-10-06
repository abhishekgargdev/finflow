import { APP_CONFIG } from '@/constants/app';
import {
  NOTIFICATION_TYPE_META,
  type NotificationSeverity,
  type NotificationType,
} from '@/constants/notifications';
import { ROUTES } from '@/constants/routes';
import { renderEmailLayout } from '@/lib/email';
import type { GroupedDigestSection } from './calculations';

const SEVERITY_PREFIX: Record<NotificationSeverity, string> = {
  critical: '[Action Required]',
  warning: '[Heads Up]',
  success: '[Update]',
  info: '',
};

/**
 * Builds an HTML + plain-text email for a single real-time FinFlow notification.
 */
export function buildNotificationEmailTemplate(input: {
  userName: string;
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  body: string;
  appUrl: string;
  link: string | null;
}): { subject: string; html: string; text: string } {
  const meta = NOTIFICATION_TYPE_META[input.type];
  const baseUrl = input.appUrl.replace(/\/$/, '');
  const targetPath = input.link ?? meta.defaultLink;
  const ctaUrl = `${baseUrl}${targetPath}`;
  const settingsUrl = `${baseUrl}${ROUTES.SETTINGS}?tab=notifications`;
  const prefix = SEVERITY_PREFIX[input.severity];
  const subject = prefix
    ? `${prefix} ${input.title} — ${APP_CONFIG.NAME}`
    : `${input.title} — ${APP_CONFIG.NAME}`;

  const rendered = renderEmailLayout({
    title: subject,
    preheader: input.body.slice(0, 140),
    heading: input.title,
    bodyParagraphs: [
      `Hi ${input.userName || 'there'},`,
      input.body,
      `Category: ${meta.label} · Manage email preferences or switch to daily digest anytime at ${settingsUrl}.`,
    ],
    ctaLabel: 'Open in FinFlow',
    ctaUrl,
    footerNote: `You received this ${meta.label.toLowerCase()} email from ${APP_CONFIG.NAME}.`,
  });

  return { subject, ...rendered };
}

/**
 * Builds a batched daily digest email grouping all deferred/digest notifications for the user.
 */
export function buildDailyNotificationDigestTemplate(input: {
  userName: string;
  dateLabel: string;
  totalCount: number;
  sections: readonly GroupedDigestSection[];
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const baseUrl = input.appUrl.replace(/\/$/, '');
  const notificationsUrl = `${baseUrl}${ROUTES.NOTIFICATIONS}`;

  const paragraphs: string[] = [
    `Hi ${input.userName || 'there'},`,
    `Here is your daily FinFlow digest for ${input.dateLabel} covering ${input.totalCount} update${input.totalCount === 1 ? '' : 's'}.`,
  ];

  for (const section of input.sections) {
    const bullets = section.items
      .slice(0, 5)
      .map((item) => `• ${item.title} — ${item.body}`)
      .join(' | ');
    const overflow =
      section.items.length > 5 ? ` (+${section.items.length - 5} more in FinFlow)` : '';
    paragraphs.push(`${section.label} (${section.count}): ${bullets}${overflow}`);
  }

  const subject = `Your FinFlow Daily Digest (${input.totalCount} update${input.totalCount === 1 ? '' : 's'}) — ${input.dateLabel}`;
  const rendered = renderEmailLayout({
    title: subject,
    preheader: `${input.totalCount} financial updates grouped in your FinFlow daily digest.`,
    heading: `Daily Digest · ${input.dateLabel}`,
    bodyParagraphs: paragraphs,
    ctaLabel: 'Review All Notifications',
    ctaUrl: notificationsUrl,
    footerNote: `Sent because your email alerts are set to Daily Digest or queued during Quiet Hours.`,
  });

  return { subject, ...rendered };
}

/**
 * Builds a weekly financial and notification summary email for the user.
 */
export function buildWeeklyNotificationSummaryTemplate(input: {
  userName: string;
  weekLabel: string;
  formattedIncome: string;
  formattedExpenses: string;
  formattedNetSavings: string;
  unreadAlertsCount: number;
  highlights: readonly string[];
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const baseUrl = input.appUrl.replace(/\/$/, '');
  const dashboardUrl = `${baseUrl}${ROUTES.DASHBOARD}`;

  const paragraphs: string[] = [
    `Hi ${input.userName || 'there'},`,
    `Here is your weekly FinFlow financial summary for ${input.weekLabel}.`,
    `7-Day Snapshot — Income: ${input.formattedIncome} · Expenses: ${input.formattedExpenses} · Net Savings: ${input.formattedNetSavings}.`,
  ];

  if (input.unreadAlertsCount > 0) {
    paragraphs.push(
      `You currently have ${input.unreadAlertsCount} unread notification${input.unreadAlertsCount === 1 ? '' : 's'} waiting in your FinFlow inbox.`,
    );
  }

  if (input.highlights.length > 0) {
    paragraphs.push(`Key alerts this week: ${input.highlights.slice(0, 4).join(' · ')}`);
  }

  const subject = `Your Weekly FinFlow Summary — ${input.weekLabel}`;
  const rendered = renderEmailLayout({
    title: subject,
    preheader: `Income ${input.formattedIncome}, Expenses ${input.formattedExpenses}, Net ${input.formattedNetSavings}.`,
    heading: `Weekly Summary · ${input.weekLabel}`,
    bodyParagraphs: paragraphs,
    ctaLabel: 'Open FinFlow Dashboard',
    ctaUrl: dashboardUrl,
    footerNote: `Adjust weekly summary preferences anytime in Settings → Notifications.`,
  });

  return { subject, ...rendered };
}
