import crypto from 'node:crypto';
import { getEnv } from '@/config/env';
import { EXPENSE_LIMITS } from '@/constants/expenses';
import { ExternalServiceError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';

export type ReceiptMimeType = (typeof EXPENSE_LIMITS.ALLOWED_RECEIPT_MIME_TYPES)[number];

export interface StoredReceiptResult {
  name: string;
  url: string;
  mimeType: ReceiptMimeType;
  sizeBytes: number;
  provider: 'base64' | 'vercel_blob';
}

export interface ReceiptUploadInput {
  userId: string;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface StorageProvider {
  readonly name: 'base64' | 'vercel_blob';
  uploadReceipt(input: ReceiptUploadInput): Promise<StoredReceiptResult>;
}

/**
 * Verifies actual file header magic bytes so spoofed MIME headers or SVG/HTML files are rejected.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): ReceiptMimeType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

function sanitizeFileName(rawName: string): string {
  const base = rawName
    .replace(/[/\\]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 100);
  return base.length > 0 ? base : 'receipt.jpg';
}

/**
 * Validates size, declared MIME type, and actual image magic bytes before storing any receipt.
 */
export function validateReceiptBytes(input: ReceiptUploadInput): {
  safeName: string;
  verifiedMime: ReceiptMimeType;
  sizeBytes: number;
} {
  const sizeBytes = input.bytes.byteLength;
  if (sizeBytes <= 0) {
    throw new ValidationError('Receipt file is empty');
  }

  if (sizeBytes > EXPENSE_LIMITS.MAX_RECEIPT_BYTES) {
    const maxKb = Math.round(EXPENSE_LIMITS.MAX_RECEIPT_BYTES / 1024);
    throw new ValidationError(`Receipt exceeds maximum allowed size of ${maxKb} KB`);
  }

  const allowedSet = new Set<string>(EXPENSE_LIMITS.ALLOWED_RECEIPT_MIME_TYPES);
  if (!allowedSet.has(input.mimeType)) {
    throw new ValidationError('Only JPEG, PNG, and WebP receipt images are supported');
  }

  const detected = detectImageMimeFromBytes(input.bytes);
  if (!detected || detected !== input.mimeType) {
    throw new ValidationError('Receipt file signature does not match a valid JPEG, PNG, or WebP image');
  }

  return {
    safeName: sanitizeFileName(input.fileName),
    verifiedMime: detected,
    sizeBytes,
  };
}

class Base64InlineStorageProvider implements StorageProvider {
  readonly name = 'base64' as const;

  async uploadReceipt(input: ReceiptUploadInput): Promise<StoredReceiptResult> {
    const { safeName, verifiedMime, sizeBytes } = validateReceiptBytes(input);
    const encoded = Buffer.from(input.bytes).toString('base64');

    return {
      name: safeName,
      url: `data:${verifiedMime};base64,${encoded}`,
      mimeType: verifiedMime,
      sizeBytes,
      provider: 'base64',
    };
  }
}

class VercelBlobStorageProvider implements StorageProvider {
  readonly name = 'vercel_blob' as const;

  constructor(private readonly token: string) {}

  async uploadReceipt(input: ReceiptUploadInput): Promise<StoredReceiptResult> {
    const { safeName, verifiedMime, sizeBytes } = validateReceiptBytes(input);
    const uniqueSuffix = crypto.randomBytes(6).toString('hex');
    const safeUserPrefix = input.userId.replace(/[^a-zA-Z0-9_-]/g, '');
    const pathname = `receipts/${safeUserPrefix}/${Date.now()}-${uniqueSuffix}-${safeName}`;

    const endpoint = `https://blob.vercel-storage.com/${encodeURI(pathname)}`;

    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${this.token}`,
          'content-type': verifiedMime,
          'x-api-version': '7',
          'x-add-random-suffix': '0',
        },
        body: Buffer.from(input.bytes),
      });

      if (!response.ok) {
        logger.error('Vercel Blob upload failed', { status: response.status });
        throw new ExternalServiceError('Storage', 'Could not store receipt in cloud storage');
      }

      const json = (await response.json()) as { url?: string };
      if (!json.url || !json.url.startsWith('https://')) {
        throw new ExternalServiceError('Storage', 'Invalid response from receipt storage provider');
      }

      return {
        name: safeName,
        url: json.url,
        mimeType: verifiedMime,
        sizeBytes,
        provider: 'vercel_blob',
      };
    } catch (error) {
      if (error instanceof ExternalServiceError || error instanceof ValidationError) {
        throw error;
      }
      logger.error('Unexpected Vercel Blob upload error', { error });
      throw new ExternalServiceError('Storage', 'Failed to upload receipt image');
    }
  }
}

/**
 * Returns the active storage provider: Vercel Blob when BLOB_READ_WRITE_TOKEN is configured,
 * otherwise validated inline Base64 storage capped at 500 KB.
 */
export function getStorageProvider(): StorageProvider {
  const token = getEnv().BLOB_READ_WRITE_TOKEN;
  if (token) {
    return new VercelBlobStorageProvider(token);
  }
  return new Base64InlineStorageProvider();
}
