import { renderEmailLayout } from '@/lib/email';

export function buildVerificationEmailTemplate(input: {
  userName: string;
  verifyUrl: string;
  expiresHours?: number;
}): { subject: string; html: string; text: string } {
  const hours = input.expiresHours ?? 24;
  const rendered = renderEmailLayout({
    title: 'Verify your FinFlow email',
    preheader: 'Confirm your email address to activate security alerts and full FinFlow access.',
    heading: 'Verify your email address',
    bodyParagraphs: [
      `Hi ${input.userName},`,
      'Welcome to FinFlow. Please confirm your email address to secure your personal finance workspace and enable budget & security alerts.',
      `This single-use verification link expires in ${hours} hours.`,
    ],
    ctaLabel: 'Verify Email Address',
    ctaUrl: input.verifyUrl,
    footerNote:
      'If you did not create a FinFlow account, you can safely ignore this email.',
  });

  return {
    subject: 'Verify your FinFlow email address',
    ...rendered,
  };
}

export function buildPasswordResetEmailTemplate(input: {
  userName: string;
  resetUrl: string;
  expiresMinutes?: number;
}): { subject: string; html: string; text: string } {
  const minutes = input.expiresMinutes ?? 30;
  const rendered = renderEmailLayout({
    title: 'Reset your FinFlow password',
    preheader: `Use this single-use link within ${minutes} minutes to choose a new password.`,
    heading: 'Reset your password',
    bodyParagraphs: [
      `Hi ${input.userName},`,
      'We received a request to reset the password for your FinFlow account.',
      `Click the button below to choose a new password. This single-use link expires in ${minutes} minutes and revokes all prior active sessions.`,
    ],
    ctaLabel: 'Reset Password',
    ctaUrl: input.resetUrl,
    footerNote:
      'If you did not request a password reset, no changes were made and you can safely ignore this email.',
  });

  return {
    subject: 'Reset your FinFlow password',
    ...rendered,
  };
}

export function buildWelcomeEmailTemplate(input: {
  userName: string;
  dashboardUrl: string;
}): { subject: string; html: string; text: string } {
  const rendered = renderEmailLayout({
    title: 'Welcome to FinFlow',
    preheader: 'Your FinFlow workspace, default categories, and Cash account are ready.',
    heading: `You're all set, ${input.userName}`,
    bodyParagraphs: [
      'Your email address has been verified and your FinFlow workspace is ready.',
      'We pre-configured your default expense and income categories along with a starter Cash account so you can record transactions immediately.',
      'Tip: Install FinFlow as a PWA from the sidebar for quick Add Expense and Add Income shortcuts.',
    ],
    ctaLabel: 'Open FinFlow Dashboard',
    ctaUrl: input.dashboardUrl,
    footerNote: 'FinFlow — Clarity for every rupee, account, and goal.',
  });

  return {
    subject: 'Welcome to FinFlow — Your workspace is ready',
    ...rendered,
  };
}
