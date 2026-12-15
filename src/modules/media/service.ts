import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { getEnv } from '@/config/env';
import type { UserRole } from '@/constants/admin';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import {
  buildMediaFolder,
  MEDIA_LIMITS,
  MEDIA_RULES,
  type MediaDeliveryType,
  type MediaUploadKind,
} from '@/constants/media';
import type { TenantScope } from '@/lib/base-repository';
import {
  buildSignedCloudinaryDeliveryUrl,
  createCloudinaryUploadSignature,
  deleteCloudinaryAsset,
  fetchCloudinaryAsset,
  fetchCloudinaryPlanUsage,
  isCloudinaryConfigured,
  listCloudinaryResourcesByPrefix,
  uploadBufferToCloudinary,
} from '@/lib/cloudinary';
import { buildCloudinaryPublicUrl } from '@/lib/cloudinary-url';
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors';
import { emitDomainEvent } from '@/lib/events/bus';
import { BackgroundJobModel } from '@/lib/jobs/models';
import { logger } from '@/lib/logger';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import type { MediaDocument } from './model';
import { mediaRepository, mediaUploadIntentRepository } from './repository';
import {
  extractFileExtension,
  type DeliveryUrlOptions,
  type MediaAssetDTO,
  type MediaLinkedEntity,
  type MediaUsageDTO,
  type RegisterMediaUploadInput,
  type SignedMediaUploadDTO,
  type SignMediaUploadInput,
} from './schema';

export interface MediaActorScope extends TenantScope {
  workspaceId: string;
  userRole?: UserRole;
}

function inferFormatFromMimeOrName(mimeType: string, fileName: string): string {
  const ext = extractFileExtension(fileName);
  if (ext) {
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  const normalized = mimeType.toLowerCase();
  if (normalized === 'image/jpeg') return 'jpg';
  if (normalized === 'image/png') return 'png';
  if (normalized === 'image/webp') return 'webp';
  if (normalized === 'image/avif') return 'avif';
  if (normalized === 'application/pdf') return 'pdf';
  if (normalized === 'text/csv' || normalized === 'application/csv') return 'csv';
  if (normalized === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    return 'xlsx';
  }
  if (normalized === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return 'docx';
  }
  return '';
}

function inferMimeFromFormat(format: string): string {
  switch (format.toLowerCase()) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'avif':
      return 'image/avif';
    case 'pdf':
      return 'application/pdf';
    case 'csv':
      return 'text/csv';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    default:
      return 'application/octet-stream';
  }
}

function normalizeFormatAlias(format: string): string {
  const lower = format.trim().toLowerCase().replace(/^\./, '');
  return lower === 'jpeg' ? 'jpg' : lower;
}

function validateUploadPolicy(input: {
  kind: MediaUploadKind;
  userRole?: UserRole;
  mimeType?: string;
  format?: string;
  sizeBytes: number;
  fileName: string;
}): { format: string; mimeType: string } {
  const rule = MEDIA_RULES[input.kind];

  if (rule.adminOnly && input.userRole !== 'admin') {
    throw new ForbiddenError(`Only administrators may upload ${rule.label.toLowerCase()} assets`);
  }

  if (input.sizeBytes <= 0 || input.sizeBytes > rule.maxBytes) {
    const maxMb = (rule.maxBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '');
    throw new ValidationError(`${rule.label} exceeds the ${maxMb} MB maximum file size`);
  }

  const candidateFormat = normalizeFormatAlias(
    input.format || inferFormatFromMimeOrName(input.mimeType ?? '', input.fileName),
  );
  const allowedNormalized = rule.allowedFormats.map(normalizeFormatAlias);

  if (!candidateFormat || !allowedNormalized.includes(candidateFormat)) {
    throw new ValidationError(
      `Unsupported file format for ${rule.label}. Allowed: ${rule.allowedFormats.join(', ').toUpperCase()}`,
    );
  }

  if (input.mimeType) {
    const normalizedMime = input.mimeType.toLowerCase().split(';')[0]?.trim() ?? '';
    if (!rule.allowedMimeTypes.includes(normalizedMime)) {
      throw new ValidationError(
        `Unsupported MIME type (${normalizedMime}) for ${rule.label}`,
      );
    }
  }

  return {
    format: candidateFormat,
    mimeType: input.mimeType ?? inferMimeFromFormat(candidateFormat),
  };
}

