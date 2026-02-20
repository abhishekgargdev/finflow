import type { ClientSession, Model, QueryFilter, SortOrder as MongooseSortOrder, UpdateQuery } from 'mongoose';
import { PAGINATION_DEFAULTS } from '@/constants/app';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { throwVersionConflict } from '@/lib/concurrency';
import { AppError, NotFoundError } from '@/lib/errors';
import { connectToDatabase, escapeRegex, sanitizeMongoInput } from '@/lib/mongoose';
import { getRequestContext } from '@/lib/request-context';
import type { PaginationMeta, PaginationParams } from '@/types/api';

export interface TenantScope {
  userId: string;
  workspaceId?: string;
}

export type TenantScopeInput = string | TenantScope;

export interface SoftDeletableDocument {
  _id: unknown;
  userId: string;
  workspaceId?: string;
  createdBy?: string | null;
  updatedBy?: string | null;
  deletedAt?: Date | null;
  version?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface FindManyOptions<T> extends Partial<PaginationParams> {
  filter?: QueryFilter<T>;
  searchFields?: readonly (keyof T & string)[];
  includeDeleted?: boolean;
  session?: ClientSession;
}

/**
 * Generic Mongoose repository providing mandatory userId and workspaceId tenant scoping,
 * audit fields (`createdBy`, `updatedBy`, `deletedAt`, `version`), optimistic concurrency,
 * bounded pagination, and sort-field allowlisting.
 */
export abstract class BaseRepository<TDoc extends SoftDeletableDocument> {
  protected readonly model: Model<TDoc>;
  protected readonly allowedSortFields: ReadonlySet<string>;
  protected readonly defaultSortField: string;
  protected readonly requireWorkspace: boolean;

  constructor(
    model: Model<TDoc>,
    options: {
      allowedSortFields?: readonly string[];
      defaultSortField?: string;
      requireWorkspace?: boolean;
    } = {},
  ) {
    this.model = model;
    this.defaultSortField = options.defaultSortField ?? 'createdAt';
    this.requireWorkspace = options.requireWorkspace ?? true;
    this.allowedSortFields = new Set([
      'createdAt',
      'updatedAt',
      ...(options.allowedSortFields ?? []),
    ]);
  }

  protected resolveScope(scopeInput: TenantScopeInput): { userId: string; workspaceId?: string } {
    const ctx = getRequestContext();
    const userId = typeof scopeInput === 'string' ? scopeInput : scopeInput.userId;
    const explicitWorkspaceId = typeof scopeInput === 'string' ? undefined : scopeInput.workspaceId;
    const workspaceId = explicitWorkspaceId ?? ctx?.workspaceId;

    if (!userId || userId.trim().length === 0) {
      throw new AppError(
        'Repository scope requires userId',
        ERROR_CODES.UNAUTHORIZED,
        HTTP_STATUS.UNAUTHORIZED,
      );
    }

    if (this.requireWorkspace && (!workspaceId || workspaceId.trim().length === 0)) {
      throw new AppError(
        'Repository operation requires workspaceId',
        ERROR_CODES.FORBIDDEN,
        HTTP_STATUS.FORBIDDEN,
      );
    }

    return { userId, workspaceId };
  }

  protected buildScopeFilter(
    scopeInput: TenantScopeInput,
    extra: QueryFilter<TDoc> = {},
    includeDeleted = false,
  ): QueryFilter<TDoc> {
    const scope = this.resolveScope(scopeInput);
    const cleanExtra = sanitizeMongoInput(extra);
    return {
      ...cleanExtra,
      userId: scope.userId,
      ...(scope.workspaceId ? { workspaceId: scope.workspaceId } : {}),
      ...(includeDeleted ? {} : { deletedAt: null }),
    } as QueryFilter<TDoc>;
  }

  async findById(
    scopeInput: TenantScopeInput,
    id: string,
    options: { includeDeleted?: boolean; session?: ClientSession } = {},
  ): Promise<TDoc | null> {
    await connectToDatabase();
    const filter = this.buildScopeFilter(
      scopeInput,
      { _id: id } as QueryFilter<TDoc>,
      options.includeDeleted,
    );
    return this.model.findOne(filter).session(options.session ?? null).lean<TDoc>().exec();
  }

