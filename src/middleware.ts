import { jwtVerify } from 'jose';
import { NextResponse, type NextRequest } from 'next/server';
import { APP_CONFIG } from '@/constants/app';
import { PUBLIC_MARKETING_ROUTES, ROUTES } from '@/constants/routes';
import { hasRole } from '@/lib/rbac';

const STATIC_PUBLIC_PATHS = new Set<string>([
  ...PUBLIC_MARKETING_ROUTES,
  ROUTES.LOGIN,
  ROUTES.SIGNUP,
  ROUTES.FORGOT_PASSWORD,
  ROUTES.RESET_PASSWORD,
  ROUTES.VERIFY_EMAIL,
  ROUTES.TWO_FA_CHALLENGE,
  ROUTES.ACCOUNT_LOCKED,
  ROUTES.SESSION_EXPIRED,
  ROUTES.OFFLINE,
  ROUTES.AUTH_CALLBACK,
  '/manifest.webmanifest',
  '/sw.js',
  '/robots.txt',
  '/sitemap.xml',
  '/blog/rss.xml',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-192x192.png',
  '/pwa-maskable-512x512.png',
]);

const PUBLIC_PREFIXES = [
  '/blog/',
  '/changelog/',
  '/auth/callback',
  '/newsletter/',
  '/reports/share/',
  '/insights/share/',
] as const;

const GUEST_ONLY_PATHS = new Set<string>([ROUTES.LOGIN, ROUTES.SIGNUP]);

function isPublicPath(pathname: string): boolean {
  if (STATIC_PUBLIC_PATHS.has(pathname)) return true;
  if (process.env.NODE_ENV !== 'production' && pathname.startsWith('/dev/')) return true;
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/.well-known/')
  )
    return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isAdminPath(pathname: string): boolean {
  return pathname === ROUTES.ADMIN || pathname.startsWith(`${ROUTES.ADMIN}/`);
}

interface VerifiedEdgeSession {
  userId: string;
  role: 'user' | 'admin';
}

async function verifyEdgeSession(token: string | undefined): Promise<VerifiedEdgeSession | null> {
  if (!token) return null;
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV !== 'production' && token.split('.').length === 3) {
      try {
        const rawPayload = token.split('.')[1];
        const decoded = JSON.parse(atob(rawPayload.replace(/-/g, '+').replace(/_/g, '/'))) as {
          sub?: unknown;
          role?: unknown;
        };
        if (typeof decoded.sub === 'string' && decoded.sub.length > 0) {
          return {
            userId: decoded.sub,
            role: decoded.role === 'admin' ? 'admin' : 'user',
          };
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
    if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
      return null;
    }
    return {
      userId: payload.sub,
      role: payload.role === 'admin' ? 'admin' : 'user',
    };
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/.well-known/')
  ) {
    return NextResponse.next();
  }

  const accessToken = request.cookies.get(APP_CONFIG.SESSION_COOKIE_NAME)?.value;
  const refreshToken = request.cookies.get(APP_CONFIG.REFRESH_COOKIE_NAME)?.value;
  const session = await verifyEdgeSession(accessToken);

  if (isPublicPath(pathname)) {
    // Logged-in users visiting login or signup are redirected to /dashboard
    if (session && GUEST_ONLY_PATHS.has(pathname)) {
      return NextResponse.redirect(new URL(ROUTES.DASHBOARD, request.url));
    }
    return NextResponse.next();
  }

  // Protected (app) and (admin) routes require authentication
  if (!session) {
    const loginUrl = new URL(ROUTES.LOGIN, request.url);
    const target = `${pathname}${search}`;
    if (target && target.startsWith('/') && !target.startsWith('//')) {
      loginUrl.searchParams.set('next', target);
    }
    if (refreshToken) {
      loginUrl.searchParams.set('refresh', '1');
    }
    return NextResponse.redirect(loginUrl);
  }

  // Admin-only routes enforce role guard at the edge via shared RBAC helper
  if (isAdminPath(pathname) && !hasRole(session, 'admin')) {
    const forbiddenUrl = new URL(ROUTES.DASHBOARD, request.url);
    forbiddenUrl.searchParams.set('notice', 'admin_required');
    return NextResponse.redirect(forbiddenUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