function resolveResourceType(
  kind: MediaUploadKind,
  format: string,
): 'image' | 'raw' | 'video' {
  const rule = MEDIA_RULES[kind];
  if (rule.resourceType === 'raw') {
    return 'raw';
  }
  const normalized = normalizeFormatAlias(format);
  if (normalized === 'xlsx' || normalized === 'docx' || normalized === 'csv') {
    return 'raw';
  }
  return 'image';
}

function toMediaAssetDto(
  doc: MediaDocument,
  deliveryUrl: string,
  thumbnailUrl: string | null,
): MediaAssetDTO {
  return {
    id: String(doc._id),
    workspaceId: doc.workspaceId,
    userId: doc.userId,
    kind: doc.kind,
    publicId: doc.publicId,
    folder: doc.folder,
    resourceType: doc.resourceType,
    deliveryType: doc.deliveryType,
    format: doc.format,
    mimeType: doc.mimeType,
    bytes: doc.bytes,
    width: doc.width,
    height: doc.height,
    originalName: doc.originalName,
    deliveryUrl,
    thumbnailUrl,
    linkedEntity: doc.linkedEntity
      ? {
          entityType: doc.linkedEntity.entityType,
          entityId: doc.linkedEntity.entityId,
        }
      : null,
    status: doc.status,
    temporary: doc.temporary,
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : null,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

export const mediaService = {
  /**
   * Issues a short-lived Cloudinary upload signature scoped strictly to
   * finflow/<env>/<workspaceId>/<kind> without exposing api_secret.
   */
  async createUploadSignature(
    scope: MediaActorScope,
    input: SignMediaUploadInput,
  ): Promise<SignedMediaUploadDTO> {
    const rule = MEDIA_RULES[input.kind];
    const { format, mimeType } = validateUploadPolicy({
      kind: input.kind,
      userRole: scope.userRole,
      mimeType: input.mimeType,
      format: input.format,
      sizeBytes: input.sizeBytes,
      fileName: input.fileName,
    });

    const env = getEnv();
    const folder = buildMediaFolder(env.NODE_ENV, scope.workspaceId, input.kind);
    const assetUuid = crypto.randomUUID();
    const publicId = `${folder}/${assetUuid}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const expiresAt = new Date(Date.now() + MEDIA_LIMITS.ORPHAN_AGE_HOURS * 60 * 60 * 1000);

    const intent = await mediaUploadIntentRepository.create(scope, {
      kind: input.kind,
      folder,
      publicId,
      resourceType: rule.resourceType,
      deliveryType: rule.deliveryType,
      expectedFormat: format,
      expectedMimeType: mimeType,
      expectedMaxBytes: rule.maxBytes,
      originalName: input.fileName,
      status: 'pending',
      registeredMediaId: null,
      expiresAt,
    });

    if (isCloudinaryConfigured()) {
      const signed = createCloudinaryUploadSignature({
        kind: input.kind,
        folder,
        publicId,
        timestamp,
      });

      return {
        mode: 'cloudinary',
        intentId: String(intent._id),
        kind: input.kind,
        folder: signed.folder,
        publicId: signed.publicId,
        resourceType: signed.resourceType,
        deliveryType: signed.deliveryType,
        allowedFormats: signed.allowedFormats,
        maxFileSizeBytes: signed.maxFileSizeBytes,
        uploadUrl: signed.uploadUrl,
        cloudName: signed.cloudName,
        apiKey: signed.apiKey,
        signature: signed.signature,
        timestamp: signed.timestamp,
        signedParams: signed.signedParams,
      };
    }

    return {
      mode: 'local',
      intentId: String(intent._id),
      kind: input.kind,
      folder,
      publicId,
      resourceType: rule.resourceType,
      deliveryType: rule.deliveryType,
      allowedFormats: [...rule.allowedFormats],
      maxFileSizeBytes: rule.maxBytes,
      uploadUrl: null,
      cloudName: null,
      apiKey: null,
      signature: null,
      timestamp,
      signedParams: {},
    };
  },

  /**
   * Verifies that an uploaded asset belongs to the caller's workspace folder, obeys
   * format/byte constraints on the server, and records it in MediaModel.
   */
  async registerUpload(
    scope: MediaActorScope,
    input: RegisterMediaUploadInput,
  ): Promise<MediaAssetDTO> {
    const intent = await mediaUploadIntentRepository.findPendingById(scope, input.intentId);
    if (!intent) {
      throw new NotFoundError('Upload intent');
    }
    if (intent.status !== 'pending') {
      throw new ValidationError('Upload intent has already been consumed or expired');
    }

    const rule = MEDIA_RULES[intent.kind];
    if (rule.adminOnly && scope.userRole !== 'admin') {
      throw new ForbiddenError(`Only administrators may register ${rule.label.toLowerCase()} assets`);
    }

    const expectedPrefix = `${intent.folder}/`;
    if (!input.publicId.startsWith(expectedPrefix) || input.publicId.includes('..')) {
      throw new ForbiddenError('Uploaded asset publicId does not belong to your workspace folder');
    }

    let canonicalFormat = normalizeFormatAlias(input.format);
    let canonicalBytes = input.bytes;
    let canonicalWidth = input.width ?? null;
    let canonicalHeight = input.height ?? null;
    let canonicalResourceType =
      input.resourceType ?? resolveResourceType(intent.kind, canonicalFormat);
    const canonicalDeliveryType: MediaDeliveryType = rule.deliveryType;
    let localDataUrl: string | null = null;

    if (isCloudinaryConfigured()) {
      const remoteAsset = await fetchCloudinaryAsset({
        publicId: input.publicId,
        resourceType: canonicalResourceType,
        deliveryType: canonicalDeliveryType,
      });

      if (remoteAsset) {
        canonicalFormat = normalizeFormatAlias(remoteAsset.format || canonicalFormat);
        canonicalBytes = remoteAsset.bytes;
        canonicalWidth = remoteAsset.width;
        canonicalHeight = remoteAsset.height;
        canonicalResourceType = remoteAsset.resourceType;
      }

      try {
        validateUploadPolicy({
          kind: intent.kind,
          userRole: scope.userRole,
          mimeType: input.mimeType,
          format: canonicalFormat,
          sizeBytes: canonicalBytes,
          fileName: input.originalName,
        });
      } catch (err) {
        await deleteCloudinaryAsset({
          publicId: input.publicId,
          resourceType: canonicalResourceType,
          deliveryType: canonicalDeliveryType,
        }).catch(() => undefined);
        throw err;
      }
    } else {
      validateUploadPolicy({
        kind: intent.kind,
        userRole: scope.userRole,
        mimeType: input.mimeType,
        format: canonicalFormat,
        sizeBytes: canonicalBytes,
        fileName: input.originalName,
      });

      if (input.localDataUrl) {
        localDataUrl = input.localDataUrl;
      }
    }

    const expiresAt =
      rule.temporary && rule.ttlHours
        ? new Date(Date.now() + rule.ttlHours * 60 * 60 * 1000)
        : null;

    const created = await mediaRepository.createForScope(scope, {
      kind: intent.kind,
      publicId: input.publicId,
      folder: intent.folder,
      resourceType: canonicalResourceType,
      deliveryType: canonicalDeliveryType,
      format: canonicalFormat,
      mimeType: input.mimeType ?? inferMimeFromFormat(canonicalFormat),
      bytes: canonicalBytes,
      width: canonicalWidth,
      height: canonicalHeight,
      originalName: input.originalName,
      localDataUrl,
      linkedEntity: input.linkedEntity ?? null,
      status: 'active',
      temporary: rule.temporary,
      expiresAt,
      deletionAttempts: 0,
      lastDeletionError: null,
      nextDeletionRetryAt: null,
    });

    await mediaUploadIntentRepository.markRegistered(scope, String(intent._id), String(created._id));
    await cacheDelete(CACHE_KEYS.MEDIA_USAGE(scope.workspaceId));

    await emitDomainEvent('media.uploaded', {
      workspaceId: scope.workspaceId,
      userId: scope.userId,
      mediaId: String(created._id),
      kind: created.kind,
      bytes: created.bytes,
      publicId: created.publicId,
    });

    const deliveryUrl = await this.getDeliveryUrl(scope, created);
    const thumbnailUrl =
      created.format === 'pdf'
        ? await this.getDeliveryUrl(scope, created, { page: 1, format: 'jpg', width: 480 })
        : created.resourceType === 'image'
          ? await this.getDeliveryUrl(scope, created, { width: 480, crop: 'limit' })
          : null;

    return toMediaAssetDto(created, deliveryUrl, thumbnailUrl);
  },

  /**
   * Convenience server-side upload path so existing multipart routes can upload Buffers
   * directly through MediaService without contacting Cloudinary elsewhere.
   */
  async uploadBuffer(
    scope: MediaActorScope,
    input: {
      kind: MediaUploadKind;
      fileName: string;
      mimeType: string;
      buffer: Buffer;
      linkedEntity?: MediaLinkedEntity;
    },
  ): Promise<MediaAssetDTO> {
    const signed = await this.createUploadSignature(scope, {
      kind: input.kind,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.byteLength,
    });

    const format = inferFormatFromMimeOrName(input.mimeType, input.fileName);

    if (signed.mode === 'cloudinary') {
      const uploaded = await uploadBufferToCloudinary({
        buffer: input.buffer,
        kind: input.kind,
        folder: signed.folder,
        publicId: signed.publicId,
        format,
      });

      return this.registerUpload(scope, {
        intentId: signed.intentId,
        publicId: uploaded.publicId,
        resourceType: uploaded.resourceType,
        format: uploaded.format || format,
        bytes: uploaded.bytes || input.buffer.byteLength,
        width: uploaded.width,
        height: uploaded.height,
        originalName: input.fileName,
        mimeType: input.mimeType,
        linkedEntity: input.linkedEntity,
      });
    }

    const dataUrl = `data:${input.mimeType};base64,${input.buffer.toString('base64')}`;
    return this.registerUpload(scope, {
      intentId: signed.intentId,
      publicId: signed.publicId,
      resourceType: resolveResourceType(input.kind, format),
      format,
      bytes: input.buffer.byteLength,
      originalName: input.fileName,
      mimeType: input.mimeType,
      localDataUrl: dataUrl,
      linkedEntity: input.linkedEntity,
    });
  },

  /**
   * Resolves a secure delivery URL:
   * - public assets use f_auto/q_auto responsive Cloudinary URLs
   * - private (`authenticated`) assets validate workspace authorization and return signed URLs
   * - supports `{ page: 1, format: 'jpg' }` for PDF thumbnails
   */
  async getDeliveryUrl(
    scope: MediaActorScope | null,
    assetOrId: string | MediaDocument,
    options: DeliveryUrlOptions = {},
  ): Promise<string> {
    let asset: MediaDocument | null = null;

    if (typeof assetOrId === 'string') {
      if (!scope?.workspaceId) {
        throw new ForbiddenError('Workspace access is required to resolve media delivery URL');
      }
      if (mongoose.isValidObjectId(assetOrId)) {
        asset = await mediaRepository.findByIdInWorkspace(scope.workspaceId, assetOrId);
      } else {
        asset = await mediaRepository.findByPublicIdInWorkspace(scope.workspaceId, assetOrId);
      }
      if (!asset) {
        throw new NotFoundError('Media asset');
      }
    } else {
      asset = assetOrId;
    }

    if (asset.deliveryType === 'authenticated') {
      if (!scope?.workspaceId || scope.workspaceId !== asset.workspaceId) {
        throw new ForbiddenError('You do not have permission to access this private asset');
      }
    }

    if (asset.localDataUrl) {
      return asset.localDataUrl;
    }

    const rule = MEDIA_RULES[asset.kind];
    const effectiveCrop = options.crop ?? (asset.kind === 'avatar' ? 'fill' : undefined);
    const effectiveGravity = options.gravity ?? (asset.kind === 'avatar' ? 'face' : undefined);

    if (isCloudinaryConfigured()) {
      return buildSignedCloudinaryDeliveryUrl({
        publicId: asset.publicId,
        resourceType: asset.resourceType,
        deliveryType: asset.deliveryType,
        width: options.width,
        height: options.height,
        crop: effectiveCrop,
        gravity: effectiveGravity,
        format: options.format ?? (options.page ? 'jpg' : 'auto'),
        quality: 'auto',
        page: options.page,
        attachment: options.attachment,
      });
    }

    if (asset.deliveryType === 'upload') {
      const publicUrl = buildCloudinaryPublicUrl(asset.publicId, {
        resourceType: asset.resourceType,
        deliveryType: 'upload',
        width: options.width,
        height: options.height,
        crop: effectiveCrop,
        gravity: effectiveGravity,
        format: options.format ?? 'auto',
        quality: 'auto',
        page: options.page,
        stripMetadata: rule.stripExif,
      });
      if (publicUrl) {
        return publicUrl;
      }
    }

    return `/api/media/${String(asset._id)}/url`;
  },

  /**
   * Returns a MediaAssetDTO with a fresh delivery URL and thumbnail URL.
   */
  async getAsset(scope: MediaActorScope, mediaId: string): Promise<MediaAssetDTO> {
    const doc = await mediaRepository.findByIdInWorkspace(scope.workspaceId, mediaId);
    if (!doc) {
      throw new NotFoundError('Media asset');
    }
    const deliveryUrl = await this.getDeliveryUrl(scope, doc);
    const thumbnailUrl =
      doc.format === 'pdf'
        ? await this.getDeliveryUrl(scope, doc, { page: 1, format: 'jpg', width: 480 })
        : doc.resourceType === 'image'
          ? await this.getDeliveryUrl(scope, doc, { width: 480, crop: 'limit' })
          : null;

    return toMediaAssetDto(doc, deliveryUrl, thumbnailUrl);
  },

  /**
   * Soft-deletes a media record and schedules/executes Cloudinary removal via BackgroundJobModel
   * so transient provider failures never leave silent dangling assets.
   */
  async delete(
    scope: MediaActorScope,
    assetOrId: string | MediaDocument,
  ): Promise<{ deleted: boolean; mediaId: string; status: 'deleted' | 'pending_delete' }> {
    const asset =
      typeof assetOrId === 'string'
        ? mongoose.isValidObjectId(assetOrId)
          ? await mediaRepository.findByIdInWorkspace(scope.workspaceId, assetOrId)
          : await mediaRepository.findByPublicIdInWorkspace(scope.workspaceId, assetOrId)
        : assetOrId;

    if (!asset) {
      throw new NotFoundError('Media asset');
    }

    if (asset.workspaceId !== scope.workspaceId) {
      throw new ForbiddenError('Cannot delete media owned by another workspace');
    }

    const mediaId = String(asset._id);

    await mediaRepository.updateById(scope, mediaId, {
      $set: {
        status: 'pending_delete',
        deletedAt: new Date(),
        nextDeletionRetryAt: new Date(),
      },
    });

    const job = await BackgroundJobModel.create({
      workspaceId: scope.workspaceId,
      userId: scope.userId,
      type: 'media_delete',
      status: 'running',
      progressPct: 10,
      payload: {
        mediaId,
        publicId: asset.publicId,
        resourceType: asset.resourceType,
        deliveryType: asset.deliveryType,
      },
      startedAt: new Date(),
    });

    await cacheDelete(CACHE_KEYS.MEDIA_USAGE(scope.workspaceId));

    try {
      const outcome = await deleteCloudinaryAsset({
        publicId: asset.publicId,
        resourceType: asset.resourceType,
        deliveryType: asset.deliveryType,
      });

      if (!outcome.deleted) {
        throw new Error(`Cloudinary destroy returned "${outcome.result}"`);
      }

      await mediaRepository.markDeletionSucceeded(mediaId);
      await BackgroundJobModel.updateOne(
        { _id: job._id },
        {
          $set: {
            status: 'completed',
            progressPct: 100,
            result: { mediaId, cloudinaryResult: outcome.result },
            completedAt: new Date(),
          },
        },
      ).exec();

      await emitDomainEvent('media.deleted', {
        workspaceId: scope.workspaceId,
        userId: scope.userId,
        mediaId,
        kind: asset.kind,
        publicId: asset.publicId,
      });

      return { deleted: true, mediaId, status: 'deleted' };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Media delete failed';
      const nextRetryAt = new Date(Date.now() + 5 * 60 * 1000);

      await mediaRepository.markDeletionFailed(
        mediaId,
        (asset.deletionAttempts ?? 0) + 1,
        message,
        nextRetryAt,
      );

      await BackgroundJobModel.updateOne(
        { _id: job._id },
        {
          $set: {
            status: 'queued',
            progressPct: 25,
            errorMessage: message,
          },
        },
      ).exec();

      logger.warn('Media deletion deferred to retry queue', {
        mediaId,
        publicId: asset.publicId,
        error: message,
      });

      return { deleted: false, mediaId, status: 'pending_delete' };
    }
  },

  /**
   * Retries any media deletions that previously failed due to transient Cloudinary errors.
   */
  async retryPendingDeletions(
    limit = 50,
    now = new Date(),
  ): Promise<{
    processed: number;
    succeeded: number;
    failed: number;
  }> {
    const pending = await mediaRepository.findPendingDeletions(now, limit);

    let succeeded = 0;
    let failed = 0;

    for (const asset of pending) {
      const id = String(asset._id);
      const nextAttempt = (asset.deletionAttempts ?? 0) + 1;

      try {
        const outcome = await deleteCloudinaryAsset({
          publicId: asset.publicId,
          resourceType: asset.resourceType,
          deliveryType: asset.deliveryType,
        });
        if (!outcome.deleted) {
          throw new Error(`Unexpected Cloudinary delete result: ${outcome.result}`);
        }
        await mediaRepository.markDeletionSucceeded(id);
        await BackgroundJobModel.updateMany(
          { type: 'media_delete', 'payload.mediaId': id, status: { $ne: 'completed' } },
          {
            $set: {
              status: 'completed',
              progressPct: 100,
              completedAt: new Date(),
              result: { mediaId: id, cloudinaryResult: outcome.result },
            },
          },
        ).exec();
        succeeded += 1;
      } catch (error) {
        failed += 1;
        const message = error instanceof Error ? error.message : 'Retry delete error';
        const exhausted = nextAttempt >= MEDIA_LIMITS.DELETE_MAX_ATTEMPTS;
        const backoffMinutes = Math.min(60, 5 * Math.pow(2, nextAttempt - 1));
        await mediaRepository.markDeletionFailed(
          id,
          nextAttempt,
          message,
          exhausted ? null : new Date(Date.now() + backoffMinutes * 60 * 1000),
        );
      }
    }

    return {
      processed: pending.length,
      succeeded,
      failed,
    };
  },

  /**
   * Cleans up unregistered upload intents older than 24 hours and expired temporary import files.
   */
  async cleanupOrphanedUploads(now = new Date()): Promise<{
    orphanedIntentsCleaned: number;
    expiredTempFilesDeleted: number;
  }> {
    const cutoff = new Date(now.getTime() - MEDIA_LIMITS.ORPHAN_AGE_HOURS * 60 * 60 * 1000);
    const orphanedIntents = await mediaUploadIntentRepository.findOrphanedIntents(cutoff, 100, now);

    let orphanedIntentsCleaned = 0;
    for (const intent of orphanedIntents) {
      try {
        const resType = intent.resourceType === 'raw' ? 'raw' : 'image';
        await deleteCloudinaryAsset({
          publicId: intent.publicId,
          resourceType: resType,
          deliveryType: intent.deliveryType,
        }).catch(() => undefined);
      } finally {
        await mediaUploadIntentRepository.markIntentCleaned(String(intent._id));
        orphanedIntentsCleaned += 1;
      }
    }

    // Also sweep expired temporary import files
    const expiredTemp = await mediaRepository.findExpiredTemporary(now, 100);
    let expiredTempFilesDeleted = 0;
    for (const asset of expiredTemp) {
      await this.delete(
        { userId: asset.userId, workspaceId: asset.workspaceId },
        asset,
      ).catch(() => undefined);
      expiredTempFilesDeleted += 1;
    }

    // Sweep orphaned Cloudinary temporary import_file assets older than 24h when configured
    if (isCloudinaryConfigured()) {
      const env = getEnv();
      const tempPrefix = `${MEDIA_LIMITS.ROOT_FOLDER}/${env.NODE_ENV.toLowerCase()}/`;
      const resources = await listCloudinaryResourcesByPrefix({
        prefix: tempPrefix,
        resourceType: 'raw',
        deliveryType: 'authenticated',
        maxResults: 50,
      }).catch(() => []);

      for (const remote of resources) {
        if (!remote.publicId.includes('/import_file/')) continue;
        const createdTime = remote.createdAt ? new Date(remote.createdAt).getTime() : 0;
        if (createdTime > 0 && createdTime <= cutoff.getTime()) {
          await deleteCloudinaryAsset({
            publicId: remote.publicId,
            resourceType: 'raw',
            deliveryType: 'authenticated',
          }).catch(() => undefined);
        }
      }
    }

    return { orphanedIntentsCleaned, expiredTempFilesDeleted };
  },

  /**
   * Computes workspace storage utilization plus Cloudinary account usage & 80% warning flag.
   */
  async usage(workspaceId?: string): Promise<MediaUsageDTO> {
    const cacheScope = workspaceId || 'global';
    const cacheKey = CACHE_KEYS.MEDIA_USAGE(cacheScope);
    const cached = await cacheGet<MediaUsageDTO>(cacheKey);
    if (cached) {
      return cached;
    }

    const [workspaceStats, planUsage] = await Promise.all([
      workspaceId
        ? mediaRepository.aggregateWorkspaceUsage(workspaceId)
        : Promise.resolve({ totalBytes: 0, totalCount: 0, breakdown: [] }),
      fetchCloudinaryPlanUsage().catch(() => ({
        configured: isCloudinaryConfigured(),
        planName: null,
        usedBytes: 0,
        limitBytes: null,
        usagePct: null,
        resourcesCount: null,
      })),
    ]);

    const limitBytes = planUsage.limitBytes ?? MEDIA_LIMITS.DEFAULT_LOCAL_PLAN_LIMIT_BYTES;
    const planUsedBytes = planUsage.configured
      ? Math.max(planUsage.usedBytes, workspaceStats.totalBytes)
      : workspaceStats.totalBytes;
    const computedPct =
      planUsage.usagePct !== null
        ? planUsage.usagePct
        : limitBytes > 0
          ? Number(((planUsedBytes / limitBytes) * 100).toFixed(2))
          : 0;

    const result: MediaUsageDTO = {
      workspaceUsedBytes: workspaceStats.totalBytes,
      workspaceAssetsCount: workspaceStats.totalCount,
      breakdown: workspaceStats.breakdown,
      cloudinaryConfigured: planUsage.configured,
      planName: planUsage.planName,
      planUsedBytes,
      planLimitBytes: limitBytes,
      usagePct: computedPct,
      warningThresholdPct: MEDIA_LIMITS.STORAGE_WARNING_THRESHOLD_PCT,
      isNearLimit: computedPct >= MEDIA_LIMITS.STORAGE_WARNING_THRESHOLD_PCT,
      resourcesCount: planUsage.resourcesCount ?? workspaceStats.totalCount,
    };

    await cacheSet(cacheKey, result, CACHE_TTL_SECONDS.MEDIA_USAGE);
    return result;
  },
};
