import nodemailer, { type Transporter } from 'nodemailer';
import { getEnv, requireEnvKey } from '@/config/env';
import { APP_CONFIG } from '@/constants/app';
import { ExternalServiceError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { recordEmailDeliveryLog } from '@/modules/admin/telemetry';

let cachedTransport: Transporter | null = null;

function getTransporter(): Transporter {
  if (cachedTransport) {
    return cachedTransport;
  }

  const host = requireEnvKey('SMTP_HOST');
  const user = requireEnvKey('SMTP_USER');
  const pass = requireEnvKey('SMTP_PASS');
  const { SMTP_PORT } = getEnv();

  cachedTransport = nodemailer.createTransport({
    host,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    auth: { user, pass },
  });

  return cachedTransport;
}

/**
 * Escapes untrusted text before injecting into HTML email templates.
 */
export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailLayoutParams {
  title: string;
  preheader: string;
  heading: string;
  bodyParagraphs: readonly string[];
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}

/**
 * Renders a branded FinFlow HTML email using pure TypeScript template functions.
 * All dynamic strings are HTML-escaped to prevent injection inside email clients.
 */
export function renderEmailLayout(params: EmailLayoutParams): { html: string; text: string } {
  const safeTitle = escapeHtml(params.title);
  const safePreheader = escapeHtml(params.preheader);
  const safeHeading = escapeHtml(params.heading);
  const safeParagraphs = params.bodyParagraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px;color:#cbd5e1;font-size:15px;line-height:1.6;">${escapeHtml(paragraph)}</p>`,
    )
    .join('');

  const safeCtaUrl =
    params.ctaUrl && /^https?:\/\//i.test(params.ctaUrl) ? escapeHtml(params.ctaUrl) : null;
  const ctaMarkup =
    params.ctaLabel && safeCtaUrl
      ? `<div style="margin:24px 0;"><a href="${safeCtaUrl}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#2563eb;color:#ffffff;font-weight:600;font-size:14px;text-decoration:none;">${escapeHtml(params.ctaLabel)}</a></div>`
      : '';

  const footerText = escapeHtml(
    params.footerNote ?? `Sent by ${APP_CONFIG.NAME}. You can manage notification settings anytime.`,
  );

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:24px;background:#070d1b;font-family:Rubik,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;">
  <span style="display:none;max-height:0;overflow:hidden;">${safePreheader}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#0f172a;border:1px solid #1e293b;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px;border-bottom:1px solid #1e293b;">
        <span style="font-size:18px;font-weight:700;color:#f8fafc;letter-spacing:-0.02em;">${escapeHtml(APP_CONFIG.NAME)}</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 16px;font-size:22px;font-weight:600;color:#f8fafc;">${safeHeading}</h1>
        ${safeParagraphs}
        ${ctaMarkup}
      </td>
    </tr>
    <tr>
      <td style="padding:18px 28px;background:#091022;border-top:1px solid #1e293b;color:#64748b;font-size:12px;line-height:1.5;">
        ${footerText}
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    params.heading,
    '',
    ...params.bodyParagraphs,
    ...(params.ctaLabel && safeCtaUrl ? ['', `${params.ctaLabel}: ${params.ctaUrl}`] : []),
    '',
    params.footerNote ?? `Sent by ${APP_CONFIG.NAME}.`,
  ];

  return { html, text: textLines.join('\n') };
}

export function buildBudgetAlertTemplate(input: {
  userName: string;
  categoryName: string;
  percentUsed: number;
  dashboardUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: `Budget Alert: ${input.categoryName}`,
    preheader: `You have reached ${input.percentUsed}% of your ${input.categoryName} budget.`,
    heading: `${input.categoryName} budget at ${input.percentUsed}%`,
    bodyParagraphs: [
      `Hi ${input.userName},`,
      `Your spending in ${input.categoryName} has reached ${input.percentUsed}% of your monthly limit.`,
      'Review recent transactions in FinFlow to stay aligned with your cash flow targets.',
    ],
    ctaLabel: 'Review Budget',
    ctaUrl: input.dashboardUrl,
  });

  return {
    subject: `FinFlow Alert: ${input.categoryName} at ${input.percentUsed}%`,
    ...rendered,
  };
}

