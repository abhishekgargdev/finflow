import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { getEnv } from '@/config/env';
import { APP_CONFIG } from '@/constants/app';
import { CACHE_KEYS } from '@/constants/cache';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import {
  DEFAULT_PAYMENT_METHOD_ITEMS,
  SETTINGS_LIMITS,
  type SupportedLanguageCode,
} from '@/constants/settings';
import { aiService } from '@/lib/ai/service';
import { decryptSecret, encryptSecret } from '@/lib/crypto';
import { renderEmailLayout, sendEmail } from '@/lib/email';
import {
  ConflictError,
  ExternalServiceError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@/lib/errors';
import { logger } from '@/lib/logger';
import { connectToDatabase } from '@/lib/mongoose';
import { bumpCacheVersion, cacheDelete } from '@/lib/redis';
import { AccountModel, BalanceAdjustmentModel, TransferModel } from '@/modules/accounts/model';
import { ConversationModel, GoalModel, InsightModel, MessageModel } from '@/modules/advisor/model';
import { AuthTokenModel, UserModel, type UserDocument } from '@/modules/auth/model';
import { hashToken, verifyPassword } from '@/modules/auth/password';
import { BillModel, BillPaymentModel } from '@/modules/bills/model';
import { CategoryModel, TagModel } from '@/modules/categories/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { ImportJobModel } from '@/modules/import-export/model';
import { IncomeModel } from '@/modules/income/model';
import {
  HoldingModel,
  InvestmentAlertModel,
  InvestmentTransactionModel,
  WatchlistModel,
} from '@/modules/investments/model';
import { LoanModel, LoanNotificationModel, LoanPaymentModel } from '@/modules/loans/model';
import { mediaService } from '@/modules/media/service';
import { AssetModel, LiabilityModel, NetWorthSnapshotModel } from '@/modules/networth/model';
import { NotificationModel } from '@/modules/notifications/model';
import { notificationService } from '@/modules/notifications/service';
import {
  ReportScheduleModel,
  ReportShareLinkModel,
  SavedReportModel,
} from '@/modules/reports/model';
import type { SessionUser } from '@/types/api';
import {
  PushSubscriptionModel,
  UserSettingsModel,
  type PushSubscriptionDocument,
  type UserSettingsDocument,
} from './model';
import { pushSubscriptionRepository, userSettingsRepository } from './repository';
import type {
  ActiveSessionDTO,
  DeleteAccountConfirmInput,
  DeleteAccountRequestInput,
  DeleteAllDataInput,
  EmailChangeConfirmInput,
  EmailChangeRequestInput,
  PushSubscribeInput,
  PushSubscriptionDTO,
  TotpDisableInput,
  TotpSetupDTO,
  TotpVerifyInput,
  TwoFactorChallengeInput,
  UpdateSettingsInput,
  UserSettingsDTO,
} from './schema';
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateTotpQrDataUrl,
  generateTotpSecret,
  verifyTotpCode,
} from './totp';
import { getPublicVapidKey, isWebPushConfigured, validatePushEndpointUrl } from './web-push';

