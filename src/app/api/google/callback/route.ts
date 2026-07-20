import { NextResponse } from 'next/server';
import { GOOGLE_SHEETS_CONFIG } from '@/constants/google-sheets';
import { getAuthCookieOptions } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import { renderGoogleSheetsCallbackHtml } from '@/modules/google-sheets/oauth';
import { googleCallbackQuerySchema } from '@/modules/google-sheets/schema';
import { googleSheetsService } from '@/modules/google-sheets/service';

function buildHtmlResponse(html: string, status = 200): NextResponse {
  const response = new NextResponse(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
  response.cookies.set(
    GOOGLE_SHEETS_CONFIG.OAUTH_STATE_COOKIE_NAME,
    '',
    getAuthCookieOptions(0),
  );
  return response;
}

/**
 * GET /api/google/callback
 * Handles the Google OAuth 2.0 redirect callback, verifies single-use CSRF state + cookie nonce,
 * encrypts and persists the offline refresh token, and notifies the opener window.
 */
export const GET = withApi(
  async (req, ctx) => {
    if (ctx.query.error) {
      const description =
        ctx.query.error === 'access_denied'
          ? 'Google Sheets access was cancelled.'
          : ctx.query.error_description || 'Google authorization failed.';
      return buildHtmlResponse(renderGoogleSheetsCallbackHtml(false, { error: description }), 400);
    }

    if (!ctx.query.code) {
      return buildHtmlResponse(
        renderGoogleSheetsCallbackHtml(false, { error: 'Missing authorization code from Google.' }),
        400,
      );
    }

    const cookieNonce = req.cookies.get(GOOGLE_SHEETS_CONFIG.OAUTH_STATE_COOKIE_NAME)?.value;

    try {
      const result = await googleSheetsService.completeOAuthCallback({
        code: ctx.query.code,
        state: ctx.query.state,
        cookieNonce,
        sessionUserId: ctx.user?.id,
        fallbackEmail: ctx.user?.email,
      });
      return buildHtmlResponse(renderGoogleSheetsCallbackHtml(true, { email: result.email }), 200);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to finish Google Sheets connection.';
      return buildHtmlResponse(renderGoogleSheetsCallbackHtml(false, { error: message }), 400);
    }
  },
  {
    requireAuth: false,
    verifyOrigin: false,
    rateLimit: 'AUTH_STRICT',
    querySchema: googleCallbackQuerySchema,
  },
);