export function buildGroupInviteTemplate(input: {
  inviterName: string;
  inviteeName: string;
  groupName: string;
  inviteUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: `Join "${input.groupName}" on FinFlow`,
    preheader: `${input.inviterName} invited you to split expenses in ${input.groupName}.`,
    heading: `You're invited to ${input.groupName}`,
    bodyParagraphs: [
      `Hi ${input.inviteeName},`,
      `${input.inviterName} invited you to collaborate and split shared expenses in "${input.groupName}" on FinFlow.`,
      'Accept the invitation below to view balances, add shared bills, and settle up in one place. This invite link expires in 7 days.',
    ],
    ctaLabel: 'Accept Group Invite',
    ctaUrl: input.inviteUrl,
  });

  return {
    subject: `${input.inviterName} invited you to "${input.groupName}" on FinFlow`,
    ...rendered,
  };
}

export function buildGroupReminderTemplate(input: {
  senderName: string;
  recipientName: string;
  creditorName: string;
  groupName: string;
  formattedAmount: string;
  note?: string;
  groupUrl: string;
}): { subject: string; html: string; text: string } {
  const paragraphs = [
    `Hi ${input.recipientName},`,
    `${input.senderName} sent a friendly settlement reminder for "${input.groupName}".`,
    `Current suggested settlement: ${input.formattedAmount} payable to ${input.creditorName}.`,
  ];
  if (input.note && input.note.trim().length > 0) {
    paragraphs.push(`Note from ${input.senderName}: "${input.note.trim()}"`);
  }

  const rendered = renderEmailLayout({
    title: `Settlement Reminder: ${input.groupName}`,
    preheader: `Reminder: ${input.formattedAmount} due to ${input.creditorName} in ${input.groupName}.`,
    heading: `Friendly reminder: ${input.formattedAmount}`,
    bodyParagraphs: paragraphs,
    ctaLabel: 'View Group Balances',
    ctaUrl: input.groupUrl,
  });

  return {
    subject: `FinFlow Reminder: ${input.formattedAmount} in "${input.groupName}"`,
    ...rendered,
  };
}

export function buildLoanOverdueOwnerTemplate(input: {
  ownerName: string;
  counterpartyName: string;
  direction: 'lent' | 'borrowed';
  formattedOutstanding: string;
  dueDateLabel: string;
  daysOverdue: number;
  loanUrl: string;
}): { subject: string; html: string; text: string } {
  const actionLine =
    input.direction === 'lent'
      ? `${input.counterpartyName} still owes you ${input.formattedOutstanding} (due ${input.dueDateLabel}, ${input.daysOverdue} day${input.daysOverdue === 1 ? '' : 's'} overdue).`
      : `Your repayment of ${input.formattedOutstanding} to ${input.counterpartyName} was due on ${input.dueDateLabel} (${input.daysOverdue} day${input.daysOverdue === 1 ? '' : 's'} overdue).`;

  const rendered = renderEmailLayout({
    title: `Overdue Loan Alert: ${input.counterpartyName}`,
    preheader: `${input.formattedOutstanding} ${input.direction === 'lent' ? 'receivable from' : 'payable to'} ${input.counterpartyName} is overdue.`,
    heading: `Overdue ${input.direction === 'lent' ? 'Receivable' : 'Loan Repayment'}: ${input.formattedOutstanding}`,
    bodyParagraphs: [
      `Hi ${input.ownerName},`,
      actionLine,
      'Open FinFlow to record a partial/full payment, update the due date, or send a friendly reminder.',
    ],
    ctaLabel: 'Review Loan in FinFlow',
    ctaUrl: input.loanUrl,
  });

  return {
    subject: `FinFlow Alert: ${input.formattedOutstanding} ${input.direction === 'lent' ? 'from' : 'to'} ${input.counterpartyName} is overdue`,
    ...rendered,
  };
}

