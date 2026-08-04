import { z } from 'zod';
import { SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import { EMAIL_DIGEST_MODES } from '@/constants/notifications';
import {
  ACCENT_COLORS,
  AI_PROVIDER_PREFERENCES,
  DATE_FORMATS,
  FIRST_DAYS_OF_WEEK,
  NUMBER_FORMATS,
  REDUCED_MOTION_MODES,
  SETTINGS_LIMITS,
  SUPPORTED_LANGUAGE_CODES,
  THEME_MODES,
  UI_DENSITIES,
} from '@/constants/settings';
import { emailSchema, nameSchema } from '@/modules/auth/schema';

const timeHHmmSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM 24-hour format');

export const notificationChannelToggleSchema = z.object({
  inApp: z.boolean(),
  email: z.boolean(),
  push: z.boolean(),
});

export const notificationMatrixSchema = z.object({
  budgetAlerts: notificationChannelToggleSchema,
  billReminders: notificationChannelToggleSchema,
  loanDue: notificationChannelToggleSchema,
  investmentAlerts: notificationChannelToggleSchema,
  weeklyReport: notificationChannelToggleSchema,
  aiInsights: notificationChannelToggleSchema,
});

export const quietHoursSchema = z.object({
  enabled: z.boolean(),
  start: timeHHmmSchema,
  end: timeHHmmSchema,
});

export const paymentMethodItemSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_-]+$/, 'Payment method ID must use lowercase letters, numbers, or dashes'),
  label: z.string().trim().min(1, 'Label is required').max(40, 'Label is too long'),
  enabled: z.boolean(),
  isDefault: z.boolean().default(false),
});

export const phoneSchema = z
  .string()
  .trim()
  .max(24, 'Phone number is too long')
  .regex(/^[+\d\s()-]*$/, 'Phone number contains invalid characters')
  .transform((v) => (v.length > 0 ? v : null));

export const updateSettingsSchema = z.object({
  profile: z
    .object({
      name: nameSchema.optional(),
      phone: phoneSchema.nullable().optional(),
    })
    .optional(),
  preferences: z
    .object({
      currency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
      numberFormat: z.enum(NUMBER_FORMATS).optional(),
      dateFormat: z.enum(DATE_FORMATS).optional(),
      firstDayOfWeek: z.enum(FIRST_DAYS_OF_WEEK).optional(),
      monthStartDay: z.number().int().min(1).max(28).optional(),
      timezone: z.string().trim().min(2).max(64).optional(),
      language: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
      defaultAccountId: z.string().trim().max(64).nullable().optional(),
    })
    .optional(),
  appearance: z
    .object({
      theme: z.enum(THEME_MODES).optional(),
      accentColor: z.enum(ACCENT_COLORS).optional(),
      reducedMotion: z.enum(REDUCED_MOTION_MODES).optional(),
      density: z.enum(UI_DENSITIES).optional(),
    })
    .optional(),
  notifications: z
    .object({
      channels: notificationMatrixSchema.partial().optional(),
      quietHours: quietHoursSchema.partial().optional(),
      emailDigestMode: z.enum(EMAIL_DIGEST_MODES).optional(),
    })
    .optional(),
  ai: z
    .object({
      enabled: z.boolean().optional(),
      preferredProvider: z.enum(AI_PROVIDER_PREFERENCES).optional(),
    })
    .optional(),
  lists: z
    .object({
      paymentMethods: z
        .array(paymentMethodItemSchema)
        .min(1, 'Keep at least one payment method')
        .max(SETTINGS_LIMITS.MAX_PAYMENT_METHODS)
        .optional(),
    })
    .optional(),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

export const setAvatarFromMediaSchema = z.object({
  mediaId: z.string().trim().min(1, 'Media ID is required').max(120),
});
export type SetAvatarFromMediaInput = z.infer<typeof setAvatarFromMediaSchema>;

export const emailChangeRequestSchema = z.object({
  newEmail: emailSchema,
  currentPassword: z.string().max(128).optional(),
});

export type EmailChangeRequestInput = z.infer<typeof emailChangeRequestSchema>;

export const emailChangeConfirmSchema = z.object({
  token: z.string().trim().min(6, 'Verification code/token is required').max(256),
});

export type EmailChangeConfirmInput = z.infer<typeof emailChangeConfirmSchema>;

export const totpVerifySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app'),
});

export type TotpVerifyInput = z.infer<typeof totpVerifySchema>;

