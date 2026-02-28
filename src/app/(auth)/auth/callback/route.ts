import { NextRequest, NextResponse } from 'next/server';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { attachAuthCookies, getRequestClientMeta } from '@/lib/auth';
import { logger } from '@/lib/logger';
import {
  consumeGoogleOAuthState,
  exchangeGoogleCodeForProfile,
  renderOAuthCallbackHtml,
} from '@/modules/auth/oauth';
import { authService } from '@/modules/auth/service';

function clearStateCookie(response: NextResponse): NextResponse {
  response.cookies.set(APP_CONFIG.OAUTH_STATE_COOKIE_NAME, '', {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: ROUTES.AUTH_CALLBACK,
    maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get('code') ?? undefined;
  const state = request.nextUrl.searchParams.get('state') ?? undefined;
  const error = request.nextUrl.searchParams.get('error') ?? undefined;
  const stateNonce = request.cookies.get(APP_CONFIG.OAUTH_STATE_COOKIE_NAME)?.value;

  if (error || !code || !consumeGoogleOAuthState(state, stateNonce)) {
    return clearStateCookie(
      new NextResponse(
        renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state.'),
        {
          status: 400,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        },
      ),
    );
  }

  try {
    const profile = await exchangeGoogleCodeForProfile(code);
    const session = await authService.signInWithGoogle(profile, getRequestClientMeta(request));

    const response = new NextResponse(renderOAuthCallbackHtml(true), {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
    attachAuthCookies(response, session);
    return clearStateCookie(response);
  } catch (err) {
    logger.error('Google OAuth callback error', { error: err });
    // Avoid 502/503/504 status codes on OAuth callback routes behind reverse proxies
    return clearStateCookie(
      new NextResponse(renderOAuthCallbackHtml(false, 'Google sign-in failed. Please try again.'), {
        status: 500,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    );
  }
}
