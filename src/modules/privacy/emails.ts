import { ACCOUNT_DELETION_GRACE_DAYS } from '@/constants/privacy';
import { renderEmailLayout } from '@/lib/email';

export function buildAccountDeletionScheduledTemplate(input: {
  userName: string;
  scheduledDateLabel: string;
  cancelUrl: string;
  cancelCode: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: 'Account Deletion Scheduled (7-Day Grace Period)',
    preheader: `Your FinFlow account is scheduled for permanent deletion on ${input.scheduledDateLabel}.`,
    heading: `Deletion scheduled for ${input.scheduledDateLabel}`,
    bodyParagraphs: [
      `Hi ${input.userName},`,
      `Your FinFlow account deletion has been scheduled with a ${ACCOUNT_DELETION_GRACE_DAYS}-day safety grace period. Permanent removal will run automatically after ${input.scheduledDateLabel}.`,
      `Changed your mind or didn't request this? Cancel anytime before ${input.scheduledDateLabel} using the button below or cancellation code: ${input.cancelCode}`,
      'We recommend downloading your personal data archive (JSON + Excel ZIP) from Settings > Data before the grace period ends.',
    ],
    ctaLabel: 'Cancel Account Deletion',
    ctaUrl: input.cancelUrl,
  });

  return {
    subject: `FinFlow: Account deletion scheduled for ${input.scheduledDateLabel}`,
    ...rendered,
  };
}

export function buildAccountDeletionCancelledTemplate(input: {
  userName: string;
  settingsUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: 'Account Deletion Cancelled — FinFlow',
    preheader: 'Your FinFlow account deletion request has been cancelled.',
    heading: 'Account deletion cancelled',
    bodyParagraphs: [
      `Hi ${input.userName},`,
      'Your scheduled FinFlow account deletion has been cancelled. All of your workspace data remains intact.',
      'If you did not trigger the original deletion request, update your password and review active sessions right away.',
    ],
    ctaLabel: 'Review Security Settings',
    ctaUrl: input.settingsUrl,
  });

  return {
    subject: 'FinFlow: Your scheduled account deletion was cancelled',
    ...rendered,
  };
}

export function buildSuspiciousLoginAlertTemplate(input: {
  userName: string;
  deviceLabel: string;
  ipMasked: string;
  timestampLabel: string;
  sessionsUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: 'Security Alert: New Sign-In Detected',
    preheader: `New sign-in from ${input.deviceLabel} (${input.ipMasked}).`,
    heading: 'New sign-in from an unrecognized device',
    bodyParagraphs: [
      `Hi ${input.userName},`,
      `We noticed a sign-in to your FinFlow account from an unrecognized device and network:`,
      `Device: ${input.deviceLabel} · Network: ${input.ipMasked} · Time (UTC): ${input.timestampLabel}`,
      'If this was you, no action is needed. If you do not recognize this sign-in, revoke active sessions and change your password immediately.',
    ],
    ctaLabel: 'Review Active Sessions',
    ctaUrl: input.sessionsUrl,
  });

  return {
    subject: `FinFlow Security Alert: New sign-in from ${input.deviceLabel}`,
    ...rendered,
  };
}
