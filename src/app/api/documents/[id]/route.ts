import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { parseMultipartDocumentRequest } from '@/modules/documents/form-parser';
import {
  documentIdParamSchema,
  updateDocumentMetaSchema,
} from '@/modules/documents/schema';
import { documentService } from '@/modules/documents/server';

export const GET = withApi(
  async (_req, ctx) => {
    const { id } = documentIdParamSchema.parse(ctx.params);
    const doc = await documentService.getDocument(ctx.user!.id, id);
    return apiSuccess(doc, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

export const PATCH = withApi(
  async (req, ctx) => {
    const { id } = documentIdParamSchema.parse(ctx.params);
    const contentType = req.headers.get('content-type') ?? '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const { rawMeta, file } = await parseMultipartDocumentRequest(formData, {
        requireFile: false,
      });
      const parsedMeta = updateDocumentMetaSchema.parse(rawMeta);
      const updated = await documentService.updateDocument(
        ctx.user!.id,
        id,
        parsedMeta,
        file ?? undefined,
      );
      return apiSuccess(updated, { requestId: ctx.requestId });
    }

    let rawJson: unknown;
    try {
      rawJson = await req.json();
    } catch {
      throw new ValidationError('Request body must be valid JSON or multipart/form-data');
    }

    if (
      rawJson &&
      typeof rawJson === 'object' &&
      'restore' in rawJson &&
      (rawJson as { restore?: unknown }).restore === true
    ) {
      const restored = await documentService.restoreDocument(ctx.user!.id, id);
      return apiSuccess(restored, { requestId: ctx.requestId });
    }

    const parsedMeta = updateDocumentMetaSchema.parse(rawJson);
    const updated = await documentService.updateDocument(ctx.user!.id, id, parsedMeta);
    return apiSuccess(updated, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);

export const DELETE = withApi(
  async (_req, ctx) => {
    const { id } = documentIdParamSchema.parse(ctx.params);
    const result = await documentService.deleteDocument(ctx.user!.id, id);
    return apiSuccess(result, { requestId: ctx.requestId });
  },
  { requireAuth: true },
);
