import { getEnv } from '@/config/env';
import { APP_CONFIG, AUTH_CONFIG } from '@/constants/app';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { signSessionToken } from '@/lib/auth';
import { sendEmail } from '@/lib/email';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  ValidationError,
} from '@/lib/errors';
import { logger } from '@/lib/logger';
import { withTransaction } from '@/lib/mongoose';
import { rateLimitPresets } from '@/lib/rate-limit';
import { resolveBootstrapRole } from '@/lib/rbac';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { seedDefaultCashAccountForUser } from '@/modules/accounts/service';
import { auditService } from '@/modules/activity/service';
import { getEffectiveFeatureFlags } from '@/modules/admin/flags';
import {
  buildPasswordResetEmailTemplate,
  buildVerificationEmailTemplate,
  buildWelcomeEmailTemplate,
} from '@/modules/auth/emails';
import type { LoginHistoryDocument, UserDocument } from '@/modules/auth/model';
import type { GoogleUserProfile } from '@/modules/auth/oauth';
import {
  generateSecureTokenPair,
  hashPassword,
  hashToken,
  verifyPassword,
} from '@/modules/auth/password';
import {
  authTokenRepository,
  loginHistoryRepository,
  userRepository,
} from '@/modules/auth/repository';
import type {
  AuthUserProfile,
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginHistoryEntry,
  LoginHistoryQuery,
  LoginInput,
  ResendVerificationInput,
  ResetPasswordInput,
  SignupInput,
  VerifyEmailInput,
} from '@/modules/auth/schema';
import { seedDefaultCategoriesForUser } from '@/modules/categories/service';
import { isSuspiciousLoginFingerprint } from '@/modules/privacy/calculations';
import { buildSuspiciousLoginAlertTemplate } from '@/modules/privacy/emails';
import { workspaceService } from '@/modules/workspaces/service';
import type { PaginationMeta, SessionUser } from '@/types/api';

export interface RequestMeta {
  ipAddress: string;
  userAgent: string;
}

export interface AuthSessionResult {
  user: AuthUserProfile;
  accessToken: string;
  refreshToken: string;
  rememberMe: boolean;
}

function getAppBaseUrl(): string {
  return (process.env['APP_URL'] || getEnv().APP_URL).replace(/\/+$/, '');
}

function parseDeviceLabel(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('chrome')
      ? 'Chrome'
      : ua.includes('safari') && !ua.includes('chrome')
        ? 'Safari'
        : ua.includes('firefox')
          ? 'Firefox'
          : 'Browser';

  const os =
    ua.includes('iphone') || ua.includes('ipad')
      ? 'iOS'
      : ua.includes('android')
        ? 'Android'
        : ua.includes('mac os')
          ? 'macOS'
          : ua.includes('windows')
            ? 'Windows'
            : ua.includes('linux')
              ? 'Linux'
              : 'Unknown OS';

  return `${browser} on ${os}`;
}

function toSessionUser(
  user: UserDocument,
  workspace?: { workspaceId: string; role: SessionUser['workspaceRole'] },
): SessionUser {
  return {
    id: String(user._id),
    email: user.email,
    name: user.name,
    role: user.role ?? 'user',
    ...(workspace?.workspaceId ? { workspaceId: workspace.workspaceId } : {}),
    ...(workspace?.role ? { workspaceRole: workspace.role } : {}),
    currency: user.currency ?? DEFAULT_CURRENCY,
    timezone: user.timezone ?? APP_CONFIG.DEFAULT_TIMEZONE,
  };
}

