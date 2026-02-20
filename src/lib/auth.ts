import { SignJWT, jwtVerify } from 'jose';
import type { NextRequest, NextResponse } from 'next/server';
import { getAuthSecret } from '@/config/env';
import { APP_CONFIG, AUTH_CONFIG } from '@/constants/app';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import { WORKSPACE_ROLES, type WorkspaceRole } from '@/constants/tenancy';
import type { SessionUser } from '@/types/api';

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(getAuthSecret());
}

function normalizeWorkspaceRole(value: unknown): WorkspaceRole | undefined {
  if (typeof value === 'string' && (WORKSPACE_ROLES as readonly string[]).includes(value)) {
    return value as WorkspaceRole;
  }
  return undefined;
}

/**
 * Signs a compact HS256 JWT access token carrying the authenticated user's claims.
 */
export async function signSessionToken(
  user: SessionUser,
  ttlSeconds: number = AUTH_CONFIG.ACCESS_TOKEN_TTL_SECONDS,
): Promise<string> {
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
    workspaceId: user.workspaceId,
    workspaceRole: user.workspaceRole,
    currency: user.currency,
    timezone: user.timezone,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(getSecretKey());
}

/**
 * Verifies a JWT session token using the configured server secret; returns null if invalid.
 */
export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ['HS256'],
    });

    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
      return null;
    }

    const workspaceId =
      typeof payload.workspaceId === 'string' && payload.workspaceId.trim().length > 0
        ? payload.workspaceId
        : undefined;
    const workspaceRole = normalizeWorkspaceRole(payload.workspaceRole);

    return {
      id: payload.sub,
      email: payload.email,
      name: typeof payload.name === 'string' ? payload.name : 'FinFlow Member',
      role: payload.role === 'admin' ? 'admin' : 'user',
      ...(workspaceId ? { workspaceId } : {}),
      ...(workspaceRole ? { workspaceRole } : {}),
      currency: typeof payload.currency === 'string' ? payload.currency : DEFAULT_CURRENCY,
      timezone:
        typeof payload.timezone === 'string' ? payload.timezone : APP_CONFIG.DEFAULT_TIMEZONE,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves the authenticated session from either an Authorization Bearer header
 * or the secure httpOnly session cookie.
 */
export async function getSessionFromRequest(req: NextRequest): Promise<SessionUser | null> {
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) {
      return verifySessionToken(bearerToken);
    }
  }

  const cookieToken = req.cookies.get(APP_CONFIG.SESSION_COOKIE_NAME)?.value;
  if (!cookieToken) {
    return null;
  }

  return verifySessionToken(cookieToken);
}

/**
 * Reads the opaque httpOnly refresh token cookie from the request.
 */
export function getRefreshTokenFromRequest(req: NextRequest): string | null {
  return req.cookies.get(APP_CONFIG.REFRESH_COOKIE_NAME)?.value ?? null;
}

/**
 * Shared cookie attributes compatible with cross-origin iframe preview and OAuth popups
 * (HttpOnly + Secure + SameSite=None without Partitioned so popup and iframe share the jar).
 */
export function getAuthCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

/**
 * Attaches both the access JWT cookie and the opaque refresh token cookie to a response.
 */
export function attachAuthCookies(
  response: NextResponse,
  tokens: {
    accessToken: string;
    refreshToken: string;
    rememberMe: boolean;
  },
): NextResponse {
  const refreshMaxAge = tokens.rememberMe
    ? AUTH_CONFIG.REMEMBER_ME_TTL_SECONDS
    : AUTH_CONFIG.REFRESH_TOKEN_TTL_SECONDS;

  response.cookies.set(
    APP_CONFIG.SESSION_COOKIE_NAME,
    tokens.accessToken,
    getAuthCookieOptions(AUTH_CONFIG.ACCESS_TOKEN_TTL_SECONDS),
  );
  response.cookies.set(
    APP_CONFIG.REFRESH_COOKIE_NAME,
    tokens.refreshToken,
    getAuthCookieOptions(refreshMaxAge),
  );
  return response;
}

/**
 * Clears both access and refresh httpOnly cookies on logout or session revocation.
 */
export function clearAuthCookies(response: NextResponse): NextResponse {
  response.cookies.set(APP_CONFIG.SESSION_COOKIE_NAME, '', getAuthCookieOptions(0));
  response.cookies.set(APP_CONFIG.REFRESH_COOKIE_NAME, '', getAuthCookieOptions(0));
  return response;
}

/**
 * Extracts best-effort client IP and user agent for rate limiting and login history.
 */
export function getRequestClientMeta(req: NextRequest): { ipAddress: string; userAgent: string } {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  const ipAddress = forwarded || realIp || '127.0.0.1';
  const userAgent = req.headers.get('user-agent') || 'Unknown client';
  return { ipAddress, userAgent };
}

/**
 * Verifies request origin / X-Requested-With header on cookie-authenticated mutations
 * to block cross-site request forgery under SameSite=None.
 */
export function verifyMutationOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  if (req.headers.get('authorization')?.startsWith('Bearer ')) {
    return true;
  }

  const origin = req.headers.get('origin');
  const appUrl = (process.env.APP_URL || '').replace(/\/+$/, '');
  if (origin && appUrl) {
    try {
      if (new URL(origin).origin === new URL(appUrl).origin) {
        return true;
      }
    } catch {
      // Fall through to host check
    }
  }

  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (origin && host) {
    try {
      if (new URL(origin).host === host) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return req.headers.get('x-requested-with') === 'FinFlow';
}
