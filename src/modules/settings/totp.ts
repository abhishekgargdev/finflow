import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { SETTINGS_LIMITS, type DateFormatStyle, type NumberFormatStyle } from '@/constants/settings';
import { hashToken } from '@/modules/auth/password';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * Encodes raw bytes to RFC 4648 Base32 (no padding) for TOTP secrets.
 */
export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

/**
 * Decodes an RFC 4648 Base32 string into raw secret bytes.
 */
export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=-]+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) {
      throw new Error('Invalid Base32 character in TOTP secret.');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generates a cryptographically strong 160-bit Base32 TOTP secret.
 */
export function generateTotpSecret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

/**
 * Computes an RFC 6238 / RFC 4226 6-digit HMAC-SHA1 TOTP code for a given timestamp.
 */
export function generateTotpCode(
  secretBase32: string,
  timestampMs: number = Date.now(),
  stepSeconds: number = SETTINGS_LIMITS.TOTP_STEP_SECONDS,
  digits: number = SETTINGS_LIMITS.TOTP_DIGITS,
): string {
  const counter = Math.floor(timestampMs / 1_000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);

  const key = base32Decode(secretBase32);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, '0');
}

/**
 * Verifies a 6-digit TOTP code against ±windowSteps time slices in constant time.
 */
export function verifyTotpCode(
  secretBase32: string,
  incomingCode: string,
  timestampMs: number = Date.now(),
  windowSteps = 1,
): boolean {
  const normalized = incomingCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;

  const actualBuf = Buffer.from(normalized, 'utf8');
  const stepMs = SETTINGS_LIMITS.TOTP_STEP_SECONDS * 1_000;

  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const expected = generateTotpCode(secretBase32, timestampMs + delta * stepMs);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return true;
    }
  }

  return false;
}

/**
 * Builds an authenticator-compatible `otpauth://totp/...` provisioning URI.
 */
export function buildOtpAuthUri(email: string, secretBase32: string, issuer = 'FinFlow'): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(SETTINGS_LIMITS.TOTP_DIGITS),
    period: String(SETTINGS_LIMITS.TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/**
 * Generates a scannable PNG data URL QR code for authenticator app enrollment.
 */
export async function generateTotpQrDataUrl(otpAuthUri: string): Promise<string> {
  return QRCode.toDataURL(otpAuthUri, {
    width: 220,
    margin: 2,
    color: {
      dark: '#0b1224',
      light: '#ffffff',
    },
  });
}

/**
 * Generates single-use human-readable backup recovery codes (`XXXX-XXXX`) alongside SHA-256 hashes.
 */
export function generateBackupCodes(
  count: number = SETTINGS_LIMITS.TOTP_BACKUP_CODES_COUNT,
): { plainCodes: string[]; hashedCodes: string[] } {
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plainCodes.push(formatted);
    hashedCodes.push(hashToken(formatted));
  }

  return { plainCodes, hashedCodes };
}

/**
 * Evaluates whether a UTC timestamp falls inside the user's configured quiet-hours window
 * (handles midnight-crossing windows like 22:00 -> 07:00).
 */
export function isWithinQuietHours(
  quietHours: { enabled: boolean; start: string; end: string },
  nowUtc: Date,
  timezone = 'Asia/Kolkata',
): boolean {
  if (!quietHours.enabled) return false;

  const parseMinutes = (hhmm: string): number => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  let localHour = nowUtc.getUTCHours();
  let localMinute = nowUtc.getUTCMinutes();
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(nowUtc);
    localHour = Number(parts.find((p) => p.type === 'hour')?.value ?? localHour);
    localMinute = Number(parts.find((p) => p.type === 'minute')?.value ?? localMinute);
  } catch {
    // Fallback to UTC if timezone is invalid
  }

  const currentMin = localHour * 60 + localMinute;
  const startMin = parseMinutes(quietHours.start);
  const endMin = parseMinutes(quietHours.end);

  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  return currentMin >= startMin || currentMin < endMin;
}

/**
 * Formats a sample amount preview showing Indian Lakh/Crore vs International Million grouping.
 */
export function formatNumberPreview(amountMajor: number, style: NumberFormatStyle): string {
  const locale = style === 'indian' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMajor);
}

/**
 * Formats a sample date string according to the user's chosen date format preference.
 */
export function formatDatePreview(date: Date, format: DateFormatStyle): string {
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getUTCFullYear());
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const mmm = months[date.getUTCMonth()] ?? 'Jan';

  switch (format) {
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${yyyy}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${yyyy}`;
    case 'YYYY-MM-DD':
      return `${yyyy}-${mm}-${dd}`;
    case 'DD MMM YYYY':
      return `${dd} ${mmm} ${yyyy}`;
  }
}
