import { FEEDBACK_TYPE_META, type FeedbackType } from '@/constants/support';
import { renderEmailLayout } from '@/lib/email';

export interface FeedbackEmailTemplateInput {
  feedbackId: string;
  type: FeedbackType;
  message: string;
  userName: string;
  userEmail: string;
  currentPage: string;
  appVersion: string;
  screenshotName: string | null;
  appUrl: string;
}

/**
 * Builds an HTML-escaped Nodemailer template for notifying the app owner of new in-app feedback.
 */
export function buildFeedbackOwnerEmailTemplate(input: FeedbackEmailTemplateInput): {
  subject: string;
  html: string;
  text: string;
} {
  const typeMeta = FEEDBACK_TYPE_META[input.type];
  const paragraphs: string[] = [
    `Type: ${typeMeta.badgeLabel} (${typeMeta.label})`,
    `Submitted by: ${input.userName} <${input.userEmail}>`,
    `Page: ${input.currentPage} · Version: v${input.appVersion} · Reference: ${input.feedbackId}`,
    `Message:\n${input.message}`,
  ];

  if (input.screenshotName) {
    paragraphs.push(`Screenshot attached: ${input.screenshotName}`);
  }

  const rendered = renderEmailLayout({
    title: `FinFlow Feedback [${typeMeta.badgeLabel}]`,
    preheader: `${input.userName} sent a ${typeMeta.badgeLabel.toLowerCase()} report from ${input.currentPage}.`,
    heading: `New ${typeMeta.badgeLabel} Feedback from ${input.userName}`,
    bodyParagraphs: paragraphs,
    ctaLabel: 'Open FinFlow Admin',
    ctaUrl: `${input.appUrl.replace(/\/$/, '')}/admin`,
    footerNote: `Captured automatically by FinFlow v${input.appVersion} in-app support widget.`,
  });

  return {
    subject: `[FinFlow ${typeMeta.badgeLabel}] Feedback from ${input.userName} (${input.currentPage})`,
    ...rendered,
  };
}
