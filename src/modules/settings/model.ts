import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { APP_CONFIG } from '@/constants/app';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import { EMAIL_DIGEST_MODES, type EmailDigestMode } from '@/constants/notifications';
import {
  ACCENT_COLORS,
  AI_PROVIDER_PREFERENCES,
  DATE_FORMATS,
  DEFAULT_PAYMENT_METHOD_ITEMS,
  FIRST_DAYS_OF_WEEK,
  NUMBER_FORMATS,
  REDUCED_MOTION_MODES,
  SUPPORTED_LANGUAGE_CODES,
  THEME_MODES,
  UI_DENSITIES,
  type AccentColorKey,
  type AiProviderPreference,
  type DateFormatStyle,
  type FirstDayOfWeek,
  type NumberFormatStyle,
  type PaymentMethodItem,
  type ReducedMotionMode,
  type SettingsThemeMode,
  type SupportedLanguageCode,
  type UiDensityMode,
} from '@/constants/settings';

export interface NotificationChannelConfig {
  inApp: boolean;
  email: boolean;
  push: boolean;
}

export interface UserSettingsDocument extends Document {
  userId: string;
  phone: string | null;
  pendingEmail: string | null;
  pendingEmailTokenHash: string | null;
  pendingEmailExpiresAt: Date | null;
  preferences: {
    currency: CurrencyCode;
    numberFormat: NumberFormatStyle;
    dateFormat: DateFormatStyle;
    firstDayOfWeek: FirstDayOfWeek;
    monthStartDay: number;
    timezone: string;
    language: SupportedLanguageCode;
    defaultAccountId: string | null;
  };
  appearance: {
    theme: SettingsThemeMode;
    accentColor: AccentColorKey;
    reducedMotion: ReducedMotionMode;
    density: UiDensityMode;
  };
  notifications: {
    channels: {
      budgetAlerts: NotificationChannelConfig;
      billReminders: NotificationChannelConfig;
      loanDue: NotificationChannelConfig;
      investmentAlerts: NotificationChannelConfig;
      weeklyReport: NotificationChannelConfig;
      aiInsights: NotificationChannelConfig;
    };
    quietHours: {
      enabled: boolean;
      start: string;
      end: string;
    };
    emailDigestMode: EmailDigestMode;
  };
  ai: {
    enabled: boolean;
    preferredProvider: AiProviderPreference;
  };
  security: {
    twoFactorEnabled: boolean;
    twoFactorSecretEncrypted: string | null;
    twoFactorPendingSecretEncrypted: string | null;
    twoFactorBackupCodeHashes: string[];
    twoFactorEnabledAt: Date | null;
    deleteAccountTokenHash: string | null;
    deleteAccountExpiresAt: Date | null;
  };
  lists: {
    paymentMethods: PaymentMethodItem[];
  };
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PushSubscriptionDocument extends Document {
  userId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent: string;
  deviceLabel: string;
  lastNotifiedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const channelSchema = new Schema<NotificationChannelConfig>(
  {
    inApp: { type: Boolean, default: true },
    email: { type: Boolean, default: true },
    push: { type: Boolean, default: false },
  },
  { _id: false },
);

const paymentMethodSchema = new Schema<PaymentMethodItem>(
  {
    id: { type: String, required: true, trim: true, maxlength: 40 },
    label: { type: String, required: true, trim: true, maxlength: 40 },
    enabled: { type: Boolean, default: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: false },
);

const userSettingsSchema = new Schema<UserSettingsDocument>(
  {
    userId: { type: String, required: true, index: true },
    phone: { type: String, default: null, trim: true, maxlength: 24 },
    pendingEmail: { type: String, default: null, lowercase: true, trim: true, maxlength: 254 },
    pendingEmailTokenHash: { type: String, default: null },
    pendingEmailExpiresAt: { type: Date, default: null },
    preferences: {
      currency: {
        type: String,
        enum: SUPPORTED_CURRENCY_CODES,
        default: DEFAULT_CURRENCY,
      },
      numberFormat: { type: String, enum: NUMBER_FORMATS, default: 'indian' },
      dateFormat: { type: String, enum: DATE_FORMATS, default: 'DD MMM YYYY' },
      firstDayOfWeek: { type: String, enum: FIRST_DAYS_OF_WEEK, default: 'monday' },
      monthStartDay: { type: Number, min: 1, max: 28, default: 1 },
      timezone: { type: String, default: APP_CONFIG.DEFAULT_TIMEZONE, maxlength: 64 },
      language: { type: String, enum: SUPPORTED_LANGUAGE_CODES, default: 'en-IN' },
      defaultAccountId: { type: String, default: null },
    },
    appearance: {
      theme: { type: String, enum: THEME_MODES, default: 'dark' },
      accentColor: { type: String, enum: ACCENT_COLORS, default: 'sky' },
      reducedMotion: { type: String, enum: REDUCED_MOTION_MODES, default: 'system' },
      density: { type: String, enum: UI_DENSITIES, default: 'comfortable' },
    },
    notifications: {
      channels: {
        budgetAlerts: {
          type: channelSchema,
          default: () => ({ inApp: true, email: true, push: false }),
        },
        billReminders: {
          type: channelSchema,
          default: () => ({ inApp: true, email: true, push: false }),
        },
        loanDue: {
          type: channelSchema,
          default: () => ({ inApp: true, email: true, push: false }),
        },
        investmentAlerts: {
          type: channelSchema,
          default: () => ({ inApp: true, email: true, push: false }),
        },
        weeklyReport: {
          type: channelSchema,
          default: () => ({ inApp: true, email: false, push: false }),
        },
        aiInsights: {
          type: channelSchema,
          default: () => ({ inApp: true, email: false, push: false }),
        },
      },
      quietHours: {
        enabled: { type: Boolean, default: false },
        start: { type: String, default: '22:00' },
        end: { type: String, default: '07:00' },
      },
      emailDigestMode: {
        type: String,
        enum: EMAIL_DIGEST_MODES,
        default: 'instant',
      },
    },
    ai: {
      enabled: { type: Boolean, default: true },
      preferredProvider: { type: String, enum: AI_PROVIDER_PREFERENCES, default: 'auto' },
    },
    security: {
      twoFactorEnabled: { type: Boolean, default: false },
      twoFactorSecretEncrypted: { type: String, default: null },
      twoFactorPendingSecretEncrypted: { type: String, default: null },
      twoFactorBackupCodeHashes: { type: [String], default: [] },
      twoFactorEnabledAt: { type: Date, default: null },
      deleteAccountTokenHash: { type: String, default: null },
      deleteAccountExpiresAt: { type: Date, default: null },
    },
    lists: {
      paymentMethods: {
        type: [paymentMethodSchema],
        default: () => DEFAULT_PAYMENT_METHOD_ITEMS.map((item) => ({ ...item })),
      },
    },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'user_settings',
  },
);

userSettingsSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } },
);

const pushSubscriptionSchema = new Schema<PushSubscriptionDocument>(
  {
    userId: { type: String, required: true, index: true },
    endpoint: { type: String, required: true, trim: true, maxlength: 2048 },
    keys: {
      p256dh: { type: String, required: true, trim: true, maxlength: 512 },
      auth: { type: String, required: true, trim: true, maxlength: 256 },
    },
    userAgent: { type: String, default: '', maxlength: 512 },
    deviceLabel: { type: String, default: 'Web Browser', trim: true, maxlength: 80 },
    lastNotifiedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'push_subscriptions',
  },
);

pushSubscriptionSchema.index(
  { userId: 1, endpoint: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } },
);

export const UserSettingsModel: Model<UserSettingsDocument> =
  (mongoose.models.UserSettings as Model<UserSettingsDocument> | undefined) ??
  mongoose.model<UserSettingsDocument>('UserSettings', userSettingsSchema);

export const PushSubscriptionModel: Model<PushSubscriptionDocument> =
  (mongoose.models.PushSubscription as Model<PushSubscriptionDocument> | undefined) ??
  mongoose.model<PushSubscriptionDocument>('PushSubscription', pushSubscriptionSchema);
