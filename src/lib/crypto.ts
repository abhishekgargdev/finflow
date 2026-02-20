import crypto from 'node:crypto';
import { getEncryptionKeyMaterial } from '@/config/env';

const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const ENCRYPTION_VERSION = 'v1';
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const KEY_LENGTH_BYTES = 32;

/**
 * Derives a strict 32-byte AES-256 key buffer from a hex, base64, or passphrase key string.
 * Supports:
 * - 64-character hex string (exact 32 bytes)
 * - 44-character standard base64 string (exact 32 bytes)
 * - Any >= 32-character secret hashed via SHA-256 to 32 bytes
 */
export function resolveAes256Key(rawKey?: string): Buffer {
  const secret = (rawKey ?? getEncryptionKeyMaterial()).trim();
  if (secret.length < 32) {
    throw new Error('ENCRYPTION_KEY must be at least 32 characters (64 hex chars recommended).');
  }

  if (/^[0-9a-fA-F]{64}$/.test(secret)) {
    return Buffer.from(secret, 'hex');
  }

  if (/^[A-Za-z0-9+/]{43}=?$/.test(secret) || /^[A-Za-z0-9+/]{42}==$/.test(secret)) {
    const decoded = Buffer.from(secret, 'base64');
    if (decoded.length === KEY_LENGTH_BYTES) {
      return decoded;
    }
  }

  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

/**
 * Encrypts sensitive third-party credentials (such as OAuth refresh tokens) using AES-256-GCM
 * with a fresh CSPRNG 96-bit IV per payload. Format: `v1:<ivHex>:<authTagHex>:<ciphertextHex>`.
 */
export function encryptSecret(plaintext: string, rawKey?: string): string {
  if (!plaintext) {
    throw new Error('Cannot encrypt an empty secret.');
  }

  const key = resolveAes256Key(rawKey);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    ENCRYPTION_VERSION,
    iv.toString('hex'),
    authTag.toString('hex'),
    ciphertext.toString('hex'),
  ].join(':');
}

/**
 * Decrypts and authenticates an AES-256-GCM encrypted payload produced by `encryptSecret`.
 * Throws immediately if the payload format is malformed or the GCM authentication tag fails.
 */
export function decryptSecret(payload: string, rawKey?: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== ENCRYPTION_VERSION) {
    throw new Error('Malformed encrypted token payload.');
  }

  const [, ivHex, authTagHex, ciphertextHex] = parts;
  if (!ivHex || !authTagHex || !ciphertextHex) {
    throw new Error('Incomplete encrypted token payload.');
  }

  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const ciphertext = Buffer.from(ciphertextHex, 'hex');

  if (iv.length !== IV_LENGTH_BYTES || authTag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new Error('Invalid AES-256-GCM IV or authentication tag length.');
  }

  const key = resolveAes256Key(rawKey);
  const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  decipher.setAuthTag(authTag);

  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString('utf8');
}
