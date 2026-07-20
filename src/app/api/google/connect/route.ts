import { NextResponse } from 'next/server';
import { GOOGLE_SHEETS_CONFIG } from '@/constants/google-sheets';
import { apiSuccess } from '@/lib/api-response';
import { getAuthCookieOptions } from '@/lib/auth';
import { withApi } from '@/lib/with-api';
import {
  googleConnectQuerySchema,
  registerWorkspaceConnectionSchema,
} from '@/modules/google-sheets/schema';
import { googleSheetsService } from '@/modules/google-sheets/service';

/**
 * GET /api/google/connect
 * Starts the Google OAuth 2.0 Web Server flow with least-privilege Sheets & Drive file scopes
 * and offline access. Sets a browser-bound httpOnly nonce cookie for CSRF state verification.
 */
export const GET = withApi(
  async (_req, ctx) => {
    const { authorizeUrl, nonce, redirectUri, scopes } = googleSheetsService.initiateOAuthConnect(
      ctx.user!.id,
    );

    const response =
      ctx.query.redirect === '1'
        ? NextResponse.redirect(authorizeUrl)
        : apiSuccess(
            { authorizeUrl, redirectUri, scopes },
            { requestId: ctx.requestId, durationMs: Date.now() - ctx.startedAt },
          );

    response.cookies.set(
      GOOGLE_SHEETS_CONFIG.OAUTH_STATE_COOKIE_NAME,
      nonce,
      getAuthCookieOptions(GOOGLE_SHEETS_CONFIG.OAUTH_STATE_TTL_SECONDS),
    );

    return response;
  },
  {
    requireAuth: true,
    rateLimit: 'AUTH_STRICT',
    querySchema: googleConnectQuerySchema,
  },
);

/**
 * POST /api/google/connect
 * Registers a live client-side Workspace popup connection (email + status) while keeping
 * the short-lived Google OAuth access token strictly in browser memory.
 */
export const POST = withApi(
  async (_req, ctx) => {
    const status = await googleSheetsService.registerWorkspacePopupConnection(
      ctx.user!.id,
      ctx.body.email,
    );
    return apiSuccess(status, {
      requestId: ctx.requestId,
      durationMs: Date.now() - ctx.startedAt,
    });
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
    bodySchema: registerWorkspaceConnectionSchema,
  },
);
