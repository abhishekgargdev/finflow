import { APP_CONFIG } from '@/constants/app';
import { renderEmailLayout } from '@/lib/email';

/**
 * Builds an HTML-escaped Nodemailer reply sent by the owner administrator from the Contact & Feedback inbox.
 */
export function buildInboxReplyEmailTemplate(input: {
  recipientName: string;
  subject: string;
  replyMessage: string;
  originalSummary: string;
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const paragraphs = [
    `Hi ${input.recipientName},`,
    input.replyMessage,
    `Regarding your note: "${input.originalSummary.slice(0, 180)}"`,
  ];

  const rendered = renderEmailLayout({
    title: input.subject,
    preheader: input.replyMessage.slice(0, 120),
    heading: input.subject,
    bodyParagraphs: paragraphs,
    ctaLabel: `Open ${APP_CONFIG.NAME}`,
    ctaUrl: input.appUrl,
    footerNote: `Reply from the ${APP_CONFIG.NAME} support team.`,
  });

  return {
    subject: input.subject,
    ...rendered,
  };
}
