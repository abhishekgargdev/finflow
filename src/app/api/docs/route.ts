import { NextResponse } from 'next/server';
import { HTTP_STATUS } from '@/constants/errors';
import { NotFoundError } from '@/lib/errors';
import { buildOpenApiDocument } from '@/lib/openapi';
import { withApi } from '@/lib/with-api';

/**
 * Serves the auto-generated OpenAPI JSON document in non-production environments only.
 */
export const GET = withApi(
  async () => {
    if (process.env.NODE_ENV === 'production') {
      throw new NotFoundError('OpenAPI documentation');
    }

    return NextResponse.json(buildOpenApiDocument(), {
      status: HTTP_STATUS.OK,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  },
  {
    requireAuth: false,
    rateLimit: 'API_NORMAL',
  },
);