export function buildLoanReminderCounterpartyTemplate(input: {
  senderName: string;
  counterpartyName: string;
  formattedOutstanding: string;
  dueDateLabel: string | null;
  note?: string;
}): { subject: string; html: string; text: string } {
  const paragraphs = [
    `Hi ${input.counterpartyName},`,
    `${input.senderName} sent a friendly reminder regarding the outstanding balance of ${input.formattedOutstanding}.`,
  ];
  if (input.dueDateLabel) {
    paragraphs.push(`Reference due date: ${input.dueDateLabel}.`);
  }
  if (input.note && input.note.trim().length > 0) {
    paragraphs.push(`Note from ${input.senderName}: "${input.note.trim()}"`);
  }
  paragraphs.push('Please reach out directly once settled so records can be updated.');

  const rendered = renderEmailLayout({
    title: `Friendly Payment Reminder from ${input.senderName}`,
    preheader: `Reminder for outstanding amount ${input.formattedOutstanding}.`,
    heading: `Friendly Reminder: ${input.formattedOutstanding}`,
    bodyParagraphs: paragraphs,
  });

  return {
    subject: `Friendly reminder from ${input.senderName}: ${input.formattedOutstanding}`,
    ...rendered,
  };
}

export function buildInvestmentLossAlertTemplate(input: {
  ownerName: string;
  symbol: string;
  holdingName: string;
  dropPercent: number;
  thresholdPercent: number;
  formattedCurrentPrice: string;
  formattedAvgPrice: string;
  holdingUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: `FinFlow Price Alert: ${input.symbol}`,
    preheader: `${input.holdingName} (${input.symbol}) is down ${input.dropPercent.toFixed(2)}%.`,
    heading: `${input.symbol} dropped ${input.dropPercent.toFixed(2)}%`,
    bodyParagraphs: [
      `Hi ${input.ownerName},`,
      `Your holding ${input.holdingName} (${input.symbol}) has moved ${input.dropPercent.toFixed(2)}% below your average buy price (${input.formattedAvgPrice}), trading around ${input.formattedCurrentPrice}.`,
      `This crossed your configured ${input.thresholdPercent.toFixed(1)}% loss alert threshold.`,
      'Educational information, not financial advice. Review the latest headlines and metrics in FinFlow.',
    ],
    ctaLabel: 'Inspect Holding in FinFlow',
    ctaUrl: input.holdingUrl,
  });

  return {
    subject: `FinFlow Alert: ${input.symbol} down ${input.dropPercent.toFixed(2)}%`,
    ...rendered,
  };
}

export function buildSipReminderTemplate(input: {
  ownerName: string;
  symbol: string;
  holdingName: string;
  formattedSipAmount: string;
  dueDateLabel: string;
  holdingUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: `Upcoming SIP Reminder: ${input.holdingName}`,
    preheader: `SIP of ${input.formattedSipAmount} for ${input.holdingName} is due on ${input.dueDateLabel}.`,
    heading: `SIP Due: ${input.formattedSipAmount}`,
    bodyParagraphs: [
      `Hi ${input.ownerName},`,
      `Your scheduled SIP of ${input.formattedSipAmount} for ${input.holdingName} (${input.symbol}) is due on ${input.dueDateLabel}.`,
      'Open FinFlow to log the executed units and keep your XIRR and portfolio cost basis accurate.',
    ],
    ctaLabel: 'Log SIP in FinFlow',
    ctaUrl: input.holdingUrl,
  });

  return {
    subject: `FinFlow SIP Reminder: ${input.holdingName} (${input.formattedSipAmount})`,
    ...rendered,
  };
}

