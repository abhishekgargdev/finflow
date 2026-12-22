import { HTTP_STATUS } from '@/constants/errors';
import { SUPPORT_LIMITS } from '@/constants/support';
import { apiSuccess } from '@/lib/api-response';
import { ValidationError } from '@/lib/errors';
import { hasUnsafeMongoOperatorKey } from '@/lib/sanitize';
import { withApi } from '@/lib/with-api';
import { createFeedbackSchema } from '@/modules/support/schema';
import { supportService, type FeedbackScreenshotUpload } from '@/modules/support/service';

export const runtime = 'nodejs';

export const POST = withApi(
  async (req, ctx) => {
    const contentType = req.headers.get('content-type') ?? '';
    let rawPayload: Record<string, unknown>;
    let screenshot: FeedbackScreenshotUpload | null = null;

    if (contentType.includes('multipart/form-data')) {
      let formData: FormData;
      try {
        formData = await req.formData();
      } catch {
        throw new ValidationError('Invalid multipart form data');
      }

      const readText = (key: string): string | undefined => {
        const value = formData.get(key);
        return typeof value === 'string' ? value : undefined;
      };

      rawPayload = {
        type: readText('type') ?? '',
        message: readText('message') ?? '',
        currentPage: readText('currentPage'),
        appVersion: readText('appVersion'),
      };

      const fileEntry = formData.get('screenshot');
      if (fileEntry && fileEntry instanceof File && fileEntry.size > 0) {
        if (fileEntry.size > SUPPORT_LIMITS.MAX_SCREENSHOT_BYTES) {
          throw new ValidationError('Screenshot must be 2 MB or smaller');
        }
        const arrayBuffer = await fileEntry.arrayBuffer();
        screenshot = {
          fileName: fileEntry.name || 'screenshot.png',
          mimeType: fileEntry.type,
          bytes: new Uint8Array(arrayBuffer),
        };
      }
    } else {
      let parsedJson: unknown;
      try {
        parsedJson = await req.json();
      } catch {
        throw new ValidationError('Request body must be valid JSON or multipart form data');
      }
      if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
        throw new ValidationError('Feedback payload must be an object');
      }
      if (hasUnsafeMongoOperatorKey(parsedJson)) {
        throw new ValidationError('Request payload contains disallowed key names');
      }
      rawPayload = parsedJson as Record<string, unknown>;
    }

    const validated = createFeedbackSchema.parse(rawPayload);
    const data = await supportService.submitFeedback(ctx.user!, validated, {
      screenshot,
      userAgent: req.headers.get('user-agent'),
    });

    return apiSuccess(data, {
      status: HTTP_STATUS.CREATED,
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'FEEDBACK_HOURLY',
  },
);
