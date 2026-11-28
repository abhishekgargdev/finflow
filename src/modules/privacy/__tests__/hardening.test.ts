import { describe, expect, it } from 'bun:test';
import { skeletonRegistry } from '@/components/skeletons/registry';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { createZipArchive } from '@/lib/zip';
import {
  computeDeletionGraceDate,
  computeGraceDaysRemaining,
  computeRetentionCutoffs,
  isSuspiciousLoginFingerprint,
  neutralizeFormulaCell,
} from '@/modules/privacy/calculations';
import { recordConsentSchema, restoreBackupPayloadSchema } from '@/modules/privacy/schema';

describe('Privacy & Security Hardening', () => {
  it('creates a valid binary ZIP archive with local headers and EOCD signature', () => {
    const zip = createZipArchive([
      { name: 'personal-data.json', data: '{"ok":true}' },
      { name: 'README.txt', data: 'FinFlow archive' },
    ]);

    expect(zip.length).toBeGreaterThan(80);
    // Local file header signature: PK\x03\x04
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    // End of central directory signature: PK\x05\x06 at tail
    expect(zip.readUInt32LE(zip.length - 22)).toBe(0x06054b50);
  });

  it('computes 7-day account deletion grace dates and remaining days', () => {
    const requestedAt = new Date('2026-01-01T12:00:00.000Z');
    const purgeAt = computeDeletionGraceDate(requestedAt, 7);
    expect(purgeAt.toISOString()).toBe('2026-01-08T12:00:00.000Z');

    const day3 = new Date('2026-01-04T12:00:00.000Z');
    expect(computeGraceDaysRemaining(purgeAt, day3)).toBe(4);
    expect(computeGraceDaysRemaining(purgeAt, new Date('2026-01-09T00:00:00.000Z'))).toBe(0);
  });

  it('computes deterministic retention cutoffs for expired tokens, audit logs, and read notifications', () => {
    const now = new Date('2026-06-01T00:00:00.000Z');
    const cutoffs = computeRetentionCutoffs(now);
    expect(cutoffs.expiredAuthTokenBefore.getTime()).toBeLessThan(now.getTime());
    expect(cutoffs.readNotificationBefore.getTime()).toBeLessThan(
      cutoffs.expiredAuthTokenBefore.getTime(),
    );
    expect(cutoffs.auditLogBefore.getTime()).toBeLessThan(
      cutoffs.readNotificationBefore.getTime(),
    );
  });

  it('detects suspicious logins only when both IP and device fingerprint are unseen', () => {
    const history = [
      { ipAddress: '203.0.113.10', deviceLabel: 'Chrome on macOS' },
      { ipAddress: '203.0.113.11', deviceLabel: 'Safari on iOS' },
    ];

    expect(
      isSuspiciousLoginFingerprint({ ipAddress: '203.0.113.10', deviceLabel: 'Chrome on macOS' }, []),
    ).toBe(false);
    expect(
      isSuspiciousLoginFingerprint(
        { ipAddress: '198.51.100.77', deviceLabel: 'Chrome on macOS' },
        history,
      ),
    ).toBe(false);
    expect(
      isSuspiciousLoginFingerprint(
        { ipAddress: '198.51.100.77', deviceLabel: 'Firefox on Linux' },
        history,
      ),
    ).toBe(true);
  });

  it('neutralizes Excel/CSV formula injection prefixes', () => {
    expect(neutralizeFormulaCell('=CMD|"/C calc"!A0')).toBe('\'=CMD|"/C calc"!A0');
    expect(neutralizeFormulaCell('+SUM(A1:A5)')).toBe('\'+SUM(A1:A5)');
    expect(neutralizeFormulaCell('@HYPERLINK("http://evil")')).toBe('\'@HYPERLINK("http://evil")');
    expect(neutralizeFormulaCell('Groceries')).toBe('Groceries');
  });

  it('passes through Turnstile verification gracefully when TURNSTILE_SECRET_KEY is not configured', async () => {
    const prev = process.env.TURNSTILE_SECRET_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;
    const result = await verifyTurnstileToken(undefined, '127.0.0.1');
    if (prev !== undefined) process.env.TURNSTILE_SECRET_KEY = prev;
    expect(result.verified).toBe(true);
    expect(result.enforced).toBe(false);
  });

  it('validates privacy consent and backup restore Zod payloads', () => {
    const consent = recordConsentSchema.safeParse({
      documentType: 'terms',
      version: '2026-04-01',
      accepted: true,
    });
    expect(consent.success).toBe(true);

    const backup = restoreBackupPayloadSchema.safeParse({
      schemaVersion: 1,
      exportedAt: '2026-04-01T00:00:00.000Z',
      confirmPhrase: 'RESTORE',
      collections: { accounts: [], categories: [], expenses: [], incomes: [] },
    });
    expect(backup.success).toBe(true);
  });

  it('registers page skeletons for every core route archetype', () => {
    const requiredKeys: (keyof typeof skeletonRegistry)[] = [
      'dashboard',
      'income',
      'expenses',
      'accounts',
      'calendar',
      'reports',
      'advisor',
      'settings',
      'auth',
      'publicHero',
      'admin',
    ];
    for (const key of requiredKeys) {
      expect(typeof skeletonRegistry[key]).toBe('function');
    }
  });
});
