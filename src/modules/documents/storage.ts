import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getAuthSecret, getEnv } from '@/config/env';
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  DOCUMENT_INLINE_PREVIEW_MIME_TYPES,
  DOCUMENT_LIMITS,
  DOCUMENT_MIME_EXTENSION_MAP,
  type DocumentAllowedMimeType,
  type DocumentStorageProviderName,
} from '@/constants/documents';
import { ExternalServiceError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import type { DocumentExpiryStatus } from './schema';

const EICAR_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

export interface DocumentUploadPayload {
  userId: string;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface StoredDocumentObject {
  url: string;
  storageKey: string;
  storageProvider: DocumentStorageProviderName;
  name: string;
  size: number;
  mimeType: DocumentAllowedMimeType;
}

export interface VirusScanResult {
  clean: boolean;
  engine: 'builtin_signature' | 'webhook';
  threatName?: string;
}

export interface DocumentStorageProvider {
  readonly providerName: DocumentStorageProviderName;
  upload(input: DocumentUploadPayload): Promise<StoredDocumentObject>;
  readBytes(storageKey: string, storedUrl: string): Promise<Uint8Array>;
  delete(storageKey: string, storedUrl: string): Promise<void>;
  createDirectPresignedGetUrl?(
    storageKey: string,
    options: { expiresInSeconds: number; fileName: string; disposition: 'inline' | 'attachment' },
  ): string | null;
}

export function classifyDocumentExpiry(
  expiryDate: Date | null | undefined,
  now: Date = new Date(),
): { status: DocumentExpiryStatus; daysUntilExpiry: number | null } {
  if (!expiryDate) {
    return { status: 'none', daysUntilExpiry: null };
  }
  const msPerDay = 86_400_000;
  const startOfTodayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const expiryUtc = Date.UTC(
    expiryDate.getUTCFullYear(),
    expiryDate.getUTCMonth(),
    expiryDate.getUTCDate(),
  );
  const days = Math.round((expiryUtc - startOfTodayUtc) / msPerDay);

  if (days < 0) {
    return { status: 'expired', daysUntilExpiry: days };
  }
  if (days <= DOCUMENT_LIMITS.EXPIRING_SOON_DAYS) {
    return { status: 'expiring_soon', daysUntilExpiry: days };
  }
  return { status: 'valid', daysUntilExpiry: days };
}

export function detectDocumentMimeFromBytes(
  bytes: Uint8Array,
  declaredMimeType?: string,
  fileName?: string,
): DocumentAllowedMimeType | null {
  if (bytes.length < 8) return null;

  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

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

  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    const inspectLen = Math.min(bytes.length, 131_072);
    const asciiView = Buffer.from(bytes.subarray(0, inspectLen)).toString('latin1');
    const lowerName = (fileName ?? '').toLowerCase();
    const hasXlsxMarkers = asciiView.includes('xl/') || asciiView.includes('xl\\');
    const hasDocxMarkers = asciiView.includes('word/') || asciiView.includes('word\\');

    if (hasXlsxMarkers && !hasDocxMarkers) {
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    }
    if (hasDocxMarkers && !hasXlsxMarkers) {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    if (
      declaredMimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' &&
      (hasXlsxMarkers || lowerName.endsWith('.xlsx'))
    ) {
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    }
    if (
      declaredMimeType ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' &&
      (hasDocxMarkers || lowerName.endsWith('.docx'))
    ) {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
  }

  return null;
}

export function sanitizeDocumentFileName(rawName: string, mimeType: DocumentAllowedMimeType): string {
  const ext = DOCUMENT_MIME_EXTENSION_MAP[mimeType];
  const baseName = rawName
    .split(/[/\\]/)
    .pop()
    ?.replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120);

  if (!baseName || baseName.length === 0) {
    return `document.${ext}`;
  }

  if (!baseName.toLowerCase().endsWith(`.${ext}`)) {
    const stem = baseName.replace(/\.[^.]+$/, '') || 'document';
    return `${stem.slice(0, 110)}.${ext}`;
  }
  return baseName;
}

export async function scanDocumentForViruses(input: {
  fileName: string;
  mimeType: DocumentAllowedMimeType;
  bytes: Uint8Array;
}): Promise<VirusScanResult> {
  const probeWindow = Buffer.from(
    input.bytes.subarray(0, Math.min(input.bytes.byteLength, 262_144)),
  ).toString('latin1');
  if (probeWindow.includes(EICAR_SIGNATURE)) {
    return {
      clean: false,
      engine: 'builtin_signature',
      threatName: 'EICAR-Test-Signature',
    };
  }

  const webhookUrl = getEnv().VIRUS_SCAN_WEBHOOK_URL;
  if (!webhookUrl) {
    return { clean: true, engine: 'builtin_signature' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': input.fileName,
        'X-File-Mime': input.mimeType,
      },
      body: Buffer.from(input.bytes),
      signal: controller.signal,
    });

    if (!response.ok) {
      logger.warn('Virus scan webhook returned non-200 status', { status: response.status });
      throw new ExternalServiceError('VirusScan', 'File safety scan service is unavailable');
    }

    const result = (await response.json()) as { clean?: boolean; threatName?: string };
    return {
      clean: result.clean === true,
      engine: 'webhook',
      threatName: result.threatName,
    };
  } catch (error) {
    if (error instanceof ExternalServiceError) throw error;
    logger.error('Virus scan webhook failed', { error });
    throw new ExternalServiceError('VirusScan', 'Could not complete malware scan for uploaded file');
  } finally {
    clearTimeout(timer);
  }
}

