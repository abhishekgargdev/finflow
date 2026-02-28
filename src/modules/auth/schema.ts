import { z } from 'zod';
import { SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email address is required')
  .email('Enter a valid email address')
  .max(254, 'Email address is too long')
  .transform((value) => value.toLowerCase());

export const nameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(60, 'Name must be at most 60 characters');

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one symbol');

export const signupSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    currency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
    timezone: z.string().trim().min(2).max(64).optional(),
    /** Honeypot field: hidden from human visitors; filled values reject bot signups. */
    website: z.string().max(200).optional(),
    /** Optional Cloudflare Turnstile verification token (enforced when TURNSTILE_SECRET_KEY is configured). */
    turnstileToken: z.string().max(2048).optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(128),
  rememberMe: z.boolean().default(false),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(32, 'Invalid or expired reset link').max(256),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'Passwords do not match',
    path: ['confirmNewPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from your current password',
    path: ['newPassword'],
  });

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(32, 'Invalid verification token').max(256),
});

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export const loginHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;
export type LoginHistoryQuery = z.infer<typeof loginHistoryQuerySchema>;

export interface DashboardLayoutPreferences {
  order: string[];
  hidden: string[];
}

export interface UserPreferences {
  compactAmounts: boolean;
  emailAlerts: boolean;
  weeklyDigest: boolean;
  aiEnabled?: boolean;
  dashboardLayout?: DashboardLayoutPreferences;
}

export interface UserOnboardingSummary {
  step: number;
  completedSteps: number[];
  completedAt: string | null;
  skippedAt: string | null;
  tourCompletedAt: string | null;
  tourDismissedAt: string | null;
  checklistDismissedAt: string | null;
}

export interface AuthUserProfile {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  emailVerified: string | null;
  avatar: string | null;
  currency: string;
  timezone: string;
  locale: string;
  theme: 'dark' | 'light' | 'system';
  preferences: UserPreferences;
  onboarding?: UserOnboardingSummary;
  hasPassword: boolean;
  createdAt: string;
}

export interface LoginHistoryEntry {
  id: string;
  provider: 'credentials' | 'google' | 'refresh';
  status: 'success' | 'failed' | 'locked';
  ipAddress: string;
  userAgent: string;
  deviceLabel: string;
  createdAt: string;
}
