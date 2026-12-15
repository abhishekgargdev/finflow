import { v2 as cloudinary } from 'cloudinary';
import { getEnv } from '@/config/env';
import {
  MEDIA_LIMITS,
  MEDIA_RULES,
  type MediaDeliveryType,
  type MediaUploadKind,
} from '@/constants/media';

export interface CloudinaryConfigSummary {
  configured: boolean;
  cloudName: string | null;
  apiKey: string | null;
}

export interface SignedUploadDescriptor {
  signature: string;
  timestamp: number;
  folder: string;
  publicId: string;
  cloudName: string;
  apiKey: string;
  uploadUrl: string;
  resourceType: 'image' | 'raw' | 'auto';
  deliveryType: MediaDeliveryType;
  allowedFormats: string[];
  maxFileSizeBytes: number;
  signedParams: Record<string, string | number>;
}

export interface VerifiedCloudinaryResource {
  publicId: string;
  resourceType: 'image' | 'raw' | 'video';
  deliveryType: MediaDeliveryType;
  format: string;
  bytes: number;
  width: number | null;
  height: number | null;
  secureUrl: string;
  createdAt: string | null;
}

export interface CloudinaryPlanUsage {
  configured: boolean;
  planName: string | null;
  usedBytes: number;
  limitBytes: number | null;
  usagePct: number | null;
  resourcesCount: number | null;
}

function getCloudinaryCredentials(): {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
} | null {
  const env = getEnv();
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    return null;
  }
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
  };
}

/**
 * Configures and returns the server-only Cloudinary v2 client from env.
 * Throws if credentials are missing; call isCloudinaryConfigured() first when fallback is desired.
 */
export function getCloudinaryClient(): typeof cloudinary {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    throw new Error(
      'Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are not configured.',
    );
  }

  cloudinary.config({
    cloud_name: creds.cloudName,
    api_key: creds.apiKey,
    api_secret: creds.apiSecret,
    secure: true,
  });

  return cloudinary;
}

export function isCloudinaryConfigured(): boolean {
  return getCloudinaryCredentials() !== null;
}

export function getCloudinaryConfigSummary(): CloudinaryConfigSummary {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    return { configured: false, cloudName: null, apiKey: null };
  }
  return {
    configured: true,
    cloudName: creds.cloudName,
    apiKey: creds.apiKey,
  };
}

/**
 * Generates server-signed Cloudinary direct-upload parameters without ever exposing api_secret.
 */
