import type { ClientSession } from 'mongoose';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type CategoryType,
} from '@/constants/categories';
import type { PaginatedResult } from '@/lib/base-repository';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { withTransaction } from '@/lib/mongoose';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import {
  buildCategoryTree,
  computeBudgetProgress,
  normalizeEntityName,
  resolveMonthWindowUtc,
  validateHierarchyPlacement,
} from '@/modules/categories/calculations';
import type { CategoryDocument, TagDocument } from '@/modules/categories/model';
import { categoryRepository, tagRepository } from '@/modules/categories/repository';
import type {
  CategoryDTO,
  CategoryTreeNode,
  CategoryTreeQuery,
  CategoryTreeResponse,
  CreateCategoryInput,
  CreateTagInput,
  DeleteCategoryQuery,
  DeleteCategoryResult,
  ListCategoriesQuery,
  ListTagsQuery,
  MergeCategoriesInput,
  MergeCategoryResult,
  TagDTO,
  UpdateCategoryInput,
  UpdateTagInput,
} from '@/modules/categories/schema';

function mapCategoryDto(doc: CategoryDocument): CategoryDTO {
  return {
    id: String(doc._id),
    userId: doc.userId,
    name: doc.name,
    type: doc.type,
    icon: doc.icon,
    color: doc.color,
    parentId: doc.parentId ?? null,
    budget: typeof doc.budget === 'number' ? doc.budget : null,
    isDefault: Boolean(doc.isDefault),
    isArchived: Boolean(doc.isArchived),
    sortOrder: doc.sortOrder ?? 0,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
  };
}

function mapTagDto(doc: TagDocument): TagDTO {
  return {
    id: String(doc._id),
    userId: doc.userId,
    name: doc.name,
    color: doc.color,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
  };
}

function isStandaloneReplicaSetError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: number }).code;
  const message = String((error as { message?: string }).message ?? '');
  return (
    code === 20 ||
    message.includes('Transaction numbers are only allowed on a replica set') ||
    message.includes('replica set member or mongos')
  );
}

/**
 * Executes work inside a MongoDB ACID transaction on replica sets, falling back cleanly
 * on standalone local MongoDB nodes so development environments never fail.
 */
async function runTransactional<T>(
  work: (session?: ClientSession) => Promise<T>,
): Promise<T> {
  try {
    return await withTransaction((session) => work(session));
  } catch (error) {
    if (isStandaloneReplicaSetError(error)) {
      logger.warn('MongoDB standalone instance detected; executing category mutation sequentially');
      return work(undefined);
    }
    throw error;
  }
}

async function invalidateCategoryCaches(userId: string): Promise<void> {
  const { monthKey } = resolveMonthWindowUtc();
  await cacheDelete(
    CACHE_KEYS.CATEGORY_TREE(userId, monthKey),
    CACHE_KEYS.DASHBOARD_SUMMARY(userId),
  );
}

/**
 * Idempotently seeds India-tailored default expense and income categories for a user.
 * Designed to be reused both by Auth signup onboarding and the manual seed endpoint.
 */
export async function seedDefaultCategoriesForUser(
  userId: string,
  session?: ClientSession,
): Promise<{ seededCount: number; skippedCount: number }> {
  const existingKeys = await categoryRepository.findExistingNormalizedKeys(userId, session);
  const definitions = [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES];

  const toInsert = definitions
    .filter((def) => {
      const normalized = normalizeEntityName(def.name);
      return !existingKeys.has(`${def.type}:${normalized}`);
    })
    .map((def) => ({
      userId,
      name: def.name,
      normalizedName: normalizeEntityName(def.name),
      type: def.type as CategoryType,
      icon: def.icon,
      color: def.tone,
      parentId: null,
      budget: null,
      isDefault: true,
      isArchived: false,
      sortOrder: def.sortOrder,
      deletedAt: null,
    }));

  const seededCount = await categoryRepository.insertManySeed(toInsert, session);
  await invalidateCategoryCaches(userId);

  return {
    seededCount,
    skippedCount: definitions.length - seededCount,
  };
}

