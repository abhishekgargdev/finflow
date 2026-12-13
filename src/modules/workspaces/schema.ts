import { z } from 'zod';
import { SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import {
  WEEK_START_DAYS,
  WORKSPACE_DEFAULTS,
  WORKSPACE_MEMBER_STATUSES,
  WORKSPACE_ROLES,
} from '@/constants/tenancy';

export const workspaceRoleSchema = z.enum(WORKSPACE_ROLES);
export const workspaceMemberStatusSchema = z.enum(WORKSPACE_MEMBER_STATUSES);
export const weekStartDaySchema = z.enum(WEEK_START_DAYS);

export const updateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    baseCurrency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
    timezone: z.string().trim().min(2).max(64).optional(),
    monthStartDay: z.number().int().min(1).max(28).optional(),
    weekStartsOn: weekStartDaySchema.optional(),
    financialYearStartMonth: z.number().int().min(1).max(12).optional(),
    expectedVersion: z.number().int().min(1),
  })
  .strict();

export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;

export const workspaceDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  ownerId: z.string(),
  baseCurrency: z.enum(SUPPORTED_CURRENCY_CODES),
  timezone: z.string(),
  monthStartDay: z.number().int().min(1).max(28),
  weekStartsOn: weekStartDaySchema,
  financialYearStartMonth: z.number().int().min(1).max(12),
  role: workspaceRoleSchema,
  version: z.number().int().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type WorkspaceDto = z.infer<typeof workspaceDtoSchema>;

export const workspaceCreateDefaultsSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  baseCurrency: z.enum(SUPPORTED_CURRENCY_CODES).default(WORKSPACE_DEFAULTS.BASE_CURRENCY),
  timezone: z.string().trim().min(2).max(64).default(WORKSPACE_DEFAULTS.TIMEZONE),
  monthStartDay: z.number().int().min(1).max(28).default(WORKSPACE_DEFAULTS.MONTH_START_DAY),
  weekStartsOn: weekStartDaySchema.default(WORKSPACE_DEFAULTS.WEEK_STARTS_ON),
  financialYearStartMonth: z
    .number()
    .int()
    .min(1)
    .max(12)
    .default(WORKSPACE_DEFAULTS.FINANCIAL_YEAR_START_MONTH),
});

export type WorkspaceCreateDefaults = z.infer<typeof workspaceCreateDefaultsSchema>;