export function buildMonthlyFinancialReportTemplate(input: {
  ownerName: string;
  monthLabel: string;
  healthScore: number;
  healthBand: string;
  formattedIncome: string;
  formattedExpense: string;
  formattedSavings: string;
  savingsRatePercent: number;
  topInsights: readonly string[];
  advisorUrl: string;
}): { subject: string; html: string; text: string } {
  const paragraphs = [
    `Hi ${input.ownerName},`,
    `Here is your ${input.monthLabel} FinFlow Financial Health Summary. Your health score is ${input.healthScore}/100 (${input.healthBand}).`,
    `Income: ${input.formattedIncome} | Expenses: ${input.formattedExpense} | Net Savings: ${input.formattedSavings} (${input.savingsRatePercent.toFixed(1)}% savings rate).`,
  ];

  if (input.topInsights.length > 0) {
    paragraphs.push(`Key highlights: ${input.topInsights.slice(0, 3).join(' • ')}`);
  }

  paragraphs.push('Educational information, not financial advice.');

  const rendered = renderEmailLayout({
    title: `FinFlow Monthly Health Report — ${input.monthLabel}`,
    preheader: `Financial health score ${input.healthScore}/100 (${input.savingsRatePercent.toFixed(1)}% savings rate).`,
    heading: `${input.monthLabel} Financial Health: ${input.healthScore}/100`,
    bodyParagraphs: paragraphs,
    ctaLabel: 'Open AI Advisor',
    ctaUrl: input.advisorUrl,
  });

  return {
    subject: `FinFlow ${input.monthLabel} Report: Health Score ${input.healthScore}/100`,
    ...rendered,
  };
}

export function buildDocumentExpiryReminderTemplate(input: {
  ownerName: string;
  documentTitle: string;
  documentTypeLabel: string;
  expiryDateLabel: string;
  daysRemaining: number;
  documentsUrl: string;
}): { subject: string; html: string; text: string } {
  const statusLine =
    input.daysRemaining < 0
      ? `Your ${input.documentTypeLabel.toLowerCase()} "${input.documentTitle}" expired ${Math.abs(input.daysRemaining)} day${Math.abs(input.daysRemaining) === 1 ? '' : 's'} ago on ${input.expiryDateLabel}.`
      : input.daysRemaining === 0
        ? `Your ${input.documentTypeLabel.toLowerCase()} "${input.documentTitle}" expires today (${input.expiryDateLabel}).`
        : `Your ${input.documentTypeLabel.toLowerCase()} "${input.documentTitle}" is scheduled to expire in ${input.daysRemaining} day${input.daysRemaining === 1 ? '' : 's'} on ${input.expiryDateLabel}.`;

  const rendered = renderEmailLayout({
    title: `Document Expiry Reminder: ${input.documentTitle}`,
    preheader: statusLine,
    heading:
      input.daysRemaining < 0
        ? `Document Expired: ${input.documentTitle}`
        : `Expiring Soon: ${input.documentTitle}`,
    bodyParagraphs: [
      `Hi ${input.ownerName},`,
      statusLine,
      'Review the file in your FinFlow Document Vault and upload the renewed copy once updated to keep your records current.',
    ],
    ctaLabel: 'Open Document Vault',
    ctaUrl: input.documentsUrl,
  });

  const subjectPrefix =
    input.daysRemaining < 0
      ? 'FinFlow Document Expired'
      : input.daysRemaining === 0
        ? 'FinFlow Document Expires Today'
        : `FinFlow Reminder (${input.daysRemaining}d left)`;

  return {
    subject: `${subjectPrefix}: ${input.documentTitle}`,
    ...rendered,
  };
}

export function buildContactAckTemplate(input: {
  senderName: string;
  subject: string;
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: 'We received your message — FinFlow',
    preheader: `Thanks for reaching out about "${input.subject}".`,
    heading: `Thanks for contacting FinFlow, ${input.senderName}`,
    bodyParagraphs: [
      `We have received your message regarding "${input.subject}" and logged it for review.`,
      'Our team typically responds within 1–2 business days.',
      'In the meantime, you can explore answers to common setup and security questions in our FAQ.',
    ],
    ctaLabel: 'Browse FinFlow FAQ',
    ctaUrl: `${input.appUrl}/faq`,
  });

  return {
    subject: `We received your message: ${input.subject}`,
    ...rendered,
  };
}

