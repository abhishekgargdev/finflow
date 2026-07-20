import crypto from 'node:crypto';
import { drive as googleDrive } from '@googleapis/drive';
import { OAuth2Client } from 'google-auth-library';
import { getEnv } from '@/config/env';
import { GOOGLE_SHEETS_CONFIG, GOOGLE_SHEETS_SCOPES } from '@/constants/google-sheets';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { ExternalServiceError } from '@/lib/errors';

const MAX_PENDING_STATES = 1_000;

interface PendingSheetsStateEntry {
  userId: string;
  nonceHash: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __finflowGoogleSheetsOAuthStates?: Map<string, PendingSheetsStateEntry>;
};

const pendingStates = (globalStore.__finflowGoogleSheetsOAuthStates ??= new Map());

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Resolves canonical APP_URL without trailing slash for OAuth redirect URI construction.
 */
export function getGoogleSheetsAppUrl(): string {
  const raw = process.env['APP_URL'] || getEnv().APP_URL;
  return raw.replace(/\/+$/, '');
}

export function getGoogleSheetsRedirectUri(): string {
  return `${getGoogleSheetsAppUrl()}${API_ROUTES.GOOGLE_CALLBACK}`;
}

export function isGoogleSheetsOAuthConfigured(): boolean {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = getEnv();
  return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
}

/**
 * Creates a googleapis OAuth2 client configured with FinFlow's Google Cloud credentials.
 */
export function createGoogleOAuth2Client(requireCredentials = true): OAuth2Client {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = getEnv();
  if (requireCredentials && (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET)) {
    throw new ExternalServiceError(
      'Google Sheets OAuth',
      'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured on the server.',
    );
  }

  return new OAuth2Client(
    GOOGLE_CLIENT_ID ?? '',
    GOOGLE_CLIENT_SECRET ?? '',
    getGoogleSheetsRedirectUri(),
  );
}

/**
 * Mints a single-use OAuth CSRF state bound to the authenticated FinFlow userId
 * and a browser-held httpOnly nonce cookie.
 */
export function createGoogleSheetsOAuthState(userId: string): { state: string; nonce: string } {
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
    userId,
    nonceHash: sha256Hex(nonce),
    expiresAt: now + GOOGLE_SHEETS_CONFIG.OAUTH_STATE_TTL_SECONDS * 1_000,
  });

  return { state, nonce };
}

/**
 * Consumes a single-use OAuth state and validates its cookie nonce in constant time.
 * Returns the bound FinFlow userId when valid, or null on mismatch/expiry.
 */
export function consumeGoogleSheetsOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): string | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }

  return entry.userId;
}

/**
 * Builds the Google OAuth 2.0 consent URL requesting offline access and least-privilege
 * Google Sheets + Drive file scopes only.
 */
export function buildGoogleSheetsAuthorizeUrl(state: string): string {
  const oauth2Client = createGoogleOAuth2Client(true);
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: true,
    scope: [...GOOGLE_SHEETS_SCOPES],
    state,
  });
}

export interface GoogleTokenExchangeResult {
  accessToken: string | null;
  refreshToken: string | null;
  email: string | null;
}

/**
 * Exchanges the authorization code for tokens via googleapis and resolves the connected
 * Google account email via Drive about.get (requires no extra profile/email scope).
 */
export async function exchangeGoogleSheetsCode(code: string): Promise<GoogleTokenExchangeResult> {
  const oauth2Client = createGoogleOAuth2Client(true);
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  let email: string | null = null;
  try {
    const drive = googleDrive({ version: 'v3', auth: oauth2Client });
    const about = await drive.about.get({ fields: 'user(emailAddress)' });
    const rawEmail = about.data.user?.emailAddress;
    if (typeof rawEmail === 'string' && rawEmail.includes('@')) {
      email = rawEmail.toLowerCase();
    }
  } catch {
    // Fallback to session email handled by service layer if Drive about lookup is unavailable
  }

  return {
    accessToken: tokens.access_token ?? null,
    refreshToken: tokens.refresh_token ?? null,
    email,
  };
}

/**
 * Creates an authenticated OAuth2 client from either a decrypted offline refresh token
 * or a short-lived Workspace popup access token.
 */
export function createSheetsAuthClient(credentials: {
  refreshToken?: string | null;
  accessToken?: string | null;
}): OAuth2Client {
  if (credentials.refreshToken) {
    const client = createGoogleOAuth2Client(true);
    client.setCredentials({ refresh_token: credentials.refreshToken });
    return client;
  }

  if (credentials.accessToken) {
    const client = createGoogleOAuth2Client(false);
    client.setCredentials({ access_token: credentials.accessToken });
    return client;
  }

  throw new ExternalServiceError(
    'Google Sheets',
    'No valid Google authorization token available. Please reconnect Google Sheets.',
  );
}

/**
 * Best-effort revocation of a stored Google refresh token when the user disconnects.
 */
export async function revokeGoogleRefreshToken(refreshToken: string): Promise<void> {
  try {
    const oauth2Client = createGoogleOAuth2Client(false);
    await oauth2Client.revokeToken(refreshToken);
  } catch {
    // Token may already be revoked or expired; local cleanup still proceeds safely
  }
}

/**
 * Renders the minimal OAuth callback HTML that notifies window.opener on the same origin
 * and falls back to redirecting to Settings when opened in a full browser tab.
 */
export function renderGoogleSheetsCallbackHtml(
  success: boolean,
  detail?: { email?: string | null; error?: string },
): string {
  const payload = success
    ? {
        type: GOOGLE_SHEETS_CONFIG.CALLBACK_MESSAGE_TYPE_SUCCESS,
        email: detail?.email ?? null,
      }
    : {
        type: GOOGLE_SHEETS_CONFIG.CALLBACK_MESSAGE_TYPE_ERROR,
        error: detail?.error || 'Could not connect Google Sheets.',
      };

  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const fallbackTarget = success
    ? `${ROUTES.SETTINGS}?google=connected`
    : `${ROUTES.SETTINGS}?google=error`;
  const statusText = success
    ? 'Google Sheets connected successfully. Closing window...'
    : 'Google Sheets connection could not be completed. You can close this window.';

  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>FinFlow Google Sheets</title></head>
  <body style="font-family:system-ui,sans-serif;background:#070d1b;color:#f1f5f9;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = ${JSON.stringify(fallbackTarget)};
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