function parseDeviceLabel(userAgent: string): string {
  const ua = userAgent || '';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
          ? 'Safari'
          : 'Web Browser';

  const os = /iPhone|iPad|iOS/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
      ? 'Android'
      : /Mac OS X|Macintosh/i.test(ua)
        ? 'macOS'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Desktop';

  return `${browser} on ${os}`;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function generateConfirmationCode(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function toPushSubscriptionDTO(doc: PushSubscriptionDocument): PushSubscriptionDTO {
  return {
    id: String(doc._id),
    endpoint: doc.endpoint,
    deviceLabel: doc.deviceLabel || parseDeviceLabel(doc.userAgent),
    createdAt: doc.createdAt.toISOString(),
    lastNotifiedAt: doc.lastNotifiedAt ? doc.lastNotifiedAt.toISOString() : null,
  };
}

function resolveLanguageCode(raw?: string): SupportedLanguageCode {
  if (raw === 'en-IN' || raw === 'en-US' || raw === 'en-GB' || raw === 'hi-IN') {
    return raw;
  }
  return 'en-IN';
}

class SettingsService {
  private async loadActiveUserWithPassword(userId: string): Promise<UserDocument> {
    const user = await UserModel.findOne({ _id: userId, deletedAt: null })
      .select('+passwordHash')
      .exec();
    if (!user) {
      throw new NotFoundError('User account');
    }
    return user;
  }

  private async verifyUserPasswordIfSet(
    user: UserDocument,
    currentPassword: string | undefined,
    actionDescription: string,
  ): Promise<void> {
    if (!user.passwordHash) return;
    if (!currentPassword || currentPassword.length === 0) {
      throw new ValidationError(`Enter your current password to ${actionDescription}.`);
    }
    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Current password is incorrect.');
    }
  }

  private async assembleSettingsDTO(
    user: UserDocument,
    settings: UserSettingsDocument,
  ): Promise<UserSettingsDTO> {
    const userId = String(user._id);
    const [categoriesCount, tagsCount, accountsCount, aiUsage] = await Promise.all([
      CategoryModel.countDocuments({ userId, deletedAt: null }).exec(),
      TagModel.countDocuments({ userId, deletedAt: null }).exec(),
      AccountModel.countDocuments({ userId, deletedAt: null }).exec(),
      aiService.getMonthlyUsage(userId),
    ]);

    const paymentMethods =
      settings.lists?.paymentMethods && settings.lists.paymentMethods.length > 0
        ? settings.lists.paymentMethods.map((item) => ({
            id: item.id,
            label: item.label,
            enabled: item.enabled,
            isDefault: item.isDefault,
          }))
        : DEFAULT_PAYMENT_METHOD_ITEMS.map((item) => ({ ...item }));

    const pendingEmailActive =
      Boolean(settings.pendingEmail) &&
      Boolean(settings.pendingEmailExpiresAt) &&
      (settings.pendingEmailExpiresAt as Date).getTime() > Date.now();

    const pendingDeleteActive =
      Boolean(settings.security?.deleteAccountTokenHash) &&
      Boolean(settings.security?.deleteAccountExpiresAt) &&
      (settings.security.deleteAccountExpiresAt as Date).getTime() > Date.now();

    return {
      profile: {
        id: userId,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified ? user.emailVerified.toISOString() : null,
        pendingEmail: pendingEmailActive ? settings.pendingEmail : null,
        avatar: user.avatar ?? null,
        phone: settings.phone ?? null,
        hasPassword: Boolean(user.passwordHash),
      },
      preferences: {
        currency: settings.preferences?.currency ?? user.currency ?? DEFAULT_CURRENCY,
        numberFormat: settings.preferences?.numberFormat ?? 'indian',
        dateFormat: settings.preferences?.dateFormat ?? 'DD MMM YYYY',
        firstDayOfWeek: settings.preferences?.firstDayOfWeek ?? 'monday',
        monthStartDay: settings.preferences?.monthStartDay ?? 1,
        timezone: settings.preferences?.timezone ?? user.timezone ?? APP_CONFIG.DEFAULT_TIMEZONE,
        language: resolveLanguageCode(settings.preferences?.language ?? user.locale),
        defaultAccountId: settings.preferences?.defaultAccountId ?? null,
      },
      appearance: {
        theme: settings.appearance?.theme ?? user.theme ?? 'dark',
        accentColor: settings.appearance?.accentColor ?? 'sky',
        reducedMotion: settings.appearance?.reducedMotion ?? 'system',
        density: settings.appearance?.density ?? 'comfortable',
      },
      notifications: {
        channels: {
          budgetAlerts: settings.notifications.channels.budgetAlerts,
          billReminders: settings.notifications.channels.billReminders,
          loanDue: settings.notifications.channels.loanDue,
          investmentAlerts: settings.notifications.channels.investmentAlerts,
          weeklyReport: settings.notifications.channels.weeklyReport,
          aiInsights: settings.notifications.channels.aiInsights,
        },
        quietHours: {
          enabled: settings.notifications.quietHours.enabled,
          start: settings.notifications.quietHours.start,
          end: settings.notifications.quietHours.end,
        },
        emailDigestMode: settings.notifications.emailDigestMode ?? 'instant',
        webPushConfigured: isWebPushConfigured(),
        vapidPublicKey: getPublicVapidKey(),
      },
      ai: {
        enabled: settings.ai?.enabled ?? user.preferences?.aiEnabled !== false,
        preferredProvider: settings.ai?.preferredProvider ?? 'auto',
        monthlyUsed: aiUsage.used,
        monthlyLimit: aiUsage.limit,
        configuredProviders: aiUsage.configuredProviders,
      },
      security: {
        twoFactorEnabled: Boolean(settings.security?.twoFactorEnabled),
        twoFactorEnabledAt: settings.security?.twoFactorEnabledAt
          ? settings.security.twoFactorEnabledAt.toISOString()
          : null,
        backupCodesRemaining: settings.security?.twoFactorBackupCodeHashes?.length ?? 0,
        pendingAccountDeletion: pendingDeleteActive,
      },
      lists: {
        paymentMethods,
        counts: {
          categories: categoriesCount,
          tags: tagsCount,
          accounts: accountsCount,
        },
      },
      updatedAt: settings.updatedAt.toISOString(),
    };
  }

  /**
   * Loads the authenticated user's complete settings document, creating sensible defaults on first visit.
   */
  async getSettings(userId: string): Promise<UserSettingsDTO> {
    await connectToDatabase();
    const user = await this.loadActiveUserWithPassword(userId);
    const settings = await userSettingsRepository.findOrCreateByUserId(userId, {
      currency: user.currency,
      timezone: user.timezone,
      theme: user.theme,
      aiEnabled: user.preferences?.aiEnabled !== false,
    });

    return this.assembleSettingsDTO(user, settings);
  }

  /**
   * Persists partial updates across profile, preferences, appearance, notifications, AI, and custom lists,
   * mirroring core fields back onto the User document for fast auth/AI lookups.
   */
  async updateSettings(userId: string, input: UpdateSettingsInput): Promise<UserSettingsDTO> {
    await connectToDatabase();
    const user = await this.loadActiveUserWithPassword(userId);
    await userSettingsRepository.findOrCreateByUserId(userId, {
      currency: user.currency,
      timezone: user.timezone,
      theme: user.theme,
      aiEnabled: user.preferences?.aiEnabled !== false,
    });

    const settingsSet: Record<string, unknown> = {};
    const userSet: Record<string, unknown> = {};

    if (input.profile) {
      if (input.profile.name !== undefined) {
        userSet.name = input.profile.name;
      }
      if (input.profile.phone !== undefined) {
        settingsSet.phone = input.profile.phone;
      }
    }

    if (input.preferences) {
      if (input.preferences.currency !== undefined) {
        settingsSet['preferences.currency'] = input.preferences.currency;
        userSet.currency = input.preferences.currency;
      }
      if (input.preferences.numberFormat !== undefined) {
        settingsSet['preferences.numberFormat'] = input.preferences.numberFormat;
      }
      if (input.preferences.dateFormat !== undefined) {
        settingsSet['preferences.dateFormat'] = input.preferences.dateFormat;
      }
      if (input.preferences.firstDayOfWeek !== undefined) {
        settingsSet['preferences.firstDayOfWeek'] = input.preferences.firstDayOfWeek;
      }
      if (input.preferences.monthStartDay !== undefined) {
        settingsSet['preferences.monthStartDay'] = input.preferences.monthStartDay;
      }
      if (input.preferences.timezone !== undefined) {
        settingsSet['preferences.timezone'] = input.preferences.timezone;
        userSet.timezone = input.preferences.timezone;
      }
      if (input.preferences.language !== undefined) {
        settingsSet['preferences.language'] = input.preferences.language;
        userSet.locale = input.preferences.language;
      }
      if (input.preferences.defaultAccountId !== undefined) {
        if (
          input.preferences.defaultAccountId === null ||
          input.preferences.defaultAccountId === ''
        ) {
          settingsSet['preferences.defaultAccountId'] = null;
        } else {
          if (!mongoose.Types.ObjectId.isValid(input.preferences.defaultAccountId)) {
            throw new ValidationError('Invalid default account selected.');
          }
          const ownsAccount = await AccountModel.exists({
            _id: input.preferences.defaultAccountId,
            userId,
            deletedAt: null,
          });
          if (!ownsAccount) {
            throw new NotFoundError('Account');
          }
          settingsSet['preferences.defaultAccountId'] = input.preferences.defaultAccountId;
        }
      }
    }

    if (input.appearance) {
      if (input.appearance.theme !== undefined) {
        settingsSet['appearance.theme'] = input.appearance.theme;
        userSet.theme = input.appearance.theme;
      }
      if (input.appearance.accentColor !== undefined) {
        settingsSet['appearance.accentColor'] = input.appearance.accentColor;
      }
      if (input.appearance.reducedMotion !== undefined) {
        settingsSet['appearance.reducedMotion'] = input.appearance.reducedMotion;
      }
      if (input.appearance.density !== undefined) {
        settingsSet['appearance.density'] = input.appearance.density;
      }
    }

    if (input.notifications) {
      if (input.notifications.channels) {
        for (const [key, channel] of Object.entries(input.notifications.channels)) {
          if (channel) {
            settingsSet[`notifications.channels.${key}`] = channel;
          }
        }
        if (input.notifications.channels.budgetAlerts) {
          userSet['preferences.emailAlerts'] = input.notifications.channels.budgetAlerts.email;
        }
        if (input.notifications.channels.weeklyReport) {
          userSet['preferences.weeklyDigest'] = input.notifications.channels.weeklyReport.email;
        }
      }
      if (input.notifications.quietHours) {
        if (input.notifications.quietHours.enabled !== undefined) {
          settingsSet['notifications.quietHours.enabled'] = input.notifications.quietHours.enabled;
        }
        if (input.notifications.quietHours.start !== undefined) {
          settingsSet['notifications.quietHours.start'] = input.notifications.quietHours.start;
        }
        if (input.notifications.quietHours.end !== undefined) {
          settingsSet['notifications.quietHours.end'] = input.notifications.quietHours.end;
        }
      }
      if (input.notifications.emailDigestMode !== undefined) {
        settingsSet['notifications.emailDigestMode'] = input.notifications.emailDigestMode;
      }
    }

    if (input.ai) {
      if (input.ai.enabled !== undefined) {
        settingsSet['ai.enabled'] = input.ai.enabled;
        userSet['preferences.aiEnabled'] = input.ai.enabled;
      }
      if (input.ai.preferredProvider !== undefined) {
        settingsSet['ai.preferredProvider'] = input.ai.preferredProvider;
      }
    }

    if (input.lists?.paymentMethods !== undefined) {
      const seenIds = new Set<string>();
      const deduped = input.lists.paymentMethods.filter((item) => {
        if (seenIds.has(item.id)) return false;
        seenIds.add(item.id);
        return true;
      });
      settingsSet['lists.paymentMethods'] = deduped;
    }

    const updatedSettings =
      Object.keys(settingsSet).length > 0
        ? await userSettingsRepository.updateFieldsByUserId(userId, settingsSet)
        : await userSettingsRepository.findOrCreateByUserId(userId);

    let updatedUser = user;
    if (Object.keys(userSet).length > 0) {
      const nextUser = await UserModel.findOneAndUpdate(
        { _id: userId, deletedAt: null },
        { $set: userSet },
        { new: true, runValidators: true },
      )
        .select('+passwordHash')
        .exec();
      if (nextUser) {
        updatedUser = nextUser;
      }
    }

    if (input.preferences?.currency || input.preferences?.monthStartDay) {
      await bumpCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId));
    }

    return this.assembleSettingsDTO(updatedUser, updatedSettings);
  }

  /**
   * Associates a pre-registered MediaService avatar asset with the user profile
   * and schedules deletion of any previous avatar asset.
   */
  async setAvatarFromMedia(
    userId: string,
    mediaId: string,
    workspaceId?: string,
  ): Promise<{ avatar: string; avatarMediaId: string }> {
    await connectToDatabase();
    const scope = { userId, workspaceId: workspaceId ?? userId };
    const asset = await mediaService.getAsset(scope, mediaId);
    if (asset.kind !== 'avatar') {
      throw new ValidationError('Selected media asset is not an avatar.');
    }

    const existingUser = await UserModel.findOne({ _id: userId, deletedAt: null })
      .select('avatarMediaId')
      .lean();
    const previousMediaId = existingUser?.avatarMediaId ?? null;

    await UserModel.updateOne(
      { _id: userId, deletedAt: null },
      { $set: { avatar: asset.deliveryUrl, avatarMediaId: asset.id } },
    ).exec();

    if (previousMediaId && previousMediaId !== asset.id) {
      await mediaService.delete(scope, previousMediaId).catch((error) => {
        logger.warn('Failed to delete replaced user avatar media', {
          userId,
          previousMediaId,
          error,
        });
      });
    }

    return { avatar: asset.deliveryUrl, avatarMediaId: asset.id };
  }

  /**
   * Validates & stores the user's avatar through the centralized MediaService.
   */
  async uploadAvatar(
    userId: string,
    file: { fileName: string; mimeType: string; bytes: Uint8Array },
    workspaceId?: string,
  ): Promise<{ avatar: string; avatarMediaId: string }> {
    await connectToDatabase();
    const scope = { userId, workspaceId: workspaceId ?? userId };
    const asset = await mediaService.uploadBuffer(scope, {
      kind: 'avatar',
      fileName: file.fileName,
      mimeType: file.mimeType,
      buffer: Buffer.from(file.bytes),
      linkedEntity: { entityType: 'user_profile', entityId: userId },
    });

    const existingUser = await UserModel.findOne({ _id: userId, deletedAt: null })
      .select('avatarMediaId')
      .lean();
    const previousMediaId = existingUser?.avatarMediaId ?? null;

    await UserModel.updateOne(
      { _id: userId, deletedAt: null },
      { $set: { avatar: asset.deliveryUrl, avatarMediaId: asset.id } },
    ).exec();

    if (previousMediaId && previousMediaId !== asset.id) {
      await mediaService.delete(scope, previousMediaId).catch((error) => {
        logger.warn('Failed to delete replaced user avatar media', {
          userId,
          previousMediaId,
          error,
        });
      });
    }

    return { avatar: asset.deliveryUrl, avatarMediaId: asset.id };
  }

  /**
   * Clears the user's profile avatar back to initials fallback and deletes stored media.
   */
  async removeAvatar(userId: string, workspaceId?: string): Promise<{ avatar: null }> {
    await connectToDatabase();
    const scope = { userId, workspaceId: workspaceId ?? userId };
    const existingUser = await UserModel.findOne({ _id: userId, deletedAt: null })
      .select('avatarMediaId')
      .lean();

    await UserModel.updateOne(
      { _id: userId, deletedAt: null },
      { $set: { avatar: null, avatarMediaId: null } },
    ).exec();

    if (existingUser?.avatarMediaId) {
      await mediaService.delete(scope, existingUser.avatarMediaId).catch((error) => {
        logger.warn('Failed to delete removed user avatar media', {
          userId,
          mediaId: existingUser.avatarMediaId,
          error,
        });
      });
    }

    return { avatar: null };
  }

  /**
   * Initiates an email-address change by sending a single-use verification code to the new address.
   */
  async requestEmailChange(
    userId: string,
    input: EmailChangeRequestInput,
  ): Promise<{ pendingEmail: string; emailSent: boolean; expiresAt: string }> {
    await connectToDatabase();
    const user = await this.loadActiveUserWithPassword(userId);
    await this.verifyUserPasswordIfSet(user, input.currentPassword, 'change your email');

    const normalizedNewEmail = input.newEmail.toLowerCase().trim();
    if (normalizedNewEmail === user.email.toLowerCase()) {
      throw new ValidationError('The new email matches your current email address.');
    }

    const existingOwner = await UserModel.findOne({
      email: normalizedNewEmail,
      deletedAt: null,
    })
      .select('_id')
      .lean();
    if (existingOwner) {
      throw new ConflictError('That email address is already registered to another account.');
    }

    const code = generateConfirmationCode();
    const tokenHash = hashToken(code);
    const expiresAt = new Date(Date.now() + SETTINGS_LIMITS.EMAIL_CHANGE_TOKEN_TTL_MS);

    await userSettingsRepository.updateFieldsByUserId(userId, {
      pendingEmail: normalizedNewEmail,
      pendingEmailTokenHash: tokenHash,
      pendingEmailExpiresAt: expiresAt,
    });

    const appUrl = getEnv().APP_URL.replace(/\/+$/, '');
    const rendered = renderEmailLayout({
      title: 'Verify Your New FinFlow Email',
      preheader: `Your FinFlow verification code is ${code}.`,
      heading: 'Confirm your new email address',
      bodyParagraphs: [
        `Hi ${user.name},`,
        `We received a request to change your FinFlow account email to ${normalizedNewEmail}.`,
        `Enter this verification code in Settings > Profile within 30 minutes: ${code}`,
        'If you did not request this change, ignore this email and consider updating your password.',
      ],
      ctaLabel: 'Open FinFlow Settings',
      ctaUrl: `${appUrl}/settings?tab=profile`,
    });

    let emailSent = false;
    try {
      await sendEmail({
        to: normalizedNewEmail,
        subject: `FinFlow verification code: ${code}`,
        html: rendered.html,
        text: rendered.text,
      });
      emailSent = true;
    } catch (error) {
      if (error instanceof ExternalServiceError) {
        logger.warn('SMTP unconfigured during email change request');
      } else {
        throw error;
      }
    }

    return {
      pendingEmail: normalizedNewEmail,
      emailSent,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Verifies the single-use email-change code and commits the new email address.
   */
  async confirmEmailChange(
    userId: string,
    input: EmailChangeConfirmInput,
  ): Promise<{ email: string; sessionUser: SessionUser }> {
    await connectToDatabase();
    const user = await this.loadActiveUserWithPassword(userId);
    const settings = await userSettingsRepository.findOrCreateByUserId(userId);

    if (
      !settings.pendingEmail ||
      !settings.pendingEmailTokenHash ||
      !settings.pendingEmailExpiresAt
    ) {
      throw new ValidationError('No pending email change request was found.');
    }

    if (settings.pendingEmailExpiresAt.getTime() < Date.now()) {
      await userSettingsRepository.updateFieldsByUserId(userId, {
        pendingEmail: null,
        pendingEmailTokenHash: null,
        pendingEmailExpiresAt: null,
      });
      throw new ValidationError('Verification code has expired. Request a new code.');
    }

    const incomingHash = hashToken(input.token.trim().toUpperCase());
    if (!timingSafeHexEqual(incomingHash, settings.pendingEmailTokenHash)) {
      throw new ValidationError('Invalid email verification code.');
    }

    const duplicate = await UserModel.findOne({
      email: settings.pendingEmail,
      _id: { $ne: user._id },
      deletedAt: null,
    })
      .select('_id')
      .lean();
    if (duplicate) {
      throw new ConflictError('That email address is already registered to another account.');
    }

    const nextEmail = settings.pendingEmail;
    await Promise.all([
      UserModel.updateOne(
        { _id: userId, deletedAt: null },
        { $set: { email: nextEmail, emailVerified: new Date() } },
      ).exec(),
      userSettingsRepository.updateFieldsByUserId(userId, {
        pendingEmail: null,
        pendingEmailTokenHash: null,
        pendingEmailExpiresAt: null,
      }),
    ]);

    return {
      email: nextEmail,
      sessionUser: {
        id: userId,
        email: nextEmail,
        name: user.name,
        role: user.role,
        currency: user.currency,
        timezone: user.timezone,
      },
    };
  }

  /**
   * Lists non-expired, unrevoked refresh-token sessions for the current user.
   */
  async listActiveSessions(
    userId: string,
    currentRefreshToken: string | null,
  ): Promise<ActiveSessionDTO[]> {
    await connectToDatabase();
    const currentHash = currentRefreshToken ? hashToken(currentRefreshToken) : null;
    const docs = await AuthTokenModel.find({
      userId,
      type: 'refresh_session',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();

    return docs.map((doc) => ({
      id: String(doc._id),
      deviceLabel: parseDeviceLabel(doc.userAgent),
      ipAddress: doc.ipAddress || 'Unknown',
      createdAt: doc.createdAt.toISOString(),
      expiresAt: doc.expiresAt.toISOString(),
      rememberMe: Boolean(doc.rememberMe),
      isCurrent: Boolean(currentHash && timingSafeHexEqual(doc.tokenHash, currentHash)),
    }));
  }

  /**
   * Revokes a single refresh session belonging to the current user.
   */
  async revokeSession(userId: string, sessionId: string): Promise<{ revoked: boolean }> {
    await connectToDatabase();
    if (!mongoose.Types.ObjectId.isValid(sessionId)) {
      throw new ValidationError('Invalid session identifier.');
    }

    const res = await AuthTokenModel.updateOne(
      { _id: sessionId, userId, type: 'refresh_session', usedAt: null },
      { $set: { usedAt: new Date() } },
    ).exec();

    if (res.matchedCount === 0) {
      throw new NotFoundError('Active session');
    }

    return { revoked: true };
  }

  /**
   * Revokes every active refresh session except the caller's current browser session.
   */
  async revokeOtherSessions(
    userId: string,
    currentRefreshToken: string | null,
  ): Promise<{ revokedCount: number }> {
    await connectToDatabase();
    const currentHash = currentRefreshToken ? hashToken(currentRefreshToken) : null;
    const filter: Record<string, unknown> = {
      userId,
      type: 'refresh_session',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    };
    if (currentHash) {
      filter.tokenHash = { $ne: currentHash };
    }

    const res = await AuthTokenModel.updateMany(filter, { $set: { usedAt: new Date() } }).exec();
    return { revokedCount: res.modifiedCount };
  }

  /**
   * Generates a pending TOTP secret + QR code data URL and stores the secret encrypted with AES-256-GCM.
   */
  async setupTotp(userId: string): Promise<TotpSetupDTO> {
    await connectToDatabase();
    const user = await this.loadActiveUserWithPassword(userId);
    const secret = generateTotpSecret();
    const encrypted = encryptSecret(secret);

    await userSettingsRepository.updateFieldsByUserId(userId, {
      'security.twoFactorPendingSecretEncrypted': encrypted,
    });

    const otpAuthUrl = buildOtpAuthUri(user.email, secret, APP_CONFIG.NAME);
    const qrCodeDataUrl = await generateTotpQrDataUrl(otpAuthUrl);

    return {
      secret,
      otpAuthUrl,
      qrCodeDataUrl,
    };
  }

  /**
   * Verifies the 6-digit authenticator code against the pending secret, activates 2FA,
   * and returns one-time backup recovery codes (shown only once).
   */
  async verifyAndEnableTotp(
    userId: string,
    input: TotpVerifyInput,
  ): Promise<{ twoFactorEnabled: boolean; enabledAt: string; backupCodes: string[] }> {
    await connectToDatabase();
    const settings = await userSettingsRepository.findOrCreateByUserId(userId);
    const pendingEncrypted = settings.security?.twoFactorPendingSecretEncrypted;
    if (!pendingEncrypted) {
      throw new ValidationError('Start 2FA setup first before verifying an authenticator code.');
    }

    const pendingSecret = decryptSecret(pendingEncrypted);
    if (!verifyTotpCode(pendingSecret, input.code)) {
      throw new ValidationError(
        'Invalid 6-digit authenticator code. Check your device clock and try again.',
      );
    }

    const { plainCodes, hashedCodes } = generateBackupCodes();
    const enabledAt = new Date();

    await userSettingsRepository.updateFieldsByUserId(userId, {
      'security.twoFactorEnabled': true,
      'security.twoFactorSecretEncrypted': pendingEncrypted,
      'security.twoFactorPendingSecretEncrypted': null,
      'security.twoFactorBackupCodeHashes': hashedCodes,
      'security.twoFactorEnabledAt': enabledAt,
    });

    return {
      twoFactorEnabled: true,
      enabledAt: enabledAt.toISOString(),
      backupCodes: plainCodes,
    };
  }

  /**
   * Verifies a 2FA challenge using an active/pending TOTP code or a single-use backup code.
   */
  async verifyTwoFactorChallenge(
    userId: string,
    input: TwoFactorChallengeInput,
  ): Promise<{ verified: boolean; method: 'totp' | 'backup'; backupCodesRemaining: number }> {
    await connectToDatabase();
    const settings = await userSettingsRepository.findOrCreateByUserId(userId);
    const activeEncrypted =
      settings.security?.twoFactorSecretEncrypted ??
      settings.security?.twoFactorPendingSecretEncrypted;

    if (!activeEncrypted) {
      throw new ValidationError('Two-factor authentication is not configured for this account.');
    }

    const normalized = input.code.trim().toUpperCase();

    if (input.mode === 'backup') {
      const backupHashes = settings.security?.twoFactorBackupCodeHashes ?? [];
      const candidateHash = hashToken(normalized);
      const matchIndex = backupHashes.findIndex((stored) =>
        timingSafeHexEqual(stored, candidateHash),
      );
      if (matchIndex === -1) {
        throw new ValidationError('Invalid or already used backup recovery code.');
      }

      const remainingHashes = backupHashes.filter((_, idx) => idx !== matchIndex);
      await userSettingsRepository.updateFieldsByUserId(userId, {
        'security.twoFactorBackupCodeHashes': remainingHashes,
      });

      return {
        verified: true,
        method: 'backup',
        backupCodesRemaining: remainingHashes.length,
      };
    }

    if (!/^\d{6}$/.test(normalized)) {
      throw new ValidationError('Enter the 6-digit code from your authenticator app.');
    }

    const secret = decryptSecret(activeEncrypted);
    if (!verifyTotpCode(secret, normalized)) {
      throw new ValidationError('Invalid or expired authenticator code. Please try again.');
    }

    return {
      verified: true,
      method: 'totp',
      backupCodesRemaining: settings.security?.twoFactorBackupCodeHashes?.length ?? 0,
    };
  }

  /**
   * Disables TOTP 2FA after validating the user's password (when set) and either a live TOTP code or a backup code.
   */
  async disableTotp(
    userId: string,
    input: TotpDisableInput,
  ): Promise<{ twoFactorEnabled: boolean }> {
    await connectToDatabase();
    const user = await this.loadActiveUserWithPassword(userId);
    await this.verifyUserPasswordIfSet(
      user,
      input.currentPassword,
      'disable two-factor authentication',
    );

    const settings = await userSettingsRepository.findOrCreateByUserId(userId);
    if (!settings.security?.twoFactorEnabled || !settings.security.twoFactorSecretEncrypted) {
      throw new ValidationError('Two-factor authentication is not currently enabled.');
    }

    const secret = decryptSecret(settings.security.twoFactorSecretEncrypted);
    const normalizedCode = input.code.trim().toUpperCase();
    const matchesTotp = verifyTotpCode(secret, normalizedCode);

    const backupHashes = settings.security.twoFactorBackupCodeHashes ?? [];
    const candidateBackupHash = hashToken(normalizedCode);
    const matchesBackup = backupHashes.some((stored) =>
      timingSafeHexEqual(stored, candidateBackupHash),
    );

    if (!matchesTotp && !matchesBackup) {
      throw new ValidationError('Invalid authenticator code or backup recovery code.');
    }

    await userSettingsRepository.updateFieldsByUserId(userId, {
      'security.twoFactorEnabled': false,
      'security.twoFactorSecretEncrypted': null,
      'security.twoFactorPendingSecretEncrypted': null,
      'security.twoFactorBackupCodeHashes': [],
      'security.twoFactorEnabledAt': null,
    });

    return { twoFactorEnabled: false };
  }

  async listPushSubscriptions(userId: string): Promise<PushSubscriptionDTO[]> {
    await connectToDatabase();
    const docs = await pushSubscriptionRepository.listActiveByUserId(userId);
    return docs.map(toPushSubscriptionDTO);
  }

  async subscribePush(
    userId: string,
    input: PushSubscribeInput,
    userAgent: string,
  ): Promise<PushSubscriptionDTO> {
    await connectToDatabase();
    const safeEndpoint = validatePushEndpointUrl(input.endpoint);
    const doc = await pushSubscriptionRepository.upsertSubscription(userId, {
      endpoint: safeEndpoint,
      keys: input.keys,
      userAgent,
      deviceLabel: input.deviceLabel || parseDeviceLabel(userAgent),
    });
    return toPushSubscriptionDTO(doc);
  }

  async unsubscribePush(userId: string, endpoint: string): Promise<{ removed: boolean }> {
    await connectToDatabase();
    const removed = await pushSubscriptionRepository.softDeleteByEndpoint(userId, endpoint);
    return { removed };
  }

  async sendTestPush(userId: string): Promise<{ sent: number; pruned: number }> {
    const result = await notificationService.sendTestNotification(userId);
    return { sent: result.sent, pruned: result.pruned };
  }

  /**
   * Soft-deletes all AI Advisor chat conversations and messages for the user.
   */
  async clearAiHistory(
    userId: string,
  ): Promise<{ deletedConversations: number; deletedMessages: number }> {
    await connectToDatabase();
    const now = new Date();
    const [convRes, msgRes] = await Promise.all([
      ConversationModel.updateMany(
        { userId, deletedAt: null },
        { $set: { deletedAt: now } },
      ).exec(),
      MessageModel.updateMany({ userId, deletedAt: null }, { $set: { deletedAt: now } }).exec(),
    ]);

    await cacheDelete(CACHE_KEYS.AI_INSIGHTS_LIST(userId));

    return {
      deletedConversations: convRes.modifiedCount,
      deletedMessages: msgRes.modifiedCount,
    };
  }

  private async softDeleteAllUserFinancialRecords(userId: string): Promise<number> {
    const now = new Date();
    const filter = { userId, deletedAt: null };
    const update = { $set: { deletedAt: now } };

    const results = await Promise.all([
      IncomeModel.updateMany(filter, update).exec(),
      ExpenseModel.updateMany(filter, update).exec(),
      BudgetModel.updateMany(filter, update).exec(),
      AccountModel.updateMany(filter, update).exec(),
      TransferModel.updateMany(filter, update).exec(),
      BalanceAdjustmentModel.updateMany(filter, update).exec(),
      LoanModel.updateMany(filter, update).exec(),
      LoanPaymentModel.updateMany(filter, update).exec(),
      LoanNotificationModel.updateMany(filter, update).exec(),
      HoldingModel.updateMany(filter, update).exec(),
      InvestmentTransactionModel.updateMany(filter, update).exec(),
      WatchlistModel.updateMany(filter, update).exec(),
      InvestmentAlertModel.updateMany(filter, update).exec(),
      ImportJobModel.updateMany(filter, update).exec(),
      ConversationModel.updateMany(filter, update).exec(),
      MessageModel.updateMany(filter, update).exec(),
      InsightModel.updateMany(filter, update).exec(),
      GoalModel.updateMany(filter, update).exec(),
      NotificationModel.updateMany(filter, update).exec(),
      BillModel.updateMany(filter, update).exec(),
      BillPaymentModel.updateMany(filter, update).exec(),
      SavedReportModel.updateMany(filter, update).exec(),
      ReportScheduleModel.updateMany(filter, update).exec(),
      ReportShareLinkModel.updateMany(filter, update).exec(),
      AssetModel.updateMany(filter, update).exec(),
      LiabilityModel.updateMany(filter, update).exec(),
      NetWorthSnapshotModel.updateMany(filter, update).exec(),
    ]);

    await Promise.all([
      bumpCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId)),
      cacheDelete(
        CACHE_KEYS.DASHBOARD_SUMMARY(userId),
        CACHE_KEYS.ACCOUNT_BALANCES(userId),
        CACHE_KEYS.LOANS_SUMMARY(userId),
        CACHE_KEYS.LOANS_PEOPLE(userId),
        CACHE_KEYS.INVESTMENTS_PORTFOLIO(userId),
        CACHE_KEYS.AI_INSIGHTS_LIST(userId),
        CACHE_KEYS.NOTIFICATIONS_UNREAD_COUNT(userId),
        CACHE_KEYS.BILLS_SUMMARY(userId),
      ),
    ]);

    return results.reduce((sum, item) => sum + item.modifiedCount, 0);
  }

  /**
   * Soft-deletes all financial records for the user while keeping their account intact.
   */
  async deleteAllFinancialData(
    userId: string,
    input: DeleteAllDataInput,
  ): Promise<{ deletedRecords: number }> {
    await connectToDatabase();
    const user = await this.loadActiveUserWithPassword(userId);
    await this.verifyUserPasswordIfSet(user, input.currentPassword, 'delete all workspace data');

    const deletedRecords = await this.softDeleteAllUserFinancialRecords(userId);
    await userSettingsRepository.updateFieldsByUserId(userId, {
      'preferences.defaultAccountId': null,
    });

    return { deletedRecords };
  }

  /**
   * Step 1 of account deletion: verifies password + email match and sends a single-use email confirmation code.
   */
  async requestAccountDeletion(
    userId: string,
    input: DeleteAccountRequestInput,
  ): Promise<{ emailSent: boolean; expiresAt: string }> {
    await connectToDatabase();
    const user = await this.loadActiveUserWithPassword(userId);
    await this.verifyUserPasswordIfSet(user, input.currentPassword, 'request account deletion');

    if (input.emailConfirmation.toLowerCase().trim() !== user.email.toLowerCase()) {
      throw new ValidationError('Email confirmation must match your account email address.');
    }

    const code = generateConfirmationCode();
    const tokenHash = hashToken(code);
    const expiresAt = new Date(Date.now() + SETTINGS_LIMITS.ACCOUNT_DELETE_TOKEN_TTL_MS);

    await userSettingsRepository.updateFieldsByUserId(userId, {
      'security.deleteAccountTokenHash': tokenHash,
      'security.deleteAccountExpiresAt': expiresAt,
    });

    const rendered = renderEmailLayout({
      title: 'Confirm FinFlow Account Deletion',
      preheader: `Account deletion confirmation code: ${code}.`,
      heading: 'Confirm permanent account deletion',
      bodyParagraphs: [
        `Hi ${user.name},`,
        'We received a request to delete your FinFlow account and revoke all active sessions.',
        `Enter this confirmation code in Settings > Security within 30 minutes to complete deletion: ${code}`,
        'If you did not request this, ignore this email and change your password immediately.',
      ],
    });

    let emailSent = false;
    try {
      await sendEmail({
        to: user.email,
        subject: `FinFlow account deletion code: ${code}`,
        html: rendered.html,
        text: rendered.text,
      });
      emailSent = true;
    } catch (error) {
      if (error instanceof ExternalServiceError) {
        logger.warn('SMTP unconfigured during account deletion confirmation');
      } else {
        throw error;
      }
    }

    return {
      emailSent,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Step 2 of account deletion: verifies password + single-use email code, disconnects integrations,
   * revokes all sessions, and soft-deletes the account & financial records.
   */
  async confirmAccountDeletion(
    userId: string,
    input: DeleteAccountConfirmInput,
  ): Promise<{ deleted: boolean }> {
    await connectToDatabase();
    const user = await this.loadActiveUserWithPassword(userId);
    await this.verifyUserPasswordIfSet(user, input.currentPassword, 'confirm account deletion');

    const settings = await userSettingsRepository.findOrCreateByUserId(userId);
    const storedHash = settings.security?.deleteAccountTokenHash;
    const expiresAt = settings.security?.deleteAccountExpiresAt;

    if (!storedHash || !expiresAt) {
      throw new ValidationError('Request an account deletion confirmation code first.');
    }

    if (expiresAt.getTime() < Date.now()) {
      await userSettingsRepository.updateFieldsByUserId(userId, {
        'security.deleteAccountTokenHash': null,
        'security.deleteAccountExpiresAt': null,
      });
      throw new ValidationError('Deletion confirmation code has expired. Request a new code.');
    }

    const incomingHash = hashToken(input.token.trim().toUpperCase());
    if (!timingSafeHexEqual(incomingHash, storedHash)) {
      throw new ValidationError('Invalid account deletion confirmation code.');
    }

    try {
      const { googleSheetsService } = await import('@/modules/google-sheets/service');
      await googleSheetsService.disconnect(userId);
    } catch {
      // Integration may not be connected
    }

    const now = new Date();
    await this.softDeleteAllUserFinancialRecords(userId);

    await Promise.all([
      AuthTokenModel.updateMany({ userId, usedAt: null }, { $set: { usedAt: now } }).exec(),
      PushSubscriptionModel.updateMany(
        { userId, deletedAt: null },
        { $set: { deletedAt: now } },
      ).exec(),
      UserSettingsModel.updateMany(
        { userId, deletedAt: null },
        { $set: { deletedAt: now } },
      ).exec(),
      UserModel.updateOne(
        { _id: userId, deletedAt: null },
        {
          $set: {
            deletedAt: now,
            email: `deleted+${now.getTime()}+${user.email}`,
            googleId: null,
          },
          $inc: { tokenVersion: 1 },
        },
      ).exec(),
    ]);

    return { deleted: true };
  }
}

export const settingsService = new SettingsService();