export async function validateAndScanDocumentUpload(input: DocumentUploadPayload): Promise<{
  safeName: string;
  verifiedMime: DocumentAllowedMimeType;
  size: number;
}> {
  const size = input.bytes.byteLength;
  if (size <= 0) {
    throw new ValidationError('Uploaded document file is empty');
  }

  if (size > DOCUMENT_LIMITS.MAX_FILE_BYTES) {
    const maxMb = Math.round(DOCUMENT_LIMITS.MAX_FILE_BYTES / (1024 * 1024));
    throw new ValidationError(`Document exceeds the maximum allowed size of ${maxMb} MB`);
  }

  const detectedMime = detectDocumentMimeFromBytes(input.bytes, input.mimeType, input.fileName);
  const allowedSet = new Set<string>(DOCUMENT_ALLOWED_MIME_TYPES);

  if (!detectedMime || !allowedSet.has(detectedMime)) {
    throw new ValidationError(
      'Unsupported file format. Only valid PDF, JPG, PNG, XLSX, and DOCX files are allowed.',
    );
  }

  if (
    input.mimeType &&
    input.mimeType !== 'application/octet-stream' &&
    input.mimeType !== detectedMime
  ) {
    const normalizedDeclared = input.mimeType === 'image/jpg' ? 'image/jpeg' : input.mimeType;
    if (normalizedDeclared !== detectedMime) {
      throw new ValidationError(
        'File signature does not match its declared file type. Upload rejected for safety.',
      );
    }
  }

  const safeName = sanitizeDocumentFileName(input.fileName, detectedMime);
  const scanResult = await scanDocumentForViruses({
    fileName: safeName,
    mimeType: detectedMime,
    bytes: input.bytes,
  });

  if (!scanResult.clean) {
    throw new ValidationError(
      `Upload rejected by malware scan${scanResult.threatName ? ` (${scanResult.threatName})` : ''}.`,
    );
  }

  return {
    safeName,
    verifiedMime: detectedMime,
    size,
  };
}

export interface SignedDownloadTokenParams {
  documentId: string;
  userId: string;
  disposition: 'inline' | 'attachment';
  expiresAtUnix: number;
}

function computeDownloadSignature(params: SignedDownloadTokenParams): string {
  const payload = `${params.documentId}:${params.userId}:${params.disposition}:${params.expiresAtUnix}`;
  return crypto.createHmac('sha256', getAuthSecret()).update(payload).digest('base64url');
}