export const categoriesService = {
  seedDefaults: seedDefaultCategoriesForUser,

  async listCategories(
    userId: string,
    query: ListCategoriesQuery,
  ): Promise<PaginatedResult<CategoryDTO>> {
    const filter: Record<string, unknown> = {};
    if (query.type) filter.type = query.type;
    if (!query.includeArchived) filter.isArchived = false;
    if (query.parentId === 'root') {
      filter.parentId = null;
    } else if (query.parentId) {
      filter.parentId = query.parentId;
    }

    const result = await categoryRepository.findPaginated(userId, {
      filter,
      search: query.search,
      searchFields: ['name'],
      page: query.page,
      limit: query.limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    return {
      items: result.items.map(mapCategoryDto),
      pagination: result.pagination,
    };
  },

  async getCategoryTree(
    userId: string,
    query: CategoryTreeQuery,
  ): Promise<CategoryTreeResponse> {
    const { monthKey, startUtc, endUtc } = resolveMonthWindowUtc(query.month);
    const cacheable = !query.type && !query.includeArchived;
    const cacheKey = CACHE_KEYS.CATEGORY_TREE(userId, monthKey);

    if (cacheable) {
      const cached = await cacheGet<CategoryTreeResponse>(cacheKey);
      if (cached) return cached;
    }

    const [docs, monthlyTotals] = await Promise.all([
      categoryRepository.findAllForTree(userId, {
        type: query.type,
        includeArchived: query.includeArchived,
      }),
      categoryRepository.aggregateMonthlySpend(userId, startUtc, endUtc),
    ]);

    const dtos = docs.map(mapCategoryDto);
    const tree = buildCategoryTree(dtos, monthlyTotals, monthKey);

    if (cacheable) {
      await cacheSet(cacheKey, tree, CACHE_TTL_SECONDS.CATEGORY_TREE);
    }

    return tree;
  },

  async getCategoryById(
    userId: string,
    categoryId: string,
    month?: string,
  ): Promise<CategoryTreeNode> {
    const doc = await categoryRepository.findById(userId, categoryId);
    if (!doc) {
      throw new NotFoundError('Category');
    }

    const { startUtc, endUtc } = resolveMonthWindowUtc(month);
    const [allForType, monthlyTotals] = await Promise.all([
      categoryRepository.findAllForTree(userId, { type: doc.type, includeArchived: true }),
      categoryRepository.aggregateMonthlySpend(userId, startUtc, endUtc),
    ]);

    const dto = mapCategoryDto(doc);
    const childDtos = allForType
      .filter((item) => item.parentId === dto.id)
      .map(mapCategoryDto);

    const childNodes: CategoryTreeNode[] = childDtos.map((child) => {
      const agg = monthlyTotals.get(child.id) ?? { spentMinor: 0, transactionCount: 0 };
      return {
        ...child,
        depth: 2,
        metrics: computeBudgetProgress(
          agg.spentMinor,
          child.budget,
          agg.spentMinor,
          agg.transactionCount,
        ),
        children: [],
      };
    });

    const directAgg = monthlyTotals.get(dto.id) ?? { spentMinor: 0, transactionCount: 0 };
    const totalSpent =
      directAgg.spentMinor +
      childNodes.reduce((sum, child) => sum + child.metrics.spentThisMonthMinor, 0);
    const totalTx =
      directAgg.transactionCount +
      childNodes.reduce((sum, child) => sum + child.metrics.transactionCount, 0);

    return {
      ...dto,
      depth: dto.parentId ? 2 : 1,
      metrics: computeBudgetProgress(totalSpent, dto.budget, directAgg.spentMinor, totalTx),
      children: childNodes,
    };
  },

  async createCategory(userId: string, input: CreateCategoryInput): Promise<CategoryDTO> {
    const normalizedName = normalizeEntityName(input.name);
    const duplicate = await categoryRepository.findByNormalizedName(
      userId,
      input.type,
      normalizedName,
    );
    if (duplicate) {
      throw new ConflictError(
        `A ${input.type} category named "${input.name.trim()}" already exists`,
      );
    }

    let parent: CategoryDocument | null = null;
    if (input.parentId) {
      parent = await categoryRepository.findById(userId, input.parentId);
      if (!parent) {
        throw new NotFoundError('Parent category');
      }
      const hierarchyCheck = validateHierarchyPlacement({
        categoryType: input.type,
        parent: {
          id: String(parent._id),
          type: parent.type,
          parentId: parent.parentId ?? null,
        },
        hasExistingChildren: false,
      });
      if (!hierarchyCheck.valid) {
        throw new ValidationError(hierarchyCheck.reason);
      }
    }

    const sortOrder =
      input.sortOrder ?? (await categoryRepository.getNextSortOrder(userId, input.type));

    const created = await categoryRepository.create(userId, {
      name: input.name.trim(),
      normalizedName,
      type: input.type,
      icon: input.icon,
      color: input.color,
      parentId: parent ? String(parent._id) : null,
      budget: input.budget ?? null,
      isDefault: false,
      isArchived: false,
      sortOrder,
    });

    await invalidateCategoryCaches(userId);
    return mapCategoryDto(created);
  },

  async updateCategory(
    userId: string,
    categoryId: string,
    input: UpdateCategoryInput,
  ): Promise<CategoryDTO> {
    if (input.restore) {
      const restored = await categoryRepository.restoreById(userId, categoryId);
      if (!restored) {
        throw new NotFoundError('Category');
      }
      await invalidateCategoryCaches(userId);
      return mapCategoryDto(restored);
    }

    const existing = await categoryRepository.findById(userId, categoryId);
    if (!existing) {
      throw new NotFoundError('Category');
    }

    const updateSet: Record<string, unknown> = {};

    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      const normalizedName = normalizeEntityName(trimmed);
      if (normalizedName !== existing.normalizedName) {
        const duplicate = await categoryRepository.findByNormalizedName(
          userId,
          existing.type,
          normalizedName,
          categoryId,
        );
        if (duplicate) {
          throw new ConflictError(
            `A ${existing.type} category named "${trimmed}" already exists`,
          );
        }
      }
      updateSet.name = trimmed;
      updateSet.normalizedName = normalizedName;
    }

    if (input.parentId !== undefined) {
      if (input.parentId === null) {
        updateSet.parentId = null;
      } else {
        const [parent, childCount] = await Promise.all([
          categoryRepository.findById(userId, input.parentId),
          categoryRepository.countChildren(userId, categoryId),
        ]);
        if (!parent) {
          throw new NotFoundError('Parent category');
        }
        const check = validateHierarchyPlacement({
          categoryId,
          categoryType: existing.type,
          parent: {
            id: String(parent._id),
            type: parent.type,
            parentId: parent.parentId ?? null,
          },
          hasExistingChildren: childCount > 0,
        });
        if (!check.valid) {
          throw new ValidationError(check.reason);
        }
        updateSet.parentId = String(parent._id);
      }
    }

    if (input.icon !== undefined) updateSet.icon = input.icon;
    if (input.color !== undefined) updateSet.color = input.color;
    if (input.budget !== undefined) updateSet.budget = input.budget;
    if (input.isArchived !== undefined) updateSet.isArchived = input.isArchived;
    if (input.sortOrder !== undefined) updateSet.sortOrder = input.sortOrder;

    const updated = await categoryRepository.updateById(userId, categoryId, {
      $set: updateSet,
    });
    if (!updated) {
      throw new NotFoundError('Category');
    }

    await invalidateCategoryCaches(userId);
    return mapCategoryDto(updated);
  },

  /**
   * Atomically merges sourceCategory into targetCategory inside a MongoDB transaction,
   * re-assigning all linked transactions and safely reparenting any subcategories.
   */
  async mergeCategories(
    userId: string,
    input: MergeCategoriesInput,
  ): Promise<MergeCategoryResult> {
    const result = await runTransactional(async (session) => {
      const [source, target] = await Promise.all([
        categoryRepository.findById(userId, input.sourceCategoryId, { session }),
        categoryRepository.findById(userId, input.targetCategoryId, { session }),
      ]);

      if (!source) throw new NotFoundError('Source category');
      if (!target) throw new NotFoundError('Target category');

      if (source.type !== target.type) {
        throw new ValidationError('Cannot merge categories of different types (income vs expense)');
      }

      if (target.parentId === String(source._id)) {
        throw new ValidationError('Cannot merge a parent category directly into its own subcategory');
      }

      const childCount = await categoryRepository.countChildren(
        userId,
        String(source._id),
        session,
      );
      if (childCount > 0 && target.parentId !== null) {
        throw new ValidationError(
          'Target must be a top-level category when the source category has subcategories',
        );
      }

      const reparentedSubcategories =
        childCount > 0
          ? await categoryRepository.reparentChildren(
              userId,
              String(source._id),
              String(target._id),
              session,
            )
          : 0;

      const reassignedTransactions = await categoryRepository.reassignTransactions(
        userId,
        String(source._id),
        String(target._id),
        session,
      );

      await categoryRepository.softDeleteById(userId, String(source._id), session);

      return {
        sourceCategoryId: String(source._id),
        targetCategoryId: String(target._id),
        reassignedTransactions,
        reparentedSubcategories,
      };
    });

    await invalidateCategoryCaches(userId);
    return result;
  },

  /**
   * Safe delete: enforces reassignment or archiving whenever transactions or subcategories exist.
   */
  async deleteCategory(
    userId: string,
    categoryId: string,
    options: DeleteCategoryQuery,
  ): Promise<DeleteCategoryResult> {
    const existing = await categoryRepository.findById(userId, categoryId);
    if (!existing) {
      throw new NotFoundError('Category');
    }

    if (options.archiveOnly) {
      await categoryRepository.updateById(userId, categoryId, {
        $set: { isArchived: true },
      });
      await invalidateCategoryCaches(userId);
      return {
        categoryId,
        action: 'archived',
        reassignedTransactions: 0,
        reparentedSubcategories: 0,
      };
    }

    if (options.reassignToCategoryId) {
      if (options.reassignToCategoryId === categoryId) {
        throw new ValidationError('Replacement category must be different from the deleted category');
      }
      const merged = await this.mergeCategories(userId, {
        sourceCategoryId: categoryId,
        targetCategoryId: options.reassignToCategoryId,
      });
      return {
        categoryId,
        action: 'reassigned_and_deleted',
        reassignedTransactions: merged.reassignedTransactions,
        reparentedSubcategories: merged.reparentedSubcategories,
      };
    }

    const [transactionCount, childCount] = await Promise.all([
      categoryRepository.countTransactionsForCategory(userId, categoryId),
      categoryRepository.countChildren(userId, categoryId),
    ]);

    if (transactionCount > 0 || childCount > 0) {
      throw new ConflictError(
        'This category is currently in use. Reassign its items to another category or archive it instead.',
        {
          requiresAction: 'reassign_or_archive',
          transactionCount,
          childCount,
        },
      );
    }

    await categoryRepository.softDeleteById(userId, categoryId);
    await invalidateCategoryCaches(userId);

    return {
      categoryId,
      action: 'deleted',
      reassignedTransactions: 0,
      reparentedSubcategories: 0,
    };
  },

  async listTags(userId: string, query: ListTagsQuery): Promise<PaginatedResult<TagDTO>> {
    const isDefaultQuery =
      !query.search &&
      query.page === 1 &&
      query.limit === 50 &&
      query.sortBy === 'name' &&
      query.sortOrder === 'asc';

    if (isDefaultQuery) {
      const cached = await cacheGet<PaginatedResult<TagDTO>>(CACHE_KEYS.TAGS_LIST(userId));
      if (cached) return cached;
    }

    const result = await tagRepository.findPaginated(userId, {
      search: query.search,
      searchFields: ['name'],
      page: query.page,
      limit: query.limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    const mapped: PaginatedResult<TagDTO> = {
      items: result.items.map(mapTagDto),
      pagination: result.pagination,
    };

    if (isDefaultQuery) {
      await cacheSet(CACHE_KEYS.TAGS_LIST(userId), mapped, CACHE_TTL_SECONDS.TAGS_LIST);
    }

    return mapped;
  },

  async createTag(userId: string, input: CreateTagInput): Promise<TagDTO> {
    const trimmed = input.name.trim();
    const normalizedName = normalizeEntityName(trimmed);
    const duplicate = await tagRepository.findByNormalizedName(userId, normalizedName);
    if (duplicate) {
      throw new ConflictError(`A tag named "${trimmed}" already exists`);
    }

    const created = await tagRepository.create(userId, {
      name: trimmed,
      normalizedName,
      color: input.color,
    });

    await cacheDelete(CACHE_KEYS.TAGS_LIST(userId));
    return mapTagDto(created);
  },

  async updateTag(userId: string, tagId: string, input: UpdateTagInput): Promise<TagDTO> {
    const existing = await tagRepository.findById(userId, tagId);
    if (!existing) {
      throw new NotFoundError('Tag');
    }

    const updateSet: Record<string, unknown> = {};
    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      const normalizedName = normalizeEntityName(trimmed);
      if (normalizedName !== existing.normalizedName) {
        const duplicate = await tagRepository.findByNormalizedName(userId, normalizedName, tagId);
        if (duplicate) {
          throw new ConflictError(`A tag named "${trimmed}" already exists`);
        }
      }
      updateSet.name = trimmed;
      updateSet.normalizedName = normalizedName;
    }

    if (input.color !== undefined) {
      updateSet.color = input.color;
    }

    const updated = await tagRepository.updateById(userId, tagId, { $set: updateSet });
    if (!updated) {
      throw new NotFoundError('Tag');
    }

    await cacheDelete(CACHE_KEYS.TAGS_LIST(userId));
    return mapTagDto(updated);
  },

  async deleteTag(userId: string, tagId: string): Promise<{ tagId: string }> {
    const existing = await tagRepository.findById(userId, tagId);
    if (!existing) {
      throw new NotFoundError('Tag');
    }

    await runTransactional(async (session) => {
      await tagRepository.detachTagFromTransactions(userId, tagId, session);
      await tagRepository.softDeleteById(userId, tagId, session);
    });

    await cacheDelete(CACHE_KEYS.TAGS_LIST(userId));
    return { tagId };
  },
};