  async findPaginated(
    scopeInput: TenantScopeInput,
    options: FindManyOptions<TDoc> = {},
  ): Promise<PaginatedResult<TDoc>> {
    await connectToDatabase();

    const page = Math.max(1, Math.trunc(options.page ?? PAGINATION_DEFAULTS.PAGE));
    const limit = Math.min(
      PAGINATION_DEFAULTS.MAX_LIMIT,
      Math.max(1, Math.trunc(options.limit ?? PAGINATION_DEFAULTS.LIMIT)),
    );
    const skip = (page - 1) * limit;

    const filter = this.buildScopeFilter(scopeInput, options.filter, options.includeDeleted);

    if (options.search && options.search.trim().length > 0 && options.searchFields?.length) {
      const regex = new RegExp(escapeRegex(options.search.trim()), 'i');
      (filter as Record<string, unknown>).$or = options.searchFields.map((field) => ({
        [field]: regex,
      }));
    }

    const sortField =
      options.sortBy && this.allowedSortFields.has(options.sortBy)
        ? options.sortBy
        : this.defaultSortField;
    const sortDir: MongooseSortOrder = options.sortOrder === 'asc' ? 1 : -1;

    const session = options.session ?? null;

    const [items, total] = await Promise.all([
      this.model
        .find(filter)
        .sort({ [sortField]: sortDir })
        .skip(skip)
        .limit(limit)
        .session(session)
        .lean<TDoc[]>()
        .exec(),
      this.model.countDocuments(filter).session(session).exec(),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async create(
    scopeInput: TenantScopeInput,
    payload: Omit<
      Partial<TDoc>,
      'userId' | 'workspaceId' | '_id' | 'deletedAt' | 'createdBy' | 'updatedBy' | 'version'
    >,
    session?: ClientSession,
  ): Promise<TDoc> {
    await connectToDatabase();
    const scope = this.resolveScope(scopeInput);
    const cleanPayload = sanitizeMongoInput(payload);
    const doc = new this.model({
      ...cleanPayload,
      userId: scope.userId,
      ...(scope.workspaceId ? { workspaceId: scope.workspaceId } : {}),
      createdBy: scope.userId,
      updatedBy: scope.userId,
      deletedAt: null,
      version: 1,
    });
    const created = await doc.save(session ? { session } : undefined);
    return created.toObject() as TDoc;
  }

  async updateById(
    scopeInput: TenantScopeInput,
    id: string,
    update: UpdateQuery<TDoc>,
    session?: ClientSession,
  ): Promise<TDoc | null> {
    await connectToDatabase();
    const scope = this.resolveScope(scopeInput);
    const filter = this.buildScopeFilter(scope, { _id: id } as QueryFilter<TDoc>);
    const normalizedUpdate: UpdateQuery<TDoc> = {
      ...update,
      $set: {
        ...((update as Record<string, unknown>).$set as Record<string, unknown> | undefined),
        updatedBy: scope.userId,
      },
      $inc: {
        ...((update as Record<string, unknown>).$inc as Record<string, unknown> | undefined),
        version: 1,
      },
    } as UpdateQuery<TDoc>;

    return this.model
      .findOneAndUpdate(filter, normalizedUpdate, {
        returnDocument: 'after',
        runValidators: true,
        session,
      })
      .lean<TDoc>()
      .exec();
  }

  /**
   * Optimistically updates a document only if its persisted `version` matches `expectedVersion`.
   * Throws NotFoundError when missing or ConflictError (409) with currentDocument on mismatch.
   */
  async updateByIdWithVersion(
    scopeInput: TenantScopeInput,
    id: string,
    expectedVersion: number,
    update: UpdateQuery<TDoc>,
    session?: ClientSession,
    resourceName = 'Record',
  ): Promise<TDoc> {
    await connectToDatabase();
    const scope = this.resolveScope(scopeInput);
    const baseFilter = this.buildScopeFilter(scope, { _id: id } as QueryFilter<TDoc>);
    const versionClause =
      expectedVersion === 1
        ? { $or: [{ version: 1 }, { version: { $exists: false } }] }
        : { version: expectedVersion };
    const filter = {
      ...baseFilter,
      ...versionClause,
    } as QueryFilter<TDoc>;

    const normalizedUpdate: UpdateQuery<TDoc> = {
      ...update,
      $set: {
        ...((update as Record<string, unknown>).$set as Record<string, unknown> | undefined),
        updatedBy: scope.userId,
      },
      $inc: {
        ...((update as Record<string, unknown>).$inc as Record<string, unknown> | undefined),
        version: 1,
      },
    } as UpdateQuery<TDoc>;

    const updated = await this.model
      .findOneAndUpdate(filter, normalizedUpdate, {
        returnDocument: 'after',
        runValidators: true,
        session,
      })
      .lean<TDoc>()
      .exec();

    if (updated) {
      return updated;
    }

    const current = await this.findById(scope, id, { session });
    if (!current) {
      throw new NotFoundError(resourceName);
    }

    throwVersionConflict(current, expectedVersion, resourceName);
  }

  async softDeleteById(
    scopeInput: TenantScopeInput,
    id: string,
    session?: ClientSession,
  ): Promise<TDoc | null> {
    await connectToDatabase();
    const scope = this.resolveScope(scopeInput);
    const filter = this.buildScopeFilter(scope, { _id: id } as QueryFilter<TDoc>);
    return this.model
      .findOneAndUpdate(
        filter,
        {
          $set: { deletedAt: new Date(), updatedBy: scope.userId },
          $inc: { version: 1 },
        } as UpdateQuery<TDoc>,
        { returnDocument: 'after', session },
      )
      .lean<TDoc>()
      .exec();
  }

  async restoreById(
    scopeInput: TenantScopeInput,
    id: string,
    session?: ClientSession,
  ): Promise<TDoc | null> {
    await connectToDatabase();
    const scope = this.resolveScope(scopeInput);
    const filter = this.buildScopeFilter(scope, { _id: id } as QueryFilter<TDoc>, true);
    return this.model
      .findOneAndUpdate(
        filter,
        {
          $set: { deletedAt: null, updatedBy: scope.userId },
          $inc: { version: 1 },
        } as UpdateQuery<TDoc>,
        { returnDocument: 'after', session },
      )
      .lean<TDoc>()
      .exec();
  }
}
