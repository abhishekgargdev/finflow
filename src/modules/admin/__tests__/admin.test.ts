import { afterEach, describe, expect, it } from 'bun:test';
import { ForbiddenError, UnauthorizedError } from '@/lib/errors';
import { hasRole, isConfiguredAdminEmail, requireRole, resolveBootstrapRole } from '@/lib/rbac';
import {
  buildDailySignupSeries,
  computeOverallHealth,
  estimateAiCallCostUsd,
  formatBytesHuman,
  isAnnouncementCurrentlyActive,
  sanitizeAnnouncementUrl,
} from '@/modules/admin/calculations';
import { buildInboxReplyEmailTemplate } from '@/modules/admin/emails';

const ORIGINAL_ADMIN_EMAIL = process.env['ADMIN_EMAIL'];

afterEach(() => {
  if (ORIGINAL_ADMIN_EMAIL === undefined) {
    delete process.env['ADMIN_EMAIL'];
  } else {
    process.env['ADMIN_EMAIL'] = ORIGINAL_ADMIN_EMAIL;
  }
});

describe('RBAC helpers (src/lib/rbac.ts)', () => {
  it('enforces role checks in hasRole and requireRole', () => {
    const regularUser = {
      id: 'u1',
      email: 'member@example.com',
      name: 'Member',
      role: 'user' as const,
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    };
    const adminUser = {
      ...regularUser,
      id: 'a1',
      email: 'owner@example.com',
      role: 'admin' as const,
    };

    expect(hasRole(null, 'admin')).toBe(false);
    expect(hasRole(regularUser, 'user')).toBe(true);
    expect(hasRole(regularUser, 'admin')).toBe(false);
    expect(hasRole(adminUser, 'admin')).toBe(true);

    expect(() => requireRole(null, 'admin')).toThrow(UnauthorizedError.name);
    expect(() => requireRole(regularUser, 'admin')).toThrow(ForbiddenError.name);
    expect(requireRole(adminUser, 'admin').id).toBe('a1');
  });

  it('bootstraps first admin role case-insensitively from ADMIN_EMAIL', () => {
    process.env['ADMIN_EMAIL'] = 'Owner@FinFlow.app';

    expect(isConfiguredAdminEmail('owner@finflow.app')).toBe(true);
    expect(isConfiguredAdminEmail('  OWNER@FINFLOW.APP ')).toBe(true);
    expect(isConfiguredAdminEmail('other@finflow.app')).toBe(false);

    expect(resolveBootstrapRole('owner@finflow.app')).toBe('admin');
    expect(resolveBootstrapRole('other@finflow.app')).toBe('user');
    expect(resolveBootstrapRole('other@finflow.app', 'admin')).toBe('admin');
  });
});

describe('Admin pure calculations (src/modules/admin/calculations.ts)', () => {
  it('builds a zero-filled daily signup series ending at the reference date', () => {
    const ref = new Date('2026-12-15T12:00:00.000Z');
    const series = buildDailySignupSeries(
      new Map([
        ['2026-12-13', 3],
        ['2026-12-15', 7],
      ]),
      4,
      ref,
    );

    expect(series).toHaveLength(4);
    expect(series.map((p) => p.date)).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
    ]);
    expect(series.map((p) => p.count)).toEqual([0, 3, 0, 7]);
  });

  it('estimates AI call cost as $0 for cached/failed calls and positive for live calls', () => {
    expect(estimateAiCallCostUsd('gemini', 'cached')).toBe(0);
    expect(estimateAiCallCostUsd('grok', 'failed')).toBe(0);
    expect(estimateAiCallCostUsd('gemini', 'success')).toBeGreaterThan(0);
    expect(estimateAiCallCostUsd('grok', 'success')).toBeGreaterThan(
      estimateAiCallCostUsd('gemini', 'success'),
    );
  });

  it('formats storage byte sizes cleanly', () => {
    expect(formatBytesHuman(0)).toBe('0 B');
    expect(formatBytesHuman(512)).toBe('512 B');
    expect(formatBytesHuman(1536)).toBe('1.5 KB');
    expect(formatBytesHuman(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('evaluates announcement active window boundaries accurately', () => {
    const now = new Date('2026-12-15T10:00:00.000Z');
    expect(
      isAnnouncementCurrentlyActive({ active: false, startsAt: null, endsAt: null }, now),
    ).toBe(false);
    expect(isAnnouncementCurrentlyActive({ active: true, startsAt: null, endsAt: null }, now)).toBe(
      true,
    );
    expect(
      isAnnouncementCurrentlyActive(
        { active: true, startsAt: new Date('2026-12-16T00:00:00.000Z'), endsAt: null },
        now,
      ),
    ).toBe(false);
    expect(
      isAnnouncementCurrentlyActive(
        { active: true, startsAt: null, endsAt: new Date('2026-12-14T23:59:59.000Z') },
        now,
      ),
    ).toBe(false);
    expect(
      isAnnouncementCurrentlyActive(
        {
          active: true,
          startsAt: new Date('2026-12-15T00:00:00.000Z'),
          endsAt: new Date('2026-12-16T00:00:00.000Z'),
        },
        now,
      ),
    ).toBe(true);
  });

  it('sanitizes announcement CTA URLs to reject javascript: and protocol-relative strings', () => {
    expect(sanitizeAnnouncementUrl('/changelog')).toBe('/changelog');
    expect(sanitizeAnnouncementUrl('https://finflow.app/blog')).toBe('https://finflow.app/blog');
    expect(sanitizeAnnouncementUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeAnnouncementUrl('//evil.example/phish')).toBeNull();
    expect(sanitizeAnnouncementUrl('')).toBeNull();
  });

  it('computes overall health status from dependency pings', () => {
    expect(computeOverallHealth(['healthy', 'healthy', 'unconfigured'])).toBe('healthy');
    expect(computeOverallHealth(['healthy', 'degraded'])).toBe('degraded');
    expect(computeOverallHealth(['healthy', 'down'])).toBe('down');
  });

  it('HTML-escapes untrusted input inside admin inbox reply emails', () => {
    const email = buildInboxReplyEmailTemplate({
      recipientName: '<script>alert(1)</script>',
      subject: 'Your inquiry',
      replyMessage: 'Thanks for reaching out <b>soon</b>!',
      originalSummary: 'Test <img src=x onerror=alert(1)>',
      appUrl: 'https://finflow.app',
    });

    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<img src=x');
    expect(email.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(email.subject).toBe('Your inquiry');
  });
});