export function createCloudinaryUploadSignature(input: {
  kind: MediaUploadKind;
  folder: string;
  publicId: string;
  timestamp?: number;
}): SignedUploadDescriptor {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    throw new Error('Cloudinary is not configured on this server.');
  }

  const client = getCloudinaryClient();
  const rule = MEDIA_RULES[input.kind];
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);

  // Strip prefix folder from public_id param since Cloudinary prepends `folder` when `folder` is specified
  const leafPublicId = input.publicId.startsWith(`${input.folder}/`)
    ? input.publicId.slice(input.folder.length + 1)
    : input.publicId;

  const paramsToSign: Record<string, string | number> = {
    allowed_formats: rule.allowedFormats.join(','),
    folder: input.folder,
    public_id: leafPublicId,
    timestamp,
    type: rule.deliveryType,
    unique_filename: 'false',
    overwrite: 'true',
  };

  if (rule.resourceType !== 'raw' && rule.stripExif) {
    paramsToSign.exif = 'false';
    paramsToSign.image_metadata = 'false';
  }

  if (rule.kind === 'avatar') {
    paramsToSign.transformation = 'c_fill,g_face,w_512,h_512,fl_strip_profile';
  } else if (rule.defaultTransformation && rule.resourceType !== 'raw') {
    paramsToSign.transformation = `${rule.defaultTransformation},fl_strip_profile`;
  }

  const signature = client.utils.api_sign_request(paramsToSign, creds.apiSecret);
  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${rule.resourceType}/upload`;

  return {
    signature,
    timestamp,
    folder: input.folder,
    publicId: input.publicId,
    cloudName: creds.cloudName,
    apiKey: creds.apiKey,
    uploadUrl,
    resourceType: rule.resourceType,
    deliveryType: rule.deliveryType,
    allowedFormats: [...rule.allowedFormats],
    maxFileSizeBytes: rule.maxBytes,
    signedParams: paramsToSign,
  };
}

/**
 * Queries Cloudinary Admin API for canonical asset metadata (format, bytes, folder, type)
 * so registration never blindly trusts client-reported upload parameters.
 */
export async function fetchCloudinaryAsset(input: {
  publicId: string;
  resourceType: 'image' | 'raw' | 'video';
  deliveryType: MediaDeliveryType;
}): Promise<VerifiedCloudinaryResource | null> {
  if (!isCloudinaryConfigured()) {
    return null;
  }

  const client = getCloudinaryClient();
  try {
    const resource = await client.api.resource(input.publicId, {
      resource_type: input.resourceType,
      type: input.deliveryType,
    });

    return {
      publicId: String(resource.public_id ?? input.publicId),
      resourceType: (resource.resource_type as 'image' | 'raw' | 'video') ?? input.resourceType,
      deliveryType: (resource.type as MediaDeliveryType) ?? input.deliveryType,
      format: String(resource.format ?? '').toLowerCase(),
      bytes: Number(resource.bytes ?? 0),
      width: typeof resource.width === 'number' ? resource.width : null,
      height: typeof resource.height === 'number' ? resource.height : null,
      secureUrl: String(resource.secure_url ?? ''),
      createdAt: typeof resource.created_at === 'string' ? resource.created_at : null,
    };
  } catch (error) {
    const status =
      typeof error === 'object' && error !== null && 'http_code' in error
        ? Number((error as { http_code?: unknown }).http_code)
        : null;
    if (status === 404) {
      return null;
    }
    throw error;
  }
}

/**
 * Generates a delivery URL via Cloudinary SDK:
 * - public (`upload`) assets return optimized f_auto,q_auto responsive URLs
 * - private (`authenticated`) assets return short-lived signed URLs
 */
export function buildSignedCloudinaryDeliveryUrl(input: {
  publicId: string;
  resourceType: 'image' | 'raw' | 'video';
  deliveryType: MediaDeliveryType;
  width?: number;
  height?: number;
  crop?: 'fill' | 'fit' | 'limit' | 'thumb' | 'scale';
  gravity?: 'auto' | 'face' | 'center';
  format?: string;
  quality?: 'auto' | number;
  page?: number;
  attachment?: boolean;
  expiresInSeconds?: number;
}): string {
  const client = getCloudinaryClient();
  const isPrivate = input.deliveryType === 'authenticated';
  const isPdfThumbnail = input.page !== undefined && input.page > 0;
  const expiresAt =
    Math.floor(Date.now() / 1000) + (input.expiresInSeconds ?? MEDIA_LIMITS.SIGNED_URL_TTL_SECONDS);

  if (input.resourceType === 'raw') {
    return client.url(input.publicId, {
      resource_type: 'raw',
      type: input.deliveryType,
      secure: true,
      sign_url: isPrivate,
      expires_at: isPrivate ? expiresAt : undefined,
      flags: input.attachment ? 'attachment' : undefined,
    });
  }

  const transformation: Array<Record<string, string | number>> = [];
  const resizeEntry: Record<string, string | number> = {};

  if (isPdfThumbnail) {
    resizeEntry.page = Math.floor(input.page ?? 1);
  }
  if (input.width && input.width > 0) {
    resizeEntry.width = Math.floor(input.width);
  }
  if (input.height && input.height > 0) {
    resizeEntry.height = Math.floor(input.height);
  }
  if (input.crop) {
    resizeEntry.crop = input.crop;
  } else if (input.width || input.height) {
    resizeEntry.crop = 'limit';
  }
  if (input.gravity) {
    resizeEntry.gravity = input.gravity;
  }
  if (Object.keys(resizeEntry).length > 0) {
    transformation.push(resizeEntry);
  }

  const deliveryEntry: Record<string, string | number> = {
    fetch_format: input.format ?? (isPdfThumbnail ? 'jpg' : 'auto'),
    quality: input.quality ?? 'auto',
    flags: input.attachment ? 'attachment' : 'strip_profile',
  };
  transformation.push(deliveryEntry);

  return client.url(input.publicId, {
    resource_type: input.resourceType,
    type: input.deliveryType,
    secure: true,
    sign_url: isPrivate,
    expires_at: isPrivate ? expiresAt : undefined,
    transformation,
  });
}

/**
 * Deletes an asset from Cloudinary using the explicit resource_type and delivery type.
 */
export async function deleteCloudinaryAsset(input: {
  publicId: string;
  resourceType: 'image' | 'raw' | 'video';
  deliveryType: MediaDeliveryType;
}): Promise<{ deleted: boolean; result: string }> {
  if (!isCloudinaryConfigured()) {
    return { deleted: true, result: 'skipped_unconfigured' };
  }

  const client = getCloudinaryClient();
  const response = await client.uploader.destroy(input.publicId, {
    resource_type: input.resourceType,
    type: input.deliveryType,
    invalidate: true,
  });

  const result = typeof response?.result === 'string' ? response.result : 'unknown';
  return {
    deleted: result === 'ok' || result === 'not found',
    result,
  };
}

/**
 * Lists Cloudinary resources under a prefix (used for 24h orphan cleanup verification).
 */
export async function listCloudinaryResourcesByPrefix(input: {
  prefix: string;
  resourceType: 'image' | 'raw' | 'video';
  deliveryType: MediaDeliveryType;
  maxResults?: number;
}): Promise<Array<{ publicId: string; createdAt: string | null; bytes: number }>> {
  if (!isCloudinaryConfigured()) {
    return [];
  }

  const client = getCloudinaryClient();
  const response = await client.api.resources({
    type: input.deliveryType,
    resource_type: input.resourceType,
    prefix: input.prefix,
    max_results: input.maxResults ?? 100,
  });

  const resources = Array.isArray(response?.resources) ? response.resources : [];
  return resources.map((item: Record<string, unknown>) => ({
    publicId: String(item.public_id ?? ''),
    createdAt: typeof item.created_at === 'string' ? item.created_at : null,
    bytes: Number(item.bytes ?? 0),
  }));
}

/**
 * Queries Cloudinary Admin API account usage & storage limits.
 */
export async function fetchCloudinaryPlanUsage(): Promise<CloudinaryPlanUsage> {
  if (!isCloudinaryConfigured()) {
    return {
      configured: false,
      planName: null,
      usedBytes: 0,
      limitBytes: null,
      usagePct: null,
      resourcesCount: null,
    };
  }

  const client = getCloudinaryClient();
  const usage = await client.api.usage();

  const storageObj =
    typeof usage?.storage === 'object' && usage.storage !== null
      ? (usage.storage as Record<string, unknown>)
      : {};

  const usedBytes = Number(storageObj.usage ?? 0);
  const limitBytes =
    typeof storageObj.limit === 'number' && storageObj.limit > 0 ? storageObj.limit : null;
  const usedPercent =
    typeof storageObj.used_percent === 'number'
      ? storageObj.used_percent
      : limitBytes
        ? Number(((usedBytes / limitBytes) * 100).toFixed(2))
        : null;

  return {
    configured: true,
    planName: typeof usage?.plan === 'string' ? usage.plan : null,
    usedBytes,
    limitBytes,
    usagePct: usedPercent,
    resourcesCount: typeof usage?.resources === 'number' ? usage.resources : null,
  };
}

/**
 * Uploads a server-side Buffer directly to Cloudinary under the signed upload rules.
 * Used exclusively by MediaService for server-proxied legacy endpoints.
 */
export async function uploadBufferToCloudinary(input: {
  buffer: Buffer;
  kind: MediaUploadKind;
  folder: string;
  publicId: string;
  format: string;
}): Promise<VerifiedCloudinaryResource> {
  const client = getCloudinaryClient();
  const rule = MEDIA_RULES[input.kind];
  const leafPublicId = input.publicId.startsWith(`${input.folder}/`)
    ? input.publicId.slice(input.folder.length + 1)
    : input.publicId;

  const result = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder: input.folder,
        public_id: leafPublicId,
        resource_type: rule.resourceType,
        type: rule.deliveryType,
        allowed_formats: [...rule.allowedFormats],
        overwrite: true,
        unique_filename: false,
        ...(rule.resourceType !== 'raw' && rule.stripExif
          ? { exif: false, image_metadata: false }
          : {}),
        ...(rule.kind === 'avatar'
          ? { transformation: [{ width: 512, height: 512, crop: 'fill', gravity: 'face', flags: 'strip_profile' }] }
          : {}),
      },
      (error, uploadResult) => {
        if (error) {
          reject(error);
          return;
        }
        resolve((uploadResult ?? {}) as Record<string, unknown>);
      },
    );
    stream.end(input.buffer);
  });

  return {
    publicId: String(result.public_id ?? input.publicId),
    resourceType: (result.resource_type as 'image' | 'raw' | 'video') ?? 'image',
    deliveryType: (result.type as MediaDeliveryType) ?? rule.deliveryType,
    format: String(result.format ?? input.format).toLowerCase(),
    bytes: Number(result.bytes ?? input.buffer.length),
    width: typeof result.width === 'number' ? result.width : null,
    height: typeof result.height === 'number' ? result.height : null,
    secureUrl: String(result.secure_url ?? ''),
    createdAt: typeof result.created_at === 'string' ? result.created_at : null,
  };
}