export function signDocumentDownloadToken(params: {
  documentId: string;
  userId: string;
  disposition: 'inline' | 'attachment';
  ttlSeconds?: number;
}): { exp: string; uid: string; sig: string; expiresAt: string } {
  const ttl = params.ttlSeconds ?? DOCUMENT_LIMITS.SIGNED_URL_TTL_SECONDS;
  const expiresAtUnix = Math.floor(Date.now() / 1000) + ttl;
  const sig = computeDownloadSignature({
    documentId: params.documentId,
    userId: params.userId,
    disposition: params.disposition,
    expiresAtUnix,
  });

  return {
    exp: String(expiresAtUnix),
    uid: params.userId,
    sig,
    expiresAt: new Date(expiresAtUnix * 1000).toISOString(),
  };
}

export function verifyDocumentDownloadToken(params: {
  documentId: string;
  userId: string;
  disposition: 'inline' | 'attachment';
  exp: string;
  sig: string;
  nowUnix?: number;
}): boolean {
  const expiresAtUnix = Number.parseInt(params.exp, 10);
  if (!Number.isFinite(expiresAtUnix)) return false;

  const nowUnix = params.nowUnix ?? Math.floor(Date.now() / 1000);
  if (expiresAtUnix < nowUnix) return false;

  const expected = computeDownloadSignature({
    documentId: params.documentId,
    userId: params.userId,
    disposition: params.disposition,
    expiresAtUnix,
  });

  const providedBuf = Buffer.from(params.sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function resolveSafeDisposition(
  mimeType: string,
  requested: 'inline' | 'attachment',
): 'inline' | 'attachment' {
  if (requested === 'inline' && DOCUMENT_INLINE_PREVIEW_MIME_TYPES.has(mimeType)) {
    return 'inline';
  }
  return 'attachment';
}

interface S3Config {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function sha256Hex(data: Uint8Array | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Uint8Array | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeS3Path(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeRfc3986(segment))
    .join('/');
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function deriveSigningKey(secretAccessKey: string, dateStamp: string, region: string): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 's3');
  return hmacSha256(kService, 'aws4_request');
}

function buildS3SignedHeaders(params: {
  config: S3Config;
  method: 'PUT' | 'GET' | 'DELETE';
  storageKey: string;
  payload: Uint8Array | string;
  contentType?: string;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const base = new URL(params.config.endpoint);
  const canonicalUri = `/${encodeRfc3986(params.config.bucket)}/${encodeS3Path(params.storageKey)}`;
  const url = `${base.origin}${canonicalUri}`;
  const { amzDate, dateStamp } = formatAmzDate(params.now ?? new Date());
  const payloadHash = sha256Hex(params.payload);

  const headerEntries: Record<string, string> = {
    host: base.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    ...(params.contentType ? { 'content-type': params.contentType } : {}),
  };

  const sortedKeys = Object.keys(headerEntries).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headerEntries[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    params.method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.config.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(
    params.config.secretAccessKey,
    dateStamp,
    params.config.region,
  );
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${params.config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url,
    headers: {
      ...headerEntries,
      Authorization: authorization,
    },
  };
}

export function createS3PresignedGetUrl(params: {
  config: S3Config;
  storageKey: string;
  expiresInSeconds: number;
  fileName: string;
  disposition: 'inline' | 'attachment';
  now?: Date;
}): string {
  const base = new URL(params.config.endpoint);
  const canonicalUri = `/${encodeRfc3986(params.config.bucket)}/${encodeS3Path(params.storageKey)}`;
  const { amzDate, dateStamp } = formatAmzDate(params.now ?? new Date());
  const credentialScope = `${dateStamp}/${params.config.region}/s3/aws4_request`;
  const safeDispName = params.fileName.replace(/["\\\r\n]/g, '_');

  const queryParams: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${params.config.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(Math.max(60, Math.min(3600, params.expiresInSeconds))),
    'X-Amz-SignedHeaders': 'host',
    'response-content-disposition': `${params.disposition}; filename="${safeDispName}"`,
  };

  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((key) => `${encodeRfc3986(key)}=${encodeRfc3986(queryParams[key])}`)
    .join('&');

  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQuery,
    `host:${base.host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(
    params.config.secretAccessKey,
    dateStamp,
    params.config.region,
  );
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  return `${base.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

function buildObjectKey(userId: string, safeName: string): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  const randomSuffix = crypto.randomBytes(8).toString('hex');
  return `documents/${safeUser}/${Date.now()}-${randomSuffix}-${safeName}`;
}

class S3CompatibleDocumentStorage implements DocumentStorageProvider {
  readonly providerName = 's3' as const;

  constructor(private readonly config: S3Config) {}

  async upload(input: DocumentUploadPayload): Promise<StoredDocumentObject> {
    const { safeName, verifiedMime, size } = await validateAndScanDocumentUpload(input);
    const storageKey = buildObjectKey(input.userId, safeName);
    const { url, headers } = buildS3SignedHeaders({
      config: this.config,
      method: 'PUT',
      storageKey,
      payload: input.bytes,
      contentType: verifiedMime,
    });

    const response = await fetch(url, {
      method: 'PUT',
      headers,
      body: Buffer.from(input.bytes),
    });

    if (!response.ok) {
      logger.error('S3 document upload failed', { status: response.status });
      throw new ExternalServiceError('Storage', 'Could not store document in S3 storage');
    }

    return {
      url,
      storageKey,
      storageProvider: 's3',
      name: safeName,
      size,
      mimeType: verifiedMime,
    };
  }

  async readBytes(storageKey: string): Promise<Uint8Array> {
    const { url, headers } = buildS3SignedHeaders({
      config: this.config,
      method: 'GET',
      storageKey,
      payload: '',
    });

    const response = await fetch(url, { method: 'GET', headers });
    if (!response.ok) {
      throw new ExternalServiceError('Storage', 'Could not retrieve document from S3 storage');
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  async delete(storageKey: string): Promise<void> {
    const { url, headers } = buildS3SignedHeaders({
      config: this.config,
      method: 'DELETE',
      storageKey,
      payload: '',
    });

    const response = await fetch(url, { method: 'DELETE', headers });
    if (!response.ok && response.status !== 404) {
      logger.warn('S3 document delete returned non-200 status', { status: response.status });
    }
  }

  createDirectPresignedGetUrl(
    storageKey: string,
    options: { expiresInSeconds: number; fileName: string; disposition: 'inline' | 'attachment' },
  ): string {
    return createS3PresignedGetUrl({
      config: this.config,
      storageKey,
      expiresInSeconds: options.expiresInSeconds,
      fileName: options.fileName,
      disposition: options.disposition,
    });
  }
}

class VercelBlobDocumentStorage implements DocumentStorageProvider {
  readonly providerName = 'vercel_blob' as const;

  constructor(private readonly token: string) {}

  async upload(input: DocumentUploadPayload): Promise<StoredDocumentObject> {
    const { safeName, verifiedMime, size } = await validateAndScanDocumentUpload(input);
    const storageKey = buildObjectKey(input.userId, safeName);
    const endpoint = `https://blob.vercel-storage.com/${encodeURI(storageKey)}`;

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
      logger.error('Vercel Blob document upload failed', { status: response.status });
      throw new ExternalServiceError('Storage', 'Could not store document in Vercel Blob');
    }

    const json = (await response.json()) as { url?: string };
    if (!json.url || !json.url.startsWith('https://')) {
      throw new ExternalServiceError('Storage', 'Invalid response from Vercel Blob storage');
    }

    return {
      url: json.url,
      storageKey,
      storageProvider: 'vercel_blob',
      name: safeName,
      size,
      mimeType: verifiedMime,
    };
  }

  async readBytes(_storageKey: string, storedUrl: string): Promise<Uint8Array> {
    const parsed = new URL(storedUrl);
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.vercel-storage.com')) {
      throw new ExternalServiceError('Storage', 'Invalid stored blob URL');
    }

    const response = await fetch(storedUrl, {
      headers: { authorization: `Bearer ${this.token}` },
    });
    if (!response.ok) {
      throw new ExternalServiceError('Storage', 'Could not download document from Vercel Blob');
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  async delete(_storageKey: string, storedUrl: string): Promise<void> {
    try {
      await fetch('https://blob.vercel-storage.com/delete', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.token}`,
          'content-type': 'application/json',
          'x-api-version': '7',
        },
        body: JSON.stringify({ urls: [storedUrl] }),
      });
    } catch (error) {
      logger.warn('Failed to delete object from Vercel Blob', { error });
    }
  }
}

class LocalFsDocumentStorage implements DocumentStorageProvider {
  readonly providerName = 'local_fs' as const;
  private readonly rootDir = path.resolve(process.cwd(), '.finflow-documents');

  private resolveSafePath(storageKey: string): string {
    const normalizedKey = storageKey.replace(/^\/+/, '');
    const resolved = path.resolve(this.rootDir, normalizedKey);
    if (!resolved.startsWith(`${this.rootDir}${path.sep}`)) {
      throw new ValidationError('Invalid document storage key');
    }
    return resolved;
  }

  async upload(input: DocumentUploadPayload): Promise<StoredDocumentObject> {
    const { safeName, verifiedMime, size } = await validateAndScanDocumentUpload(input);
    const storageKey = buildObjectKey(input.userId, safeName);
    const fullPath = this.resolveSafePath(storageKey);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, input.bytes);

    return {
      url: `local://${storageKey}`,
      storageKey,
      storageProvider: 'local_fs',
      name: safeName,
      size,
      mimeType: verifiedMime,
    };
  }

  async readBytes(storageKey: string): Promise<Uint8Array> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      const buf = await fs.readFile(fullPath);
      return new Uint8Array(buf);
    } catch {
      throw new ExternalServiceError('Storage', 'Stored document file was not found on disk');
    }
  }

  async delete(storageKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      await fs.unlink(fullPath);
    } catch {
      // Ignore already-removed files
    }
  }
}

export function getDocumentStorageProvider(
  preferredProvider?: DocumentStorageProviderName,
): DocumentStorageProvider {
  const current = getEnv();

  const hasS3 = Boolean(
    current.S3_ENDPOINT &&
      current.S3_BUCKET &&
      current.S3_ACCESS_KEY_ID &&
      current.S3_SECRET_ACCESS_KEY,
  );
  const hasBlob = Boolean(current.BLOB_READ_WRITE_TOKEN);

  if (preferredProvider === 's3' && hasS3) {
    return new S3CompatibleDocumentStorage({
      endpoint: current.S3_ENDPOINT!,
      bucket: current.S3_BUCKET!,
      region: current.S3_REGION,
      accessKeyId: current.S3_ACCESS_KEY_ID!,
      secretAccessKey: current.S3_SECRET_ACCESS_KEY!,
    });
  }

  if (preferredProvider === 'vercel_blob' && hasBlob) {
    return new VercelBlobDocumentStorage(current.BLOB_READ_WRITE_TOKEN!);
  }

  if (preferredProvider === 'local_fs') {
    return new LocalFsDocumentStorage();
  }

  if (hasS3) {
    return new S3CompatibleDocumentStorage({
      endpoint: current.S3_ENDPOINT!,
      bucket: current.S3_BUCKET!,
      region: current.S3_REGION,
      accessKeyId: current.S3_ACCESS_KEY_ID!,
      secretAccessKey: current.S3_SECRET_ACCESS_KEY!,
    });
  }

  if (hasBlob) {
    return new VercelBlobDocumentStorage(current.BLOB_READ_WRITE_TOKEN!);
  }

  return new LocalFsDocumentStorage();
}
