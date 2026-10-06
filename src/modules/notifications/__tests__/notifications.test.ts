import { describe, expect, it } from 'bun:test';
import {
  formatRelativeNotificationTime,
  groupNotificationsForDigest,
  resolveChannelDecision,
  sanitizeNotificationLink,
} from '../calculations';
import {
  buildDailyNotificationDigestTemplate,
  buildNotificationEmailTemplate,
  buildWeeklyNotificationSummaryTemplate,
} from '../emails';
import {
  listNotificationsQuerySchema,
  notifyPayloadSchema,
  patchNotificationSchema,
} from '../schema';

describe('Notification link sanitization', () => {
  it('allows safe same-origin relative paths', () => {
    expect(sanitizeNotificationLink('/budgets')).toBe('/budgets');
    expect(sanitizeNotificationLink('/loans/675c1234?tab=payments')).toBe(
      '/loans/675c1234?tab=payments',
    );
  });

  it('rejects protocol-relative, javascript:, external, and control-character links', () => {
    expect(sanitizeNotificationLink('//evil.example.com/phish')).toBeNull();
    expect(sanitizeNotificationLink('https://evil.example.com')).toBeNull();
    expect(sanitizeNotificationLink('javascript:alert(1)')).toBeNull();
    expect(sanitizeNotificationLink('/budgets\r\nSet-Cookie: a=b')).toBeNull();
    expect(sanitizeNotificationLink('')).toBeNull();
  });
});

describe('Notification channel fan-out, quiet hours, and daily digest resolution', () => {
  const defaultChannels = {
    budgetAlerts: { inApp: true, email: true, push: true },
    billReminders: { inApp: true, email: true, push: false },
    loanDue: { inApp: true, email: true, push: true },
    investmentAlerts: { inApp: true, email: false, push: true },
    weeklyReport: { inApp: true, email: true, push: false },
    aiInsights: { inApp: true, email: true, push: false },
  };

  it('dispatches instant email and push outside quiet hours when emailDigestMode is instant', () => {
    // 14:00 IST = 08:30 UTC (outside 22:00-07:00 IST quiet hours)
    const decision = resolveChannelDecision({
      type: 'budget_alert',
      severity: 'warning',
      channelMap: defaultChannels,
      quietHours: { enabled: true, start: '22:00', end: '07:00' },
      emailDigestMode: 'instant',
      timezone: 'Asia/Kolkata',
      nowUtc: new Date('2026-12-14T08:30:00.000Z'),
    });

    expect(decision.quietHoursActive).toBe(false);
    expect(decision.inApp).toBe(true);
    expect(decision.emailAction).toBe('send');
    expect(decision.pushAction).toBe('send');
  });

  it('suppresses push and batches email during quiet hours for non-critical alerts', () => {
    // 23:30 IST = 18:00 UTC (inside 22:00-07:00 IST quiet hours)
    const decision = resolveChannelDecision({
      type: 'budget_alert',
      severity: 'warning',
      channelMap: defaultChannels,
      quietHours: { enabled: true, start: '22:00', end: '07:00' },
      emailDigestMode: 'instant',
      timezone: 'Asia/Kolkata',
      nowUtc: new Date('2026-12-14T18:00:00.000Z'),
    });

    expect(decision.quietHoursActive).toBe(true);
    expect(decision.inApp).toBe(true);
    expect(decision.emailAction).toBe('batch');
    expect(decision.pushAction).toBe('skip');
  });

  it('batches non-critical emails when emailDigestMode is daily_digest even outside quiet hours', () => {
    const decision = resolveChannelDecision({
      type: 'loan_due',
      severity: 'warning',
      channelMap: defaultChannels,
      quietHours: { enabled: false, start: '22:00', end: '07:00' },
      emailDigestMode: 'daily_digest',
      timezone: 'Asia/Kolkata',
      nowUtc: new Date('2026-12-14T08:30:00.000Z'),
    });

    expect(decision.inApp).toBe(true);
    expect(decision.emailAction).toBe('batch');
    expect(decision.pushAction).toBe('send');
  });

  it('bypasses quiet hours and daily digest for critical security notifications', () => {
    const decision = resolveChannelDecision({
      type: 'security',
      severity: 'critical',
      channelMap: defaultChannels,
      quietHours: { enabled: true, start: '22:00', end: '07:00' },
      emailDigestMode: 'daily_digest',
      timezone: 'Asia/Kolkata',
      nowUtc: new Date('2026-12-14T18:00:00.000Z'),
    });

    expect(decision.inApp).toBe(true);
    expect(decision.emailAction).toBe('send');
    expect(decision.pushAction).toBe('send');
  });

  it('respects user disabled channels', () => {
    const decision = resolveChannelDecision({
      type: 'investment_alert',
      severity: 'info',
      channelMap: defaultChannels,
      quietHours: { enabled: false, start: '22:00', end: '07:00' },
      emailDigestMode: 'instant',
      timezone: 'UTC',
    });

    expect(decision.inApp).toBe(true);
    expect(decision.emailAction).toBe('skip');
    expect(decision.pushAction).toBe('send');
  });
});

