import { NextResponse } from 'next/server';
import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import {
  documentIdParamSchema,
  downloadDocumentQuerySchema,
} from '@/modules/documents/schema';
import { documentService } from '@/modules/documents/server';

export const GET = withApi(
  async (_req, ctx) => {
    const { id } = documentIdParamSchema.parse(ctx.params);
    const query = ctx.query;

    if (query.sign === '1' || query.sign === 'true') {
      if (!ctx.user) {
        throw new UnauthorizedError();
      }
      const signed = await documentService.createSignedDownloadUrl(
        ctx.user.id,
        id,
        query.disposition,
      );
      return apiSuccess(signed, { requestId: ctx.requestId });
    }

    const stream = await documentService.resolveDocumentStream({
      documentId: id,
      sessionUserId: ctx.user?.id ?? null,
      requestedDisposition: query.disposition,
      exp: query.exp,
      uid: query.uid,
      sig: query.sig,
    });

    const safeFileName = stream.fileName.replace(/["\\\r\n]/g, '_');
    const encodedFileName = encodeURIComponent(stream.fileName);

    return new NextResponse(Buffer.from(stream.bytes), {
      status: 200,
      headers: {
        'Content-Type': stream.mimeType,
        'Content-Length': String(stream.bytes.byteLength),
        'Content-Disposition': `${stream.disposition}; filename="${safeFileName}"; filename*=UTF-8''${encodedFileName}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store, max-age=0',
        'Referrer-Policy': 'no-referrer',
      },
    });
  },
  {
    requireAuth: false,
    verifyOrigin: false,
    querySchema: downloadDocumentQuerySchema,
  },
);
