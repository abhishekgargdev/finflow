import { INBOX_ITEM_KINDS, type InboxItemKind } from '@/constants/admin';
import { apiSuccess } from '@/lib/api-response';
import { UnauthorizedError, ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { adminInboxStatusSchema, type AdminInboxStatusInput } from '@/modules/admin/schema';
import { adminService } from '@/modules/admin/server';

interface InboxItemParams {
  kind: string;
  id: string;
}

function parseKind(raw: string): InboxItemKind {
  if ((INBOX_ITEM_KINDS as readonly string[]).includes(raw)) {
    return raw as InboxItemKind;
  }
  throw new ValidationError('Invalid inbox item type');
}

export const PATCH = withApi<AdminInboxStatusInput, unknown, InboxItemParams>(
  async (_req, { user, body, params, requestId }) => {
    if (!user) throw new UnauthorizedError();
    const kind = parseKind(params.kind);
    const result = await adminService.updateInboxStatus(user, kind, params.id, body);
    return apiSuccess(result, { requestId });
  },
  {
    requireAuth: true,
    requireRole: 'admin',
    bodySchema: adminInboxStatusSchema,
    rateLimit: 'API_NORMAL',
  },
);