describe('Digest grouping, relative timestamps, and HTML email templates', () => {
  it('groups batched notifications by type and prioritizes critical/warning items first', () => {
    const sections = groupNotificationsForDigest([
      {
        id: '1',
        type: 'budget_alert',
        title: 'Dining at 82%',
        body: 'Approaching cap',
        severity: 'warning',
        link: '/budgets',
        createdAt: new Date('2026-12-14T05:00:00.000Z'),
      },
      {
        id: '2',
        type: 'budget_alert',
        title: 'Overall exceeded',
        body: '105% spent',
        severity: 'critical',
        link: '/budgets',
        createdAt: new Date('2026-12-14T04:00:00.000Z'),
      },
      {
        id: '3',
        type: 'loan_due',
        title: 'EMI due',
        body: 'Due tomorrow',
        severity: 'info',
        link: '/loans',
        createdAt: new Date('2026-12-14T03:00:00.000Z'),
      },
    ]);

    expect(sections).toHaveLength(2);
    expect(sections[0].type).toBe('budget_alert');
    expect(sections[0].count).toBe(2);
    expect(sections[0].items[0].severity).toBe('critical');
    expect(sections[1].type).toBe('loan_due');
  });

  it('builds escaped HTML and plain-text email templates for instant, daily digest, and weekly summaries', () => {
    const single = buildNotificationEmailTemplate({
      userName: 'Aarav',
      type: 'budget_alert',
      severity: 'critical',
      title: 'Budget exceeded <script>',
      body: 'You crossed 100% of Dining.',
      appUrl: 'https://finflow.app',
      link: '/budgets',
    });
    expect(single.subject).toContain('[Action Required]');
    expect(single.html).not.toContain('<script>');
    expect(single.html).toContain('https://finflow.app/budgets');

    const daily = buildDailyNotificationDigestTemplate({
      userName: 'Aarav',
      dateLabel: '14 Dec 2026',
      totalCount: 1,
      sections: [
        {
          type: 'loan_due',
          label: 'Loan & EMI Due',
          count: 1,
          items: [
            {
              id: 'l-1',
              type: 'loan_due',
              title: 'EMI due',
              body: '₹5,000 due tomorrow',
              severity: 'warning',
              link: '/loans',
              createdAt: new Date('2026-12-14T05:00:00.000Z'),
            },
          ],
        },
      ],
      appUrl: 'https://finflow.app',
    });
    expect(daily.subject).toContain('Daily Digest');
    expect(daily.text).toContain('EMI due');

    const weekly = buildWeeklyNotificationSummaryTemplate({
      userName: 'Aarav',
      weekLabel: '7 Dec – 14 Dec 2026',
      formattedIncome: '₹50,000.00',
      formattedExpenses: '₹22,000.00',
      formattedNetSavings: '₹28,000.00',
      unreadAlertsCount: 2,
      highlights: ['Budget alert: Food & Dining at 84%'],
      appUrl: 'https://finflow.app',
    });
    expect(weekly.subject).toContain('Weekly FinFlow Summary');
    expect(weekly.text).toContain('₹28,000.00');
  });

  it('formats relative notification timestamps cleanly', () => {
    const now = new Date('2026-12-14T10:00:00.000Z');
    expect(formatRelativeNotificationTime('2026-12-14T09:59:40.000Z', now)).toBe('Just now');
    expect(formatRelativeNotificationTime('2026-12-14T09:45:00.000Z', now)).toBe('15m ago');
    expect(formatRelativeNotificationTime('2026-12-14T07:00:00.000Z', now)).toBe('3h ago');
    expect(formatRelativeNotificationTime('2026-12-12T10:00:00.000Z', now)).toBe('2d ago');
  });
});

describe('Notifications Zod schemas', () => {
  it('accepts valid notification payloads and queries', () => {
    const parsed = notifyPayloadSchema.parse({
      type: 'group_settlement',
      title: 'Settlement recorded',
      body: 'Paid ₹2,500 via UPI',
      severity: 'success',
      link: '/groups/123',
      dedupeKey: 'group-settlement:123:u2',
    });
    expect(parsed.type).toBe('group_settlement');

    const query = listNotificationsQuerySchema.parse({
      tab: 'unread',
      type: 'budget_alert',
      limit: '15',
    });
    expect(query.limit).toBe(15);
    expect(patchNotificationSchema.parse({ read: true }).read).toBe(true);
  });

  it('rejects invalid notification types and excessive page limits', () => {
    expect(() =>
      notifyPayloadSchema.parse({
        type: 'unknown_type',
        title: 'Test',
        body: 'Test',
      }),
    ).toThrow();

    expect(() =>
      listNotificationsQuerySchema.parse({
        limit: '500',
      }),
    ).toThrow();
  });
});
