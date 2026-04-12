import { apiCreated } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { withApi } from '@/lib/with-api';
import { expenseService } from '@/modules/expenses/service';

export const POST = withApi(
  async (req, ctx) => {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      throw new ValidationError('Expected multipart/form-data with a receipt image file');
    }

    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof File)) {
      throw new ValidationError('Please attach a receipt image file under field "file"');
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const stored = await expenseService.uploadReceipt({
      userId: ctx.user!.id,
      workspaceId: ctx.workspaceId!,
      fileName: fileEntry.name || 'receipt.jpg',
      mimeType: fileEntry.type,
      bytes: new Uint8Array(arrayBuffer),
    });

    return apiCreated(stored, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
);
