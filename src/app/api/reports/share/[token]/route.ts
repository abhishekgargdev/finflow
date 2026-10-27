import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { reportsService } from '@/modules/reports/server';

export const runtime = 'nodejs';

/**
 * Public read-only resolution of an expiring signed report link.
 */
export const GET = withApi(
  async (_req, { params, requestId }) => {
    const token = params.token;
    if (!token || token.length < 16) {
      throw new ValidationError('Invalid share token');
    }
    const resolved = await reportsService.resolveSharedReport(token);
    return apiSuccess(resolved, { requestId });
  },
  {
    requireAuth: false,
    rateLimit: 'API_NORMAL',
  },
);

/**
 * Owner-authenticated revocation of a share link by record ID.
 */
export const DELETE = withApi(
  async (_req, { user, params, requestId }) => {
    const id = params.token;
    if (!id) throw new ValidationError('Share link ID is required');
    const revoked = await reportsService.revokeShareLink(user!.id, id);
    return apiSuccess(revoked, { requestId });
  },
  {
    requireAuth: true,
  },
);
