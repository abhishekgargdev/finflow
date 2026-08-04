import { describe, expect, it } from 'bun:test';
import {
  deleteAccountRequestSchema,
  deleteAllDataSchema,
  emailChangeRequestSchema,
  pushSubscribeSchema,
  totpVerifySchema,
  updateSettingsSchema,
} from '@/modules/settings/schema';
import {
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  formatDatePreview,
  formatNumberPreview,
  generateBackupCodes,
  generateTotpCode,
  generateTotpSecret,
  isWithinQuietHours,
  verifyTotpCode,
} from '@/modules/settings/totp';
import { validatePushEndpointUrl } from '@/modules/settings/web-push';

describe('Settings Module — TOTP, Formatting, Quiet Hours, Web Push & Zod Validation', () => {
  it('round-trips RFC 4648 Base32 encoding and decoding accurately', () => {
    const raw = Buffer.from('12345678901234567890', 'ascii');
    const encoded = base32Encode(raw);
    expect(encoded).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(encoded).equals(raw)).toBe(true);
  });

  it('computes RFC 6238 reference TOTP vectors and verifies ±1 step drift', () => {
    // RFC 6238 SHA-1 test secret "12345678901234567890" at T = 59s -> 94287082 (6 digits: 287082)
    const rfcSecret = base32Encode(Buffer.from('12345678901234567890', 'ascii'));
    const codeAt59s = generateTotpCode(rfcSecret, 59_000, 30, 6);
    expect(codeAt59s).toBe('287082');

    // Verify exact step and adjacent step (±30s), reject ±60s
    expect(verifyTotpCode(rfcSecret, codeAt59s, 59_000, 1)).toBe(true);
    expect(verifyTotpCode(rfcSecret, codeAt59s, 89_000, 1)).toBe(true);
    expect(verifyTotpCode(rfcSecret, codeAt59s, 120_000, 1)).toBe(false);
    expect(verifyTotpCode(rfcSecret, '000000', 59_000, 1)).toBe(false);
  });

  it('builds valid otpauth:// URI and generates unique backup codes + hashes', () => {
    const secret = generateTotpSecret();
    expect(secret.length).toBeGreaterThanOrEqual(32);

    const uri = buildOtpAuthUri('user@finflow.app', secret, 'FinFlow');
    expect(uri.startsWith('otpauth://totp/')).toBe(true);
    expect(uri).toContain(`secret=${secret}`);
    expect(uri).toContain('issuer=FinFlow');

    const { plainCodes, hashedCodes } = generateBackupCodes(8);
    expect(plainCodes).toHaveLength(8);
    expect(hashedCodes).toHaveLength(8);
    expect(new Set(plainCodes).size).toBe(8);
    expect(plainCodes[0]).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(hashedCodes[0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('evaluates midnight-crossing and daytime quiet hours accurately in IST', () => {
    const overnight = { enabled: true, start: '22:00', end: '07:00' };
    // 18:00 UTC = 23:30 IST -> inside quiet hours
    expect(isWithinQuietHours(overnight, new Date('2026-03-18T18:00:00Z'), 'Asia/Kolkata')).toBe(
      true,
    );
    // 00:30 UTC = 06:00 IST -> inside quiet hours
    expect(isWithinQuietHours(overnight, new Date('2026-03-18T00:30:00Z'), 'Asia/Kolkata')).toBe(
      true,
    );
    // 06:00 UTC = 11:30 IST -> outside quiet hours
    expect(isWithinQuietHours(overnight, new Date('2026-03-18T06:00:00Z'), 'Asia/Kolkata')).toBe(
      false,
    );
    expect(
      isWithinQuietHours({ ...overnight, enabled: false }, new Date('2026-03-18T18:00:00Z')),
    ).toBe(false);
  });

  it('formats Indian lakh/crore vs international million previews and date styles', () => {
    expect(formatNumberPreview(1234567.89, 'indian')).toBe('12,34,567.89');
    expect(formatNumberPreview(1234567.89, 'international')).toBe('1,234,567.89');

    const d = new Date(Date.UTC(2026, 2, 18));
    expect(formatDatePreview(d, 'DD/MM/YYYY')).toBe('18/03/2026');
    expect(formatDatePreview(d, 'MM/DD/YYYY')).toBe('03/18/2026');
    expect(formatDatePreview(d, 'YYYY-MM-DD')).toBe('2026-03-18');
    expect(formatDatePreview(d, 'DD MMM YYYY')).toBe('18 Mar 2026');
  });

  it('blocks SSRF / private / non-HTTPS Web Push endpoints while allowing valid HTTPS push services', () => {
    expect(
      validatePushEndpointUrl('https://fcm.googleapis.com/fcm/send/sample-token-123'),
    ).toBe('https://fcm.googleapis.com/fcm/send/sample-token-123');
    expect(() => validatePushEndpointUrl('http://fcm.googleapis.com/fcm/send/abc')).toThrow();
    expect(() => validatePushEndpointUrl('https://localhost:3000/push')).toThrow();
    expect(() => validatePushEndpointUrl('https://127.0.0.1/push')).toThrow();
    expect(() => validatePushEndpointUrl('https://192.168.1.10/push')).toThrow();
    expect(() => validatePushEndpointUrl('https://169.254.169.254/latest/meta-data')).toThrow();
  });

  it('validates settings update, email change, TOTP, push, data reset, and account deletion schemas', () => {
    expect(
      updateSettingsSchema.safeParse({
        preferences: {
          currency: 'INR',
          numberFormat: 'indian',
          dateFormat: 'DD MMM YYYY',
          monthStartDay: 5,
        },
        appearance: {
          theme: 'dark',
          accentColor: 'emerald',
          density: 'compact',
          reducedMotion: 'system',
        },
        ai: { enabled: true, preferredProvider: 'auto' },
      }).success,
    ).toBe(true);

    expect(
      updateSettingsSchema.safeParse({ preferences: { monthStartDay: 31 } }).success,
    ).toBe(false);
    expect(emailChangeRequestSchema.safeParse({ newEmail: 'valid@example.com' }).success).toBe(true);
    expect(totpVerifySchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(totpVerifySchema.safeParse({ code: '12AB56' }).success).toBe(false);
    expect(
      pushSubscribeSchema.safeParse({
        endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/abc',
        keys: {
          p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
          auth: 'tBHItJI5svbpez7KI4CCXg',
        },
      }).success,
    ).toBe(true);
    expect(deleteAllDataSchema.safeParse({ confirmationPhrase: 'DELETE ALL DATA' }).success).toBe(
      true,
    );
    expect(deleteAllDataSchema.safeParse({ confirmationPhrase: 'delete' }).success).toBe(false);
    expect(
      deleteAccountRequestSchema.safeParse({ emailConfirmation: 'user@finflow.app' }).success,
    ).toBe(true);
  });
});