function toPublicProfile(user: UserDocument): AuthUserProfile {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role ?? 'user',
    emailVerified: user.emailVerified ? new Date(user.emailVerified).toISOString() : null,
    avatar: user.avatar ?? null,
    currency: user.currency ?? DEFAULT_CURRENCY,
    timezone: user.timezone ?? APP_CONFIG.DEFAULT_TIMEZONE,
    locale: user.locale ?? APP_CONFIG.DEFAULT_LOCALE,
    theme: user.theme ?? 'dark',
    preferences: {
      compactAmounts: Boolean(user.preferences?.compactAmounts),
      emailAlerts: user.preferences?.emailAlerts ?? true,
      weeklyDigest: Boolean(user.preferences?.weeklyDigest),
    },
    onboarding: {
      step: user.onboarding?.step ?? 1,
      completedSteps: Array.isArray(user.onboarding?.completedSteps)
        ? user.onboarding.completedSteps
        : [],
      completedAt: user.onboarding?.completedAt
        ? new Date(user.onboarding.completedAt).toISOString()
        : null,
      skippedAt: user.onboarding?.skippedAt
        ? new Date(user.onboarding.skippedAt).toISOString()
        : null,
      tourCompletedAt: user.onboarding?.tourCompletedAt
        ? new Date(user.onboarding.tourCompletedAt).toISOString()
        : null,
      tourDismissedAt: user.onboarding?.tourDismissedAt
        ? new Date(user.onboarding.tourDismissedAt).toISOString()
        : null,
      checklistDismissedAt: user.onboarding?.checklistDismissedAt
        ? new Date(user.onboarding.checklistDismissedAt).toISOString()
        : null,
    },
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : new Date().toISOString(),
  };
}