export const twoFactorChallengeSchema = z.object({
  code: z.string().trim().min(6, 'Enter your verification code').max(32),
  mode: z.enum(['totp', 'backup']).default('totp'),
  trustDevice: z.boolean().default(false),
});

export type TwoFactorChallengeInput = z.infer<typeof twoFactorChallengeSchema>;

export const totpDisableSchema = z.object({
  code: z.string().trim().min(6, 'Enter a 6-digit TOTP code or backup code').max(32),
  currentPassword: z.string().max(128).optional(),
});

export type TotpDisableInput = z.infer<typeof totpDisableSchema>;

export const pushSubscribeSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url('Valid push endpoint URL required')
    .refine((val) => val.startsWith('https://'), 'Push endpoint must use HTTPS'),
  keys: z.object({
    p256dh: z.string().trim().min(16).max(512),
    auth: z.string().trim().min(8).max(256),
  }),
  deviceLabel: z.string().trim().min(1).max(80).optional(),
});

export type PushSubscribeInput = z.infer<typeof pushSubscribeSchema>;

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().trim().url(),
});

export type PushUnsubscribeInput = z.infer<typeof pushUnsubscribeSchema>;

export const deleteAllDataSchema = z.object({
  confirmationPhrase: z.literal('DELETE ALL DATA', {
    message: 'Type DELETE ALL DATA to confirm',
  }),
  currentPassword: z.string().max(128).optional(),
});

export type DeleteAllDataInput = z.infer<typeof deleteAllDataSchema>;

export const deleteAccountRequestSchema = z.object({
  currentPassword: z.string().max(128).optional(),
  emailConfirmation: emailSchema,
});

export type DeleteAccountRequestInput = z.infer<typeof deleteAccountRequestSchema>;

export const deleteAccountConfirmSchema = z.object({
  token: z.string().trim().min(6, 'Email confirmation code is required').max(256),
  currentPassword: z.string().max(128).optional(),
});

export type DeleteAccountConfirmInput = z.infer<typeof deleteAccountConfirmSchema>;

export interface UserSettingsDTO {
  profile: {
    id: string;
    name: string;
    email: string;
    emailVerified: string | null;
    pendingEmail: string | null;
    avatar: string | null;
    phone: string | null;
    hasPassword: boolean;
  };
  preferences: {
    currency: (typeof SUPPORTED_CURRENCY_CODES)[number];
    numberFormat: (typeof NUMBER_FORMATS)[number];
    dateFormat: (typeof DATE_FORMATS)[number];
    firstDayOfWeek: (typeof FIRST_DAYS_OF_WEEK)[number];
    monthStartDay: number;
    timezone: string;
    language: (typeof SUPPORTED_LANGUAGE_CODES)[number];
    defaultAccountId: string | null;
  };
  appearance: {
    theme: (typeof THEME_MODES)[number];
    accentColor: (typeof ACCENT_COLORS)[number];
    reducedMotion: (typeof REDUCED_MOTION_MODES)[number];
    density: (typeof UI_DENSITIES)[number];
  };
  notifications: {
    channels: z.infer<typeof notificationMatrixSchema>;
    quietHours: z.infer<typeof quietHoursSchema>;
    emailDigestMode: (typeof EMAIL_DIGEST_MODES)[number];
    webPushConfigured: boolean;
    vapidPublicKey: string | null;
  };
  ai: {
    enabled: boolean;
    preferredProvider: (typeof AI_PROVIDER_PREFERENCES)[number];
    monthlyUsed: number;
    monthlyLimit: number;
    configuredProviders: string[];
  };
  security: {
    twoFactorEnabled: boolean;
    twoFactorEnabledAt: string | null;
    backupCodesRemaining: number;
    pendingAccountDeletion: boolean;
  };
  lists: {
    paymentMethods: z.infer<typeof paymentMethodItemSchema>[];
    counts: {
      categories: number;
      tags: number;
      accounts: number;
    };
  };
  updatedAt: string;
}

export interface ActiveSessionDTO {
  id: string;
  deviceLabel: string;
  ipAddress: string;
  createdAt: string;
  expiresAt: string;
  rememberMe: boolean;
  isCurrent: boolean;
}

export interface PushSubscriptionDTO {
  id: string;
  endpoint: string;
  deviceLabel: string;
  createdAt: string;
  lastNotifiedAt: string | null;
}

export interface TotpSetupDTO {
  secret: string;
  otpAuthUrl: string;
  qrCodeDataUrl: string;
}
