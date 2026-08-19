import { HTTP_STATUS } from '@/constants/errors';
import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { parseMultipartDocumentRequest } from '@/modules/documents/form-parser';
import {
  createDocumentMetaSchema,
  listDocumentsQuerySchema,
} from '@/modules/documents/schema';
import { documentService } from '@/modules/documents/server';

export const GET = withApi(
  async (_req, ctx) => {
    const data = await documentService.listDocuments(ctx.user!.id, ctx.query);
    return apiSuccess(data, { requestId: ctx.requestId });
  },
  {
    requireAuth: true,
    querySchema: listDocumentsQuerySchema,
  },
);

export const POST = withApi(
  async (req, ctx) => {
    const contentType = req.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      let rawJson: unknown;
      try {
        rawJson = await req.json();
      } catch {
        throw new ValidationError('Invalid JSON payload');
      }
      const parsedMeta = createDocumentMetaSchema.parse(rawJson);
      const created = await documentService.createDocument(ctx.user!.id, parsedMeta);
      return apiSuccess(created, {
        status: HTTP_STATUS.CREATED,
        requestId: ctx.requestId,
      });
    }

    if (!contentType.includes('multipart/form-data')) {
      throw new ValidationError('Document uploads must use application/json or multipart/form-data');
    }

    const formData = await req.formData();
    const { rawMeta, file } = await parseMultipartDocumentRequest(formData, { requireFile: true });
    const parsedMeta = createDocumentMetaSchema.parse(rawMeta);
    const created = await documentService.createDocument(ctx.user!.id, parsedMeta, file!);

    return apiSuccess(created, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
    });
  },
  {
    requireAuth: true,
  },
);