function toLoginHistoryEntry(doc: LoginHistoryDocument): LoginHistoryEntry {
  return {
    id: String(doc._id),
    provider: doc.provider,
    status: doc.status,
    ipAddress: doc.ipAddress,
    userAgent: doc.userAgent,
    deviceLabel: doc.deviceLabel,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

async function sendEmailSafely(payload: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<boolean> {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = getEnv();
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    logger.warn('SMTP credentials not configured; skipped outbound auth email', {
      subject: payload.subject,
    });
    return false;
  }
  try {
    await sendEmail(payload);
    return true;
  } catch (error) {
    logger.error('Outbound auth email failed', { subject: payload.subject, error });
    return false;
  }
}

async function issueSessionForUser(
  user: UserDocument,
  rememberMe: boolean,
  meta: RequestMeta,
): Promise<AuthSessionResult> {
  const userId = String(user._id);
  const activeWorkspace = await workspaceService.resolveActiveWorkspaceForUser(userId);
  const sessionUser = toSessionUser(user, {
    workspaceId: activeWorkspace.workspaceId,
    role: activeWorkspace.role,
  });
  const accessToken = await signSessionToken(sessionUser, AUTH_CONFIG.ACCESS_TOKEN_TTL_SECONDS);

  const { rawToken: refreshToken, tokenHash } = generateSecureTokenPair(40);
  const refreshTtlSeconds = rememberMe
    ? AUTH_CONFIG.REMEMBER_ME_TTL_SECONDS
    : AUTH_CONFIG.REFRESH_TOKEN_TTL_SECONDS;

  await authTokenRepository.createToken({
    userId: sessionUser.id,
    type: 'refresh_session',
    tokenHash,
    expiresAt: new Date(Date.now() + refreshTtlSeconds * 1000),
    rememberMe,
    tokenVersion: user.tokenVersion ?? 0,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return {
    user: toPublicProfile(user),
    accessToken,
    refreshToken,
    rememberMe,
  };
}

async function createAndSeedUser(data: {
  name: string;
  email: string;
  passwordHash: string | null;
  role?: 'user' | 'admin';
  emailVerified?: Date | null;
  avatar?: string | null;
  googleId?: string | null;
  currency: CurrencyCode;
  timezone: string;
}): Promise<UserDocument> {
  try {
    return await withTransaction(async (session) => {
      const created = await userRepository.createUser(data, session);
      const userId = String(created._id);
      await workspaceService.ensurePersonalWorkspaceForUser(
        userId,
        {
          name: data.name,
          baseCurrency: data.currency,
          timezone: data.timezone,
        },
        session,
      );
      await seedDefaultCategoriesForUser(userId, session);
      await seedDefaultCashAccountForUser(userId, data.currency, session);
      return created;
    });
  } catch (error) {
    // Graceful fallback for local non-replica-set MongoDB instances where transactions are unsupported
    const message = error instanceof Error ? error.message : '';
    if (message.includes('Transaction numbers are only allowed on a replica set')) {
      logger.warn(
        'MongoDB standalone instance detected; executing onboarding seed without transaction',
      );
      const created = await userRepository.createUser(data);
      const userId = String(created._id);
      await workspaceService.ensurePersonalWorkspaceForUser(userId, {
        name: data.name,
        baseCurrency: data.currency,
        timezone: data.timezone,
      });
      await seedDefaultCategoriesForUser(userId);
      await seedDefaultCashAccountForUser(userId, data.currency);
      return created;
    }
    throw error;
  }
}

async function issueAndSendVerificationEmail(user: UserDocument): Promise<void> {
  const userId = String(user._id);
  await authTokenRepository.revokeAllForUser(userId, 'email_verify');

  const { rawToken, tokenHash } = generateSecureTokenPair(32);
  await authTokenRepository.createToken({
    userId,
    type: 'email_verify',
    tokenHash,
    expiresAt: new Date(Date.now() + AUTH_CONFIG.VERIFY_TOKEN_TTL_MS),
  });

  const verifyUrl = `${getAppBaseUrl()}${ROUTES.VERIFY_EMAIL}?token=${encodeURIComponent(rawToken)}`;
  const emailContent = buildVerificationEmailTemplate({
    userName: user.name,
    verifyUrl,
    expiresHours: 24,
  });

  await sendEmailSafely({
    to: user.email,
    ...emailContent,
  });
}

/**
 * Auth domain service orchestrating credentials, tokens, rate-limit lockouts,
 * Google OAuth onboarding, and login history without touching HTTP objects.
 */
export const authService = {
  async signup(input: SignupInput, meta: RequestMeta): Promise<AuthSessionResult> {
    if (input.website && input.website.trim().length > 0) {
      logger.warn('Blocked signup submission via honeypot field');
      throw new ForbiddenError('Unable to process registration request.');
    }

    const turnstile = await verifyTurnstileToken(input.turnstileToken, meta.ipAddress);
    if (!turnstile.verified) {
      throw new ForbiddenError('Bot verification failed. Please retry.');
    }

    const flags = await getEffectiveFeatureFlags();
    const bootstrapRole = resolveBootstrapRole(input.email);
    if (!flags.signupsOpen && bootstrapRole !== 'admin') {
      throw new ForbiddenError('New account registrations are currently paused.');
    }

    const existing = await userRepository.findByEmail(input.email);
    if (existing) {
      throw new ConflictError('Unable to create account with the provided email address.');
    }

    const passwordHash = await hashPassword(input.password);
    const currency = input.currency ?? DEFAULT_CURRENCY;
    const timezone = input.timezone ?? APP_CONFIG.DEFAULT_TIMEZONE;

    const user = await createAndSeedUser({
      name: input.name,
      email: input.email,
      passwordHash,
      role: bootstrapRole,
      currency,
      timezone,
    });

    await issueAndSendVerificationEmail(user);

    await loginHistoryRepository.recordAttempt(String(user._id), {
      provider: 'credentials',
      status: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      deviceLabel: parseDeviceLabel(meta.userAgent),
    });

    const userWithPasswordFlag: UserDocument = { ...user, passwordHash };
    return issueSessionForUser(userWithPasswordFlag, false, meta);
  },

  async login(input: LoginInput, meta: RequestMeta): Promise<AuthSessionResult> {
    // Enforce 5 attempts per 15 min per IP + normalized email via Upstash sliding window
    const rateKey = `${meta.ipAddress}:${input.email}`;
    const rateResult = await rateLimitPresets.loginAttempt(rateKey);
    if (!rateResult.allowed) {
      throw new RateLimitError(rateResult.retryAfterSeconds);
    }

    const user = await userRepository.findByEmail(input.email, true);
    if (!user) {
      // Constant-time dummy bcrypt check prevents timing-based account enumeration
      await verifyPassword(input.password, null);
      throw new UnauthorizedError('Invalid email or password.');
    }

    const userId = String(user._id);
    if (user.disabledAt) {
      throw new ForbiddenError('This account has been disabled. Contact support for assistance.');
    }

    if (user.lockoutUntil && new Date(user.lockoutUntil).getTime() > Date.now()) {
      await loginHistoryRepository.recordAttempt(userId, {
        provider: 'credentials',
        status: 'locked',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        deviceLabel: parseDeviceLabel(meta.userAgent),
      });
      throw new RateLimitError(
        Math.ceil((new Date(user.lockoutUntil).getTime() - Date.now()) / 1000),
      );
    }

    const validPassword = await verifyPassword(input.password, user.passwordHash);
    if (!validPassword) {
      const failure = await userRepository.recordFailedLogin(
        userId,
        AUTH_CONFIG.LOGIN_MAX_ATTEMPTS,
        AUTH_CONFIG.LOGIN_LOCKOUT_MS,
      );
      await loginHistoryRepository.recordAttempt(userId, {
        provider: 'credentials',
        status: failure.locked ? 'locked' : 'failed',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        deviceLabel: parseDeviceLabel(meta.userAgent),
      });
      if (failure.locked) {
        throw new RateLimitError(Math.ceil(AUTH_CONFIG.LOGIN_LOCKOUT_MS / 1000));
      }
      throw new UnauthorizedError('Invalid email or password.');
    }

    const resolvedRole = resolveBootstrapRole(user.email, user.role);
    let activeUser = user;
    if (resolvedRole === 'admin' && user.role !== 'admin') {
      const promoted = await userRepository.updateRole(userId, 'admin');
      if (promoted) {
        activeUser = { ...promoted, passwordHash: user.passwordHash };
      }
    }

    const deviceLabel = parseDeviceLabel(meta.userAgent);
    const priorSuccessfulLogins = await loginHistoryRepository.findRecentSuccessful(userId, 20);
    const suspicious = isSuspiciousLoginFingerprint(
      { ipAddress: meta.ipAddress, deviceLabel },
      priorSuccessfulLogins,
    );

    await userRepository.resetLoginFailures(userId);
    await loginHistoryRepository.recordAttempt(userId, {
      provider: 'credentials',
      status: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      deviceLabel,
    });

    if (suspicious && activeUser.preferences?.emailAlerts !== false) {
      const ipMasked = meta.ipAddress.includes('.')
        ? meta.ipAddress.split('.').slice(0, 2).join('.') + '.*.*'
        : meta.ipAddress.slice(0, 10) + '...';
      const alertEmail = buildSuspiciousLoginAlertTemplate({
        userName: activeUser.name,
        deviceLabel,
        ipMasked,
        timestampLabel: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
        sessionsUrl: `${getAppBaseUrl()}${ROUTES.SETTINGS}?tab=security`,
      });
      await sendEmailSafely({
        to: activeUser.email,
        ...alertEmail,
      });
    }

    await auditService.record({
      userId,
      entity: 'auth',
      entityId: userId,
      entityLabel: suspicious ? 'Credentials sign-in (new device/network)' : 'Credentials sign-in',
      action: 'login',
      after: { provider: 'credentials', device: deviceLabel, suspicious },
      rawIp: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return issueSessionForUser(activeUser, input.rememberMe, meta);
  },

  async logout(rawRefreshToken: string | null): Promise<void> {
    if (!rawRefreshToken) return;
    await authTokenRepository.revokeByHash(hashToken(rawRefreshToken), 'refresh_session');
  },

  async refreshSession(
    rawRefreshToken: string | null,
    meta: RequestMeta,
  ): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedError('Refresh session missing.');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const consumed = await authTokenRepository.consumeToken(tokenHash, 'refresh_session');
    if (!consumed) {
      throw new UnauthorizedError('Session expired. Please sign in again.');
    }

    const user = await userRepository.findById(consumed.userId, true);
    if (!user || user.disabledAt || (user.tokenVersion ?? 0) !== (consumed.tokenVersion ?? 0)) {
      throw new UnauthorizedError('Session revoked. Please sign in again.');
    }

    await loginHistoryRepository.recordAttempt(String(user._id), {
      provider: 'refresh',
      status: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      deviceLabel: parseDeviceLabel(meta.userAgent),
    });

    return issueSessionForUser(user, consumed.rememberMe, meta);
  },

  async verifyEmail(input: VerifyEmailInput): Promise<{ verified: boolean }> {
    const tokenHash = hashToken(input.token);
    const consumed = await authTokenRepository.consumeToken(tokenHash, 'email_verify');
    if (!consumed) {
      // Treat already-consumed links as verified when the account is already confirmed
      // (e.g., email prefetchers, browser reloads, or clicking the link twice).
      const existing = await authTokenRepository.findByHashAndType(tokenHash, 'email_verify');
      if (existing && existing.usedAt) {
        const user = await userRepository.findById(existing.userId);
        if (user?.emailVerified) {
          return { verified: true };
        }
      }
      throw new ValidationError('This verification link is invalid or has expired.');
    }

    const user = await userRepository.markEmailVerified(consumed.userId);
    if (!user) {
      throw new NotFoundError('Account');
    }

    const welcomeEmail = buildWelcomeEmailTemplate({
      userName: user.name,
      dashboardUrl: `${getAppBaseUrl()}${ROUTES.DASHBOARD}`,
    });
    await sendEmailSafely({
      to: user.email,
      ...welcomeEmail,
    });

    return { verified: true };
  },

  async resendVerification(input: ResendVerificationInput): Promise<{ sent: boolean }> {
    const user = await userRepository.findByEmail(input.email);
    // Always return generic success to avoid disclosing account existence
    if (user && !user.emailVerified) {
      await issueAndSendVerificationEmail(user);
    }
    return { sent: true };
  },

  async forgotPassword(input: ForgotPasswordInput): Promise<{ sent: boolean }> {
    const user = await userRepository.findByEmail(input.email);
    if (user) {
      const userId = String(user._id);
      await authTokenRepository.revokeAllForUser(userId, 'password_reset');

      const { rawToken, tokenHash } = generateSecureTokenPair(32);
      await authTokenRepository.createToken({
        userId,
        type: 'password_reset',
        tokenHash,
        expiresAt: new Date(Date.now() + AUTH_CONFIG.RESET_TOKEN_TTL_MS),
      });

      const resetUrl = `${getAppBaseUrl()}${ROUTES.RESET_PASSWORD}?token=${encodeURIComponent(rawToken)}`;
      const emailContent = buildPasswordResetEmailTemplate({
        userName: user.name,
        resetUrl,
        expiresMinutes: 30,
      });

      await sendEmailSafely({
        to: user.email,
        ...emailContent,
      });
    }
    // Generic response prevents user enumeration
    return { sent: true };
  },

  async validateResetToken(
    rawToken: string,
  ): Promise<{ valid: boolean; reason?: 'missing' | 'invalid' | 'expired' }> {
    const trimmed = rawToken.trim();
    if (!trimmed) {
      return { valid: false, reason: 'missing' };
    }
    if (trimmed.length < 32 || trimmed.length > 256) {
      return { valid: false, reason: 'invalid' };
    }

    const tokenDoc = await authTokenRepository.findByHashAndType(
      hashToken(trimmed),
      'password_reset',
    );
    if (!tokenDoc || tokenDoc.usedAt) {
      return { valid: false, reason: 'invalid' };
    }
    if (new Date(tokenDoc.expiresAt).getTime() <= Date.now()) {
      return { valid: false, reason: 'expired' };
    }
    return { valid: true };
  },

  async resetPassword(input: ResetPasswordInput): Promise<{ reset: boolean }> {
    const consumed = await authTokenRepository.consumeToken(
      hashToken(input.token),
      'password_reset',
    );
    if (!consumed) {
      throw new ValidationError('This password reset link is invalid or has expired.');
    }

    const newHash = await hashPassword(input.password);
    const updated = await userRepository.updatePasswordAndBumpVersion(consumed.userId, newHash);
    if (!updated) {
      throw new NotFoundError('Account');
    }

    await authTokenRepository.revokeAllForUser(consumed.userId, 'refresh_session');
    return { reset: true };
  },

  async changePassword(
    userId: string,
    input: ChangePasswordInput,
    meta: RequestMeta,
  ): Promise<AuthSessionResult> {
    const user = await userRepository.findById(userId, true);
    if (!user) {
      throw new NotFoundError('Account');
    }

    if (user.passwordHash) {
      const matches = await verifyPassword(input.currentPassword, user.passwordHash);
      if (!matches) {
        throw new ValidationError('Current password is incorrect.');
      }
    }

    const nextHash = await hashPassword(input.newPassword);
    const updated = await userRepository.updatePasswordAndBumpVersion(userId, nextHash);
    if (!updated) {
      throw new NotFoundError('Account');
    }

    await authTokenRepository.revokeAllForUser(userId, 'refresh_session');
    return issueSessionForUser({ ...updated, passwordHash: nextHash }, false, meta);
  },

  async signInWithGoogle(
    profile: GoogleUserProfile,
    meta: RequestMeta,
  ): Promise<AuthSessionResult> {
    let user = await userRepository.findByGoogleId(profile.googleId);

    if (!user) {
      const existingByEmail = await userRepository.findByEmail(profile.email, true);
      if (existingByEmail) {
        if (existingByEmail.disabledAt) {
          throw new ForbiddenError(
            'This account has been disabled. Contact support for assistance.',
          );
        }
        user = await userRepository.linkGoogleAccount(
          String(existingByEmail._id),
          profile.googleId,
          profile.avatar,
        );
      } else {
        const flags = await getEffectiveFeatureFlags();
        const bootstrapRole = resolveBootstrapRole(profile.email);
        if (!flags.signupsOpen && bootstrapRole !== 'admin') {
          throw new ForbiddenError('New account registrations are currently paused.');
        }

        user = await createAndSeedUser({
          name: profile.name,
          email: profile.email,
          passwordHash: null,
          role: bootstrapRole,
          emailVerified: profile.emailVerified ? new Date() : null,
          avatar: profile.avatar,
          googleId: profile.googleId,
          currency: DEFAULT_CURRENCY,
          timezone: APP_CONFIG.DEFAULT_TIMEZONE,
        });

        const welcomeEmail = buildWelcomeEmailTemplate({
          userName: user.name,
          dashboardUrl: `${getAppBaseUrl()}${ROUTES.DASHBOARD}`,
        });
        await sendEmailSafely({
          to: user.email,
          ...welcomeEmail,
        });
      }
    }

    if (!user) {
      throw new UnauthorizedError('Unable to complete Google sign-in.');
    }

    if (user.disabledAt) {
      throw new ForbiddenError('This account has been disabled. Contact support for assistance.');
    }

    const resolvedRole = resolveBootstrapRole(user.email, user.role);
    if (resolvedRole === 'admin' && user.role !== 'admin') {
      const promoted = await userRepository.updateRole(String(user._id), 'admin');
      if (promoted) {
        user = promoted;
      }
    }

    await loginHistoryRepository.recordAttempt(String(user._id), {
      provider: 'google',
      status: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      deviceLabel: parseDeviceLabel(meta.userAgent),
    });

    return issueSessionForUser(user, true, meta);
  },

  async getCurrentUser(userId: string): Promise<AuthUserProfile> {
    const user = await userRepository.findById(userId, true);
    if (!user) {
      throw new NotFoundError('Account');
    }
    return toPublicProfile(user);
  },

  async getLoginHistory(
    userId: string,
    query: LoginHistoryQuery,
  ): Promise<{ items: LoginHistoryEntry[]; pagination: PaginationMeta }> {
    const result = await loginHistoryRepository.findPaginated(userId, {
      page: query.page,
      limit: query.limit,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });

    return {
      items: result.items.map(toLoginHistoryEntry),
      pagination: result.pagination,
    };
  },
};
