import mongoose, { Schema, type Model, type Types } from 'mongoose';
import { APP_CONFIG } from '@/constants/app';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import type { OnboardingBudgetStyle } from '@/constants/onboarding';
import type { UserPreferences } from '@/modules/auth/schema';

export interface UserOnboardingDocument {
  step: number;
  completedSteps: number[];
  completedAt: Date | null;
  skippedAt: Date | null;
  budgetStyle: OnboardingBudgetStyle | null;
  monthlyIncomeMinor: number | null;
  tourCompletedAt: Date | null;
  tourDismissedAt: Date | null;
  checklistDismissedAt: Date | null;
}

export interface UserDocument {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string | null;
  emailVerified: Date | null;
  avatar: string | null;
  avatarMediaId: string | null;
  googleId: string | null;
  role: 'user' | 'admin';
  currency: string;
  timezone: string;
  locale: string;
  theme: 'dark' | 'light' | 'system';
  preferences: UserPreferences;
  onboarding?: UserOnboardingDocument;
  failedLoginAttempts: number;
  lockoutUntil: Date | null;
  tokenVersion: number;
  disabledAt: Date | null;
  disabledReason: string | null;
  supportAccessExpiresAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type AuthTokenType = 'email_verify' | 'password_reset' | 'refresh_session';

export interface AuthTokenDocument {
  _id: Types.ObjectId;
  userId: string;
  type: AuthTokenType;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  rememberMe: boolean;
  tokenVersion: number;
  ipAddress: string;
  userAgent: string;
  createdAt: Date;
}

export interface LoginHistoryDocument {
  _id: Types.ObjectId;
  userId: string;
  provider: 'credentials' | 'google' | 'refresh';
  status: 'success' | 'failed' | 'locked';
  ipAddress: string;
  userAgent: string;
  deviceLabel: string;
  deletedAt: Date | null;
  createdAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, default: null, select: false },
    emailVerified: { type: Date, default: null },
    avatar: { type: String, default: null },
    avatarMediaId: { type: String, default: null },
    googleId: { type: String, default: null, sparse: true, unique: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    timezone: { type: String, default: APP_CONFIG.DEFAULT_TIMEZONE },
    locale: { type: String, default: APP_CONFIG.DEFAULT_LOCALE },
    theme: { type: String, enum: ['dark', 'light', 'system'], default: 'dark' },
    preferences: {
      compactAmounts: { type: Boolean, default: false },
      emailAlerts: { type: Boolean, default: true },
      weeklyDigest: { type: Boolean, default: false },
      aiEnabled: { type: Boolean, default: true },
      dashboardLayout: {
        order: { type: [String], default: undefined },
        hidden: { type: [String], default: undefined },
      },
    },
    onboarding: {
      step: { type: Number, default: 1, min: 1, max: 8 },
      completedSteps: { type: [Number], default: [] },
      completedAt: { type: Date, default: null },
      skippedAt: { type: Date, default: null },
      budgetStyle: {
        type: String,
        enum: ['50_30_20', 'zero_based', 'custom', null],
        default: null,
      },
      monthlyIncomeMinor: { type: Number, default: null },
      tourCompletedAt: { type: Date, default: null },
      tourDismissedAt: { type: Date, default: null },
      checklistDismissedAt: { type: Date, default: null },
    },
    failedLoginAttempts: { type: Number, default: 0 },
    lockoutUntil: { type: Date, default: null },
    tokenVersion: { type: Number, default: 0 },
    disabledAt: { type: Date, default: null, index: true },
    disabledReason: { type: String, default: null, maxlength: 240 },
    supportAccessExpiresAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null, index: true },
  },
  {
    timestamps: true,
    collection: 'users',
  },
);

userSchema.index({ email: 1, deletedAt: 1 });
userSchema.index({ deletedAt: 1, createdAt: -1 });

const authTokenSchema = new Schema<AuthTokenDocument>(
  {
    userId: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ['email_verify', 'password_reset', 'refresh_session'],
      required: true,
    },
    tokenHash: { type: String, required: true, unique: true, index: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    rememberMe: { type: Boolean, default: false },
    tokenVersion: { type: Number, default: 0 },
    ipAddress: { type: String, default: '127.0.0.1' },
    userAgent: { type: String, default: '' },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'auth_tokens',
  },
);

// Automatically expire stale token records in MongoDB
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authTokenSchema.index({ userId: 1, type: 1, usedAt: 1 });

const loginHistorySchema = new Schema<LoginHistoryDocument>(
  {
    userId: { type: String, required: true, index: true },
    provider: {
      type: String,
      enum: ['credentials', 'google', 'refresh'],
      required: true,
    },
    status: {
      type: String,
      enum: ['success', 'failed', 'locked'],
      required: true,
    },
    ipAddress: { type: String, required: true },
    userAgent: { type: String, default: '' },
    deviceLabel: { type: String, default: 'Web Browser' },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'login_history',
  },
);

loginHistorySchema.index({ userId: 1, createdAt: -1 });

export const UserModel: Model<UserDocument> =
  (mongoose.models.User as Model<UserDocument> | undefined) ??
  mongoose.model<UserDocument>('User', userSchema);

export const AuthTokenModel: Model<AuthTokenDocument> =
  (mongoose.models.AuthToken as Model<AuthTokenDocument> | undefined) ??
  mongoose.model<AuthTokenDocument>('AuthToken', authTokenSchema);

export const LoginHistoryModel: Model<LoginHistoryDocument> =
  (mongoose.models.LoginHistory as Model<LoginHistoryDocument> | undefined) ??
  mongoose.model<LoginHistoryDocument>('LoginHistory', loginHistorySchema);