export function buildContactOwnerNotificationTemplate(input: {
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  adminUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: `New Contact Inquiry: ${input.subject}`,
    preheader: `${input.senderName} (${input.senderEmail}) sent a message via FinFlow Contact.`,
    heading: `New Contact Message: ${input.subject}`,
    bodyParagraphs: [
      `From: ${input.senderName} <${input.senderEmail}>`,
      `Subject: ${input.subject}`,
      input.message,
    ],
    ctaLabel: 'Open Admin Inbox',
    ctaUrl: input.adminUrl,
  });

  return {
    subject: `[FinFlow Contact] ${input.subject}`,
    ...rendered,
  };
}

export function buildNewsletterConfirmTemplate(input: {
  confirmUrl: string;
  unsubscribeUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: 'Confirm your FinFlow newsletter subscription',
    preheader: 'One click to confirm your FinFlow release notes and personal finance updates.',
    heading: 'Confirm your email address',
    bodyParagraphs: [
      'Thanks for subscribing to FinFlow updates — release notes, personal finance guides, and security improvements.',
      'Click the button below within 48 hours to confirm your subscription. If you did not request this, simply ignore this email.',
      `Changed your mind? You can unsubscribe anytime at ${input.unsubscribeUrl}.`,
    ],
    ctaLabel: 'Confirm Subscription',
    ctaUrl: input.confirmUrl,
    footerNote: `Double opt-in confirmation from ${APP_CONFIG.NAME}.`,
  });

  return {
    subject: 'Confirm your FinFlow newsletter subscription',
    ...rendered,
  };
}

export function buildScheduledReportTemplate(input: {
  ownerName: string;
  reportTitle: string;
  cadenceLabel: string;
  periodLabel: string;
  highlights: readonly string[];
  reportsUrl: string;
}): { subject: string; html: string; text: string } {
  const paragraphs = [
    `Hi ${input.ownerName},`,
    `Your scheduled ${input.cadenceLabel.toLowerCase()} "${input.reportTitle}" report for ${input.periodLabel} is ready and attached as a PDF.`,
  ];

  for (const highlight of input.highlights.slice(0, 4)) {
    paragraphs.push(highlight);
  }

  paragraphs.push('Open FinFlow Reports to explore interactive charts, period comparisons, or export to Excel/CSV.');

  const rendered = renderEmailLayout({
    title: `${input.reportTitle} — ${input.periodLabel}`,
    preheader: `Your ${input.cadenceLabel.toLowerCase()} FinFlow report (${input.periodLabel}) is attached.`,
    heading: `${input.reportTitle} (${input.periodLabel})`,
    bodyParagraphs: paragraphs,
    ctaLabel: 'Open FinFlow Reports',
    ctaUrl: input.reportsUrl,
  });

  return {
    subject: `FinFlow ${input.cadenceLabel} Report: ${input.reportTitle} (${input.periodLabel})`,
    ...rendered,
  };
}

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  templateName?: string;
  skipAuditLog?: boolean;
  attachments?: readonly EmailAttachment[];
}

/**
 * Sends a transactional email via the cached Nodemailer SMTP transport.
 */
export async function sendEmail(input: SendEmailInput): Promise<{ messageId: string }> {
  try {
    const transporter = getTransporter();
    const { EMAIL_FROM } = getEnv();
    const info = await transporter.sendMail({
      from: EMAIL_FROM,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      attachments: input.attachments?.map((file) => ({
        filename: file.filename,
        content: file.content,
        contentType: file.contentType,
      })),
    });
    logger.info('Transactional email sent', { messageId: info.messageId });
    if (!input.skipAuditLog) {
      void recordEmailDeliveryLog({
        to: input.to,
        subject: input.subject,
        template: input.templateName,
        status: 'sent',
        messageId: info.messageId,
      });
    }
    return { messageId: info.messageId };
  } catch (error) {
    logger.error('Failed to send transactional email', { error });
    if (!input.skipAuditLog) {
      void recordEmailDeliveryLog({
        to: input.to,
        subject: input.subject,
        template: input.templateName,
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'SMTP delivery failed',
      });
    }
    throw new ExternalServiceError('Email', 'Could not deliver notification email');
  }
}
