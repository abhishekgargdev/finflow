import crypto from 'node:crypto';
import { getEnv } from '@/config/env';
import { ROUTES } from '@/constants/routes';
import { ExternalServiceError } from '@/lib/errors';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __finflowOAuthStates?: Map<string, PendingStateEntry>;
};

const pendingStates = (globalStore.__finflowOAuthStates ??= new Map());

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Resolves the canonical APP_URL without trailing slash for OAuth redirect_uri construction.
 */
export function getOAuthAppUrl(): string {
  const raw = process.env['APP_URL'] || getEnv().APP_URL;
  return raw.replace(/\/+$/, '');
}

export function getGoogleRedirectUri(): string {
  return `${getOAuthAppUrl()}${ROUTES.AUTH_CALLBACK}`;
}

export function isGoogleOAuthConfigured(): boolean {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = getEnv();
  return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
}

/**
 * Mints a cryptographically random single-use state token bound to a browser cookie nonce.
 */
export function createGoogleOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) {
      pendingStates.delete(key);
    }
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });

  return { state, nonce };
}

/**
 * Consumes a single-use OAuth state token and verifies its browser-bound cookie nonce in constant time.
 */
export function consumeGoogleOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function buildGoogleAuthorizeUrl(state: string): string {
  const clientId = getEnv().GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new ExternalServiceError(
      'Google OAuth',
      'GOOGLE_CLIENT_ID is not configured in environment secrets.',
    );
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGoogleRedirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });

  return `${GOOGLE_AUTHORIZE_URL}?${params.toString()}`;
}

export interface GoogleUserProfile {
  googleId: string;
  email: string;
  name: string;
  avatar: string | null;
  emailVerified: boolean;
}

/**
 * Exchanges the authorization code with Google's token endpoint and fetches verified OIDC profile claims.
 */
export async function exchangeGoogleCodeForProfile(code: string): Promise<GoogleUserProfile> {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = getEnv();
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    throw new ExternalServiceError('Google OAuth', 'Google OAuth credentials are not configured.');
  }

  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      code,
      redirect_uri: getGoogleRedirectUri(),
    }),
  });

  const tokenData = (await tokenResponse.json().catch(() => ({}))) as {
    access_token?: string;
    error_description?: string;
  };

  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new ExternalServiceError(
      'Google OAuth',
      tokenData.error_description || 'Google token exchange failed.',
    );
  }

  const profileResponse = await fetch(GOOGLE_USERINFO_URL, {
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/json',
    },
  });

  const profileData = (await profileResponse.json().catch(() => ({}))) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  if (!profileResponse.ok || !profileData.sub || !profileData.email) {
    throw new ExternalServiceError('Google OAuth', 'Could not read Google account profile.');
  }

  return {
    googleId: profileData.sub,
    email: profileData.email.toLowerCase(),
    name: (profileData.name || profileData.email.split('@')[0] || 'FinFlow Member').slice(0, 60),
    avatar: profileData.picture ?? null,
    emailVerified: Boolean(profileData.email_verified),
  };
}

/**
 * Renders the minimal popup callback HTML that posts same-origin auth completion to window.opener.
 */
export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Authentication successful. Closing window...'
    : 'Authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>FinFlow Sign-In</title></head>
  <body style="font-family:system-ui,sans-serif;background:#070d1b;color:#f1f5f9;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = ${success ? `'${ROUTES.DASHBOARD}'` : `'${ROUTES.LOGIN}'`};
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
