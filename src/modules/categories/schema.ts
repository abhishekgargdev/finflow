import { z } from 'zod';
import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICON_KEYS,
  CATEGORY_LIMITS,
  type CategoryIconKey,
  type CategoryTone,
  type CategoryType,
} from '@/constants/categories';

const objectIdRegex = /^[a-f0-9]{24}$/i;
const monthKeyRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

export const objectIdSchema = z
  .string()
  .trim()
  .regex(objectIdRegex, 'Must be a valid identifier');

export const categoryTypeSchema = z.enum(['income', 'expense']);
export const categoryIconSchema = z.enum(CATEGORY_ICON_KEYS);
export const categoryColorSchema = z.enum(CATEGORY_COLOR_KEYS);

const booleanQuerySchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(CATEGORY_LIMITS.MIN_NAME_LENGTH, `Name must be at least ${CATEGORY_LIMITS.MIN_NAME_LENGTH} characters`)
    .max(CATEGORY_LIMITS.MAX_NAME_LENGTH, `Name cannot exceed ${CATEGORY_LIMITS.MAX_NAME_LENGTH} characters`),
  type: categoryTypeSchema,
  icon: categoryIconSchema.default('folder'),
  color: categoryColorSchema.default('sky'),
  parentId: objectIdSchema.nullable().optional(),
  /** Monthly budget in integer minor units (e.g. paise). Null means unbudgeted. */
  budget: z
    .number({ error: 'Budget must be a whole minor-unit amount' })
    .int('Budget must be stored in whole minor units')
    .nonnegative('Budget cannot be negative')
    .max(100_000_000_000, 'Budget exceeds maximum supported limit')
    .nullable()
    .optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

export const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(CATEGORY_LIMITS.MIN_NAME_LENGTH)
      .max(CATEGORY_LIMITS.MAX_NAME_LENGTH)
      .optional(),
    icon: categoryIconSchema.optional(),
    color: categoryColorSchema.optional(),
    parentId: objectIdSchema.nullable().optional(),
    budget: z
      .number({ error: 'Budget must be a whole minor-unit amount' })
      .int('Budget must be stored in whole minor units')
      .nonnegative('Budget cannot be negative')
      .max(100_000_000_000)
      .nullable()
      .optional(),
    isArchived: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    restore: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listCategoriesQuerySchema = z.object({
  type: categoryTypeSchema.optional(),
  parentId: z.union([objectIdSchema, z.literal('root')]).optional(),
  includeArchived: booleanQuerySchema.optional().default(false),
  search: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  sortBy: z.enum(['sortOrder', 'name', 'createdAt', 'budget']).optional().default('sortOrder'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('asc'),
});

export const categoryTreeQuerySchema = z.object({
  type: categoryTypeSchema.optional(),
  includeArchived: booleanQuerySchema.optional().default(false),
  month: z
    .string()
    .trim()
    .regex(monthKeyRegex, 'Month must be in YYYY-MM format')
    .optional(),
});

export const mergeCategoriesSchema = z
  .object({
    sourceCategoryId: objectIdSchema,
    targetCategoryId: objectIdSchema,
  })
  .refine((data) => data.sourceCategoryId !== data.targetCategoryId, {
    message: 'Source and target categories must be different',
    path: ['targetCategoryId'],
  });

export const deleteCategoryQuerySchema = z.object({
  reassignToCategoryId: objectIdSchema.optional(),
  archiveOnly: booleanQuerySchema.optional().default(false),
});

export const createTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Tag name must be at least 2 characters')
    .max(32, 'Tag name cannot exceed 32 characters'),
  color: categoryColorSchema.default('sky'),
});

export const updateTagSchema = z
  .object({
    name: z.string().trim().min(2).max(32).optional(),
    color: categoryColorSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listTagsQuerySchema = z.object({
  search: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  sortBy: z.enum(['name', 'createdAt']).optional().default('name'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('asc'),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
export type CategoryTreeQuery = z.infer<typeof categoryTreeQuerySchema>;
export type MergeCategoriesInput = z.infer<typeof mergeCategoriesSchema>;
export type DeleteCategoryQuery = z.infer<typeof deleteCategoryQuerySchema>;

export type CreateTagInput = z.infer<typeof createTagSchema>;
export type UpdateTagInput = z.infer<typeof updateTagSchema>;
export type ListTagsQuery = z.infer<typeof listTagsQuerySchema>;

export type BudgetProgressStatus = 'normal' | 'warning' | 'exceeded' | 'unbudgeted';

export interface CategoryDTO {
  id: string;
  userId: string;
  name: string;
  type: CategoryType;
  icon: CategoryIconKey;
  color: CategoryTone;
  parentId: string | null;
  budget: number | null;
  isDefault: boolean;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryBudgetProgress {
  spentThisMonthMinor: number;
  directSpentMinor: number;
  budgetMinor: number | null;
  utilizationPercent: number;
  remainingMinor: number | null;
  overBudgetMinor: number;
  status: BudgetProgressStatus;
  transactionCount: number;
}

export interface CategoryTreeNode extends CategoryDTO {
  depth: 1 | 2;
  metrics: CategoryBudgetProgress;
  children: CategoryTreeNode[];
}

export interface CategoryTreeSummary {
  monthKey: string;
  totalCategories: number;
  rootCategories: number;
  subcategories: number;
  budgetedCategories: number;
  totalSpentMinor: number;
  totalBudgetMinor: number;
  warningCount: number;
  exceededCount: number;
}

export interface CategoryTreeResponse {
  monthKey: string;
  summary: CategoryTreeSummary;
  nodes: CategoryTreeNode[];
}

export interface MergeCategoryResult {
  sourceCategoryId: string;
  targetCategoryId: string;
  reassignedTransactions: number;
  reparentedSubcategories: number;
}

export interface DeleteCategoryResult {
  categoryId: string;
  action: 'deleted' | 'reassigned_and_deleted' | 'archived';
  reassignedTransactions: number;
  reparentedSubcategories: number;
}

export interface TagDTO {
  id: string;
  userId: string;
  name: string;
  color: CategoryTone;
  createdAt: string;
  updatedAt: string;
}
