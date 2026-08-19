import { getEnv } from '@/config/env';
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  DOCUMENT_INLINE_PREVIEW_MIME_TYPES,
  DOCUMENT_LIMITS,
  DOCUMENT_TYPE_META,
  type DocumentAllowedMimeType,
} from '@/constants/documents';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { buildDocumentExpiryReminderTemplate } from '@/lib/email';
import { NotFoundError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { connectToDatabase } from '@/lib/mongoose';
import { getRequestContext } from '@/lib/request-context';
import { UserModel } from '@/modules/auth/model';
import { mediaService } from '@/modules/media/service';
import { NotificationService } from '@/modules/notifications/service';
import type { FinancialDocumentRecord } from './model';
import { documentRepository } from './repository';
import type {
  CreateDocumentMetaInput,
  DocumentDTO,
  DocumentsListResponseDTO,
  ListDocumentsQuery,
  SignedDownloadUrlDTO,
  UpdateDocumentMetaInput,
} from './schema';
import {
  classifyDocumentExpiry,
  getDocumentStorageProvider,
  resolveSafeDisposition,
  signDocumentDownloadToken,
  verifyDocumentDownloadToken,
} from './storage';

function resolveWorkspaceId(userId: string): string {
  return getRequestContext()?.workspaceId ?? userId;
}

function asDocumentMimeType(mimeType: string): DocumentAllowedMimeType {
  if ((DOCUMENT_ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return mimeType as DocumentAllowedMimeType;
  }
  return 'application/pdf';
}

function toDocumentDTO(
  doc: FinancialDocumentRecord,
  resolvedThumbnailUrl?: string | null,
): DocumentDTO {
  const { status, daysUntilExpiry } = classifyDocumentExpiry(doc.expiryDate);
  const inlinePreviewable = DOCUMENT_INLINE_PREVIEW_MIME_TYPES.has(doc.file.mimeType);

  return {
    id: String(doc._id),
    title: doc.title,
    type: doc.type,
    tags: doc.tags ?? [],
    linkedEntity: doc.linkedEntity
      ? { type: doc.linkedEntity.type, id: doc.linkedEntity.id }
      : null,
    file: {
      url: `${API_ROUTES.DOCUMENTS}/${String(doc._id)}/download`,
      name: doc.file.name,
      size: doc.file.size,
      mimeType: doc.file.mimeType,
      storageProvider: doc.file.storageProvider,
      inlinePreviewable,
      mediaId: doc.file.mediaId,
      thumbnailUrl: resolvedThumbnailUrl ?? doc.file.thumbnailUrl ?? null,
    },
    expiryDate: doc.expiryDate ? doc.expiryDate.toISOString() : null,
    expiryStatus: status,
    daysUntilExpiry,
    expiryReminderSentAt: doc.expiryReminderSentAt ? doc.expiryReminderSentAt.toISOString() : null,
    notes: doc.notes ?? '',
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function resolveDocumentThumbnail(
  userId: string,
  doc: FinancialDocumentRecord,
): Promise<string | null> {
  if (!doc.file.mediaId) {
    return doc.file.thumbnailUrl ?? null;
  }
  const scope = { userId, workspaceId: resolveWorkspaceId(userId) };
  try {
    if (doc.file.mimeType === 'application/pdf') {
      return await mediaService.getDeliveryUrl(scope, doc.file.mediaId, {
        page: 1,
        format: 'jpg',
        width: 480,
      });
    }
    if (doc.file.mimeType.startsWith('image/')) {
      return await mediaService.getDeliveryUrl(scope, doc.file.mediaId, {
        width: 480,
        crop: 'limit',
      });
    }
  } catch {
    return doc.file.thumbnailUrl ?? null;
  }
  return null;
}

class DocumentService {
  async listDocuments(userId: string, query: ListDocumentsQuery): Promise<DocumentsListResponseDTO> {
    const [paginated, stats, availableTags] = await Promise.all([
      documentRepository.listForUser(userId, query),
      documentRepository.getVaultStats(userId),
      documentRepository.listDistinctTags(userId),
    ]);

    const enrichedItems = await Promise.all(
      paginated.items.map(async (doc) => {
        const thumb = await resolveDocumentThumbnail(userId, doc);
        return toDocumentDTO(doc, thumb);
      }),
    );

    return {
      items: enrichedItems,
      summary: {
        ...stats,
        storageProvider: 'cloudinary',
      },
      availableTags,
      pagination: paginated.pagination,
    };
  }

  async getDocument(userId: string, documentId: string): Promise<DocumentDTO> {
    const doc = await documentRepository.findById(userId, documentId);
    if (!doc) {
      throw new NotFoundError('Document not found');
    }
    const thumb = await resolveDocumentThumbnail(userId, doc);
    return toDocumentDTO(doc, thumb);
  }

  async createDocument(
    userId: string,
    meta: CreateDocumentMetaInput,
    file?: { fileName: string; mimeType: string; bytes: Uint8Array },
  ): Promise<DocumentDTO> {
    const scope = { userId, workspaceId: resolveWorkspaceId(userId) };

    const mediaAsset = meta.mediaId
      ? await mediaService.getAsset(scope, meta.mediaId)
      : file
        ? await mediaService.uploadBuffer(scope, {
            kind: 'document',
            fileName: file.fileName,
            mimeType: file.mimeType,
            buffer: Buffer.from(file.bytes),
          })
        : null;

    if (!mediaAsset) {
      throw new ValidationError('Document file or mediaId is required');
    }

    try {
      const created = await documentRepository.create(userId, {
        title: meta.title,
        type: meta.type,
        tags: meta.tags,
        linkedEntity: meta.linkedEntity,
        file: {
          url: `${API_ROUTES.MEDIA}/${mediaAsset.id}/url`,
          storageKey: mediaAsset.publicId,
          storageProvider: 'cloudinary',
          name: mediaAsset.originalName,
          size: mediaAsset.bytes,
          mimeType: asDocumentMimeType(mediaAsset.mimeType),
          mediaId: mediaAsset.id,
          publicId: mediaAsset.publicId,
          thumbnailUrl: mediaAsset.thumbnailUrl,
        },
        expiryDate: meta.expiryDate ?? null,
        expiryReminderSentAt: null,
        notes: meta.notes,
      });

      return toDocumentDTO(created, mediaAsset.thumbnailUrl);
    } catch (error) {
      if (!meta.mediaId) {
        await mediaService.delete(scope, mediaAsset.id).catch(() => undefined);
      }
      throw error;
    }
  }

  async updateDocument(
    userId: string,
    documentId: string,
    meta: UpdateDocumentMetaInput,
    replacementFile?: { fileName: string; mimeType: string; bytes: Uint8Array },
  ): Promise<DocumentDTO> {
    const existing = await documentRepository.findById(userId, documentId);
    if (!existing) {
      throw new NotFoundError('Document not found');
    }

    const updateSet: Record<string, unknown> = {};
    if (meta.title !== undefined) updateSet.title = meta.title;
    if (meta.type !== undefined) updateSet.type = meta.type;
    if (meta.tags !== undefined) updateSet.tags = meta.tags;
    if (meta.linkedEntity !== undefined) updateSet.linkedEntity = meta.linkedEntity;
    if (meta.notes !== undefined) updateSet.notes = meta.notes;
    if (meta.expiryDate !== undefined) {
      updateSet.expiryDate = meta.expiryDate;
      updateSet.expiryReminderSentAt = null;
    }

    let uploadedMediaId: string | null = null;
    const scope = { userId, workspaceId: resolveWorkspaceId(userId) };

    if (meta.mediaId || replacementFile) {
      const mediaAsset = meta.mediaId
        ? await mediaService.getAsset(scope, meta.mediaId)
        : await mediaService.uploadBuffer(scope, {
            kind: 'document',
            fileName: replacementFile!.fileName,
            mimeType: replacementFile!.mimeType,
            buffer: Buffer.from(replacementFile!.bytes),
          });

      uploadedMediaId = mediaAsset.id;
      updateSet.file = {
        url: `${API_ROUTES.MEDIA}/${mediaAsset.id}/url`,
        storageKey: mediaAsset.publicId,
        storageProvider: 'cloudinary',
        name: mediaAsset.originalName,
        size: mediaAsset.bytes,
        mimeType: asDocumentMimeType(mediaAsset.mimeType),
        mediaId: mediaAsset.id,
        publicId: mediaAsset.publicId,
        thumbnailUrl: mediaAsset.thumbnailUrl,
      };
    }

    try {
      const updated = await documentRepository.updateById(userId, documentId, { $set: updateSet });
      if (!updated) {
        throw new NotFoundError('Document not found');
      }

      if (uploadedMediaId) {
        if (existing.file.mediaId) {
          await mediaService.delete(scope, existing.file.mediaId).catch(() => undefined);
        } else {
          const previousProvider = getDocumentStorageProvider(existing.file.storageProvider);
          await previousProvider.delete(existing.file.storageKey, existing.file.url);
        }
      }

      const thumb = await resolveDocumentThumbnail(userId, updated);
      return toDocumentDTO(updated, thumb);
    } catch (error) {
      if (uploadedMediaId && !meta.mediaId) {
        await mediaService.delete(scope, uploadedMediaId).catch(() => undefined);
      }
      throw error;
    }
  }

  async deleteDocument(userId: string, documentId: string): Promise<{ deleted: true; id: string }> {
    const deleted = await documentRepository.softDeleteById(userId, documentId);
    if (!deleted) {
      throw new NotFoundError('Document not found');
    }
    return { deleted: true, id: documentId };
  }

  async restoreDocument(userId: string, documentId: string): Promise<DocumentDTO> {
    const restored = await documentRepository.restoreById(userId, documentId);
    if (!restored) {
      throw new NotFoundError('Document not found');
    }
    const thumb = await resolveDocumentThumbnail(userId, restored);
    return toDocumentDTO(restored, thumb);
  }

  async createSignedDownloadUrl(
    userId: string,
    documentId: string,
    requestedDisposition: 'inline' | 'attachment',
  ): Promise<SignedDownloadUrlDTO> {
    const doc = await documentRepository.findById(userId, documentId);
    if (!doc) {
      throw new NotFoundError('Document not found');
    }

    const disposition = resolveSafeDisposition(doc.file.mimeType, requestedDisposition);
    const inlinePreviewable = DOCUMENT_INLINE_PREVIEW_MIME_TYPES.has(doc.file.mimeType);
    const ttlSeconds = DOCUMENT_LIMITS.SIGNED_URL_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

    if (doc.file.mediaId) {
      const scope = { userId, workspaceId: resolveWorkspaceId(userId) };
      const signedMediaUrl = await mediaService.getDeliveryUrl(scope, doc.file.mediaId, {
        attachment: disposition === 'attachment',
      });
      return {
        url: signedMediaUrl,
        expiresAt,
        disposition,
        inlinePreviewable,
        fileName: doc.file.name,
        mimeType: doc.file.mimeType,
      };
    }

    const storage = getDocumentStorageProvider(doc.file.storageProvider);
    if (storage.createDirectPresignedGetUrl) {
      const presigned = storage.createDirectPresignedGetUrl(doc.file.storageKey, {
        expiresInSeconds: ttlSeconds,
        fileName: doc.file.name,
        disposition,
      });
      if (presigned) {
        return {
          url: presigned,
          expiresAt,
          disposition,
          inlinePreviewable,
          fileName: doc.file.name,
          mimeType: doc.file.mimeType,
        };
      }
    }

    const signed = signDocumentDownloadToken({
      documentId,
      userId,
      disposition,
      ttlSeconds,
    });
    const params = new URLSearchParams({
      disposition,
      exp: signed.exp,
      uid: signed.uid,
      sig: signed.sig,
    });

    return {
      url: `${API_ROUTES.DOCUMENTS}/${documentId}/download?${params.toString()}`,
      expiresAt: signed.expiresAt,
      disposition,
      inlinePreviewable,
      fileName: doc.file.name,
      mimeType: doc.file.mimeType,
    };
  }

  async resolveDocumentStream(input: {
    documentId: string;
    sessionUserId: string | null;
    requestedDisposition: 'inline' | 'attachment';
    exp?: string;
    uid?: string;
    sig?: string;
  }): Promise<{
    bytes: Uint8Array;
    fileName: string;
    mimeType: string;
    disposition: 'inline' | 'attachment';
  }> {
    let authorizedUserId: string | null = input.sessionUserId;

    if (!authorizedUserId) {
      if (!input.exp || !input.uid || !input.sig) {
        throw new UnauthorizedError('Authentication or valid signed URL is required');
      }
      const valid = verifyDocumentDownloadToken({
        documentId: input.documentId,
        userId: input.uid,
        disposition: input.requestedDisposition,
        exp: input.exp,
        sig: input.sig,
      });
      if (!valid) {
        throw new UnauthorizedError('Download link is invalid or has expired');
      }
      authorizedUserId = input.uid;
    }

    const doc = await documentRepository.findById(authorizedUserId, input.documentId);
    if (!doc) {
      throw new NotFoundError('Document not found');
    }

    const disposition = resolveSafeDisposition(doc.file.mimeType, input.requestedDisposition);
    let bytes: Uint8Array;

    if (doc.file.mediaId) {
      const scope = {
        userId: authorizedUserId,
        workspaceId: resolveWorkspaceId(authorizedUserId),
      };
      const resolvedUrl = await mediaService.getDeliveryUrl(scope, doc.file.mediaId, {
        attachment: disposition === 'attachment',
      });

      if (resolvedUrl.startsWith('data:')) {
        const commaIdx = resolvedUrl.indexOf(',');
        const b64 = commaIdx >= 0 ? resolvedUrl.slice(commaIdx + 1) : '';
        bytes = new Uint8Array(Buffer.from(b64, 'base64'));
      } else {
        const res = await fetch(resolvedUrl);
        if (!res.ok) {
          throw new NotFoundError('Document file content unavailable');
        }
        bytes = new Uint8Array(await res.arrayBuffer());
      }
    } else {
      const storage = getDocumentStorageProvider(doc.file.storageProvider);
      bytes = await storage.readBytes(doc.file.storageKey, doc.file.url);
    }

    return {
      bytes,
      fileName: doc.file.name,
      mimeType: doc.file.mimeType,
      disposition,
    };
  }

  async runExpiryRemindersCron(): Promise<{
    scanned: number;
    sent: number;
    skipped: number;
    failed: number;
  }> {
    await connectToDatabase();
    const now = new Date();
    const dueDocs = await documentRepository.findDueForExpiryReminder(now);

    let sent = 0;
    let skipped = 0;
    let failed = 0;

    const appUrl = getEnv().APP_URL.replace(/\/+$/, '');
    const documentsUrl = `${appUrl}${ROUTES.DOCUMENTS}`;

    const userIds = Array.from(new Set(dueDocs.map((doc) => doc.userId)));
    const users =
      userIds.length > 0
        ? await UserModel.find({ _id: { $in: userIds }, deletedAt: null })
            .select('_id name email preferences')
            .lean()
            .exec()
        : [];

    const userMap = new Map(users.map((u) => [String(u._id), u]));

    for (const doc of dueDocs) {
      if (!doc.expiryDate) {
        skipped += 1;
        continue;
      }

      const owner = userMap.get(doc.userId);
      if (!owner || !owner.email || owner.preferences?.emailAlerts === false) {
        skipped += 1;
        continue;
      }

      const { daysUntilExpiry } = classifyDocumentExpiry(doc.expiryDate, now);
      const expiryDateLabel = doc.expiryDate.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });

      const template = buildDocumentExpiryReminderTemplate({
        ownerName: owner.name || 'there',
        documentTitle: doc.title,
        documentTypeLabel: DOCUMENT_TYPE_META[doc.type].label,
        expiryDateLabel,
        daysRemaining: daysUntilExpiry ?? 0,
        documentsUrl,
      });

      const dayKey = now.toISOString().slice(0, 10);
      try {
        await NotificationService.notify(doc.userId, {
          type: 'bill_due',
          severity: (daysUntilExpiry ?? 0) <= 3 ? 'critical' : 'warning',
          title: `Document expiring soon: ${doc.title}`,
          body: `${DOCUMENT_TYPE_META[doc.type].label} "${doc.title}" expires on ${expiryDateLabel}.`,
          link: ROUTES.DOCUMENTS,
          dedupeKey: `doc-expiry:${String(doc._id)}:${dayKey}`,
          emailTemplate: template,
          metadata: { documentId: String(doc._id) },
        });
        await documentRepository.markExpiryReminderSent(String(doc._id), now);
        sent += 1;
      } catch (error) {
        logger.error('Failed to dispatch document expiry reminder notification', {
          documentId: String(doc._id),
          error,
        });
        failed += 1;
      }
    }

    return {
      scanned: dueDocs.length,
      sent,
      skipped,
      failed,
    };
  }
}

export const documentService = new DocumentService();
