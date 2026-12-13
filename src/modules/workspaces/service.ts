import type { ClientSession } from 'mongoose';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import { WORKSPACE_DEFAULTS, type WorkspaceRole } from '@/constants/tenancy';
import { NotFoundError } from '@/lib/errors';
import { emitDomainEvent } from '@/lib/events';
import { enqueueBackgroundJob } from '@/lib/jobs/runner';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import {
  workspaceMemberRepository,
  workspaceRepository,
} from '@/modules/workspaces/repository';
import type { WorkspaceDocument } from '@/modules/workspaces/model';
import type {
  UpdateWorkspaceInput,
  WorkspaceCreateDefaults,
  WorkspaceDto,
} from '@/modules/workspaces/schema';

export interface ActiveWorkspaceRef {
  workspaceId: string;
  role: WorkspaceRole;
  baseCurrency: CurrencyCode;
  timezone: string;
  monthStartDay: number;
  weekStartsOn: WorkspaceDocument['weekStartsOn'];
  financialYearStartMonth: number;
}

function toWorkspaceDto(doc: WorkspaceDocument, role: WorkspaceRole): WorkspaceDto {
  const currency = (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(doc.baseCurrency)
    ? doc.baseCurrency
    : WORKSPACE_DEFAULTS.BASE_CURRENCY;

  return {
    id: String(doc._id),
    name: doc.name,
    ownerId: doc.ownerId,
    baseCurrency: currency,
    timezone: doc.timezone || WORKSPACE_DEFAULTS.TIMEZONE,
    monthStartDay: doc.monthStartDay ?? WORKSPACE_DEFAULTS.MONTH_START_DAY,
    weekStartsOn: doc.weekStartsOn ?? WORKSPACE_DEFAULTS.WEEK_STARTS_ON,
    financialYearStartMonth:
      doc.financialYearStartMonth ?? WORKSPACE_DEFAULTS.FINANCIAL_YEAR_START_MONTH,
    role,
    version: doc.version ?? 1,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function toActiveRef(doc: WorkspaceDocument, role: WorkspaceRole): ActiveWorkspaceRef {
  return {
    workspaceId: String(doc._id),
    role,
    baseCurrency: doc.baseCurrency,
    timezone: doc.timezone,
    monthStartDay: doc.monthStartDay,
    weekStartsOn: doc.weekStartsOn,
    financialYearStartMonth: doc.financialYearStartMonth,
  };
}

/**
 * Service managing workspace creation, membership resolution, calendar preferences,
 * optimistic concurrency updates, and FX recalculation dispatch on base-currency changes.
 */
export const workspaceService = {
  /**
   * Idempotently creates or returns a user's personal workspace and owner membership.
   */
  async ensurePersonalWorkspaceForUser(
    userId: string,
    defaults: Partial<WorkspaceCreateDefaults> = {},
    session?: ClientSession,
  ): Promise<ActiveWorkspaceRef> {
    const existingMembership = await workspaceMemberRepository.findPrimaryActiveMembership(
      userId,
      undefined,
      session,
    );
    if (existingMembership) {
      const existingWorkspace = await workspaceRepository.findActiveById(
        existingMembership.workspaceId,
        session,
      );
      if (existingWorkspace) {
        const ref = toActiveRef(existingWorkspace, existingMembership.role);
        await cacheSet(
          CACHE_KEYS.USER_ACTIVE_WORKSPACE(userId),
          ref,
          CACHE_TTL_SECONDS.WORKSPACE_DETAIL,
        );
        return ref;
      }
    }

    const displayName = defaults.name?.trim()
      ? `${defaults.name.trim().slice(0, 48)}'s Workspace`
      : WORKSPACE_DEFAULTS.NAME_SUFFIX;

    const createdWorkspace = await workspaceRepository.createWorkspace(
      {
        name: displayName,
        ownerId: userId,
        baseCurrency: defaults.baseCurrency ?? WORKSPACE_DEFAULTS.BASE_CURRENCY,
        timezone: defaults.timezone ?? WORKSPACE_DEFAULTS.TIMEZONE,
        monthStartDay: defaults.monthStartDay ?? WORKSPACE_DEFAULTS.MONTH_START_DAY,
        weekStartsOn: defaults.weekStartsOn ?? WORKSPACE_DEFAULTS.WEEK_STARTS_ON,
        financialYearStartMonth:
          defaults.financialYearStartMonth ?? WORKSPACE_DEFAULTS.FINANCIAL_YEAR_START_MONTH,
      },
      session,
    );

    const workspaceId = String(createdWorkspace._id);
    await workspaceMemberRepository.createMembership(
      {
        workspaceId,
        userId,
        role: 'owner',
        status: 'active',
        invitedBy: userId,
      },
      session,
    );

    const ref = toActiveRef(createdWorkspace, 'owner');
    await cacheSet(
      CACHE_KEYS.USER_ACTIVE_WORKSPACE(userId),
      ref,
      CACHE_TTL_SECONDS.WORKSPACE_DETAIL,
    );
    return ref;
  },

  /**
   * Resolves the active workspace and role for an authenticated user, provisioning
   * a personal workspace automatically on first access if none exists.
   */
  async resolveActiveWorkspaceForUser(
    userId: string,
    preferredWorkspaceId?: string,
  ): Promise<ActiveWorkspaceRef> {
    if (!preferredWorkspaceId) {
      const cached = await cacheGet<ActiveWorkspaceRef>(CACHE_KEYS.USER_ACTIVE_WORKSPACE(userId));
      if (cached?.workspaceId) {
        return cached;
      }
    }

    const membership = await workspaceMemberRepository.findPrimaryActiveMembership(
      userId,
      preferredWorkspaceId,
    );

    if (membership) {
      const workspace = await workspaceRepository.findActiveById(membership.workspaceId);
      if (workspace) {
        const ref = toActiveRef(workspace, membership.role);
        await cacheSet(
          CACHE_KEYS.USER_ACTIVE_WORKSPACE(userId),
          ref,
          CACHE_TTL_SECONDS.WORKSPACE_DETAIL,
        );
        return ref;
      }
    }

    return this.ensurePersonalWorkspaceForUser(userId);
  },

  /**
   * Fetches the active workspace details for API consumers.
   */
  async getCurrentWorkspace(scope: { userId: string; workspaceId: string }): Promise<WorkspaceDto> {
    const membership = await workspaceMemberRepository.findPrimaryActiveMembership(
      scope.userId,
      scope.workspaceId,
    );
    if (!membership || membership.workspaceId !== scope.workspaceId) {
      throw new NotFoundError('Workspace');
    }

    const workspace = await workspaceRepository.findActiveById(scope.workspaceId);
    if (!workspace) {
      throw new NotFoundError('Workspace');
    }

    return toWorkspaceDto(workspace, membership.role);
  },

  /**
   * Updates workspace settings with optimistic concurrency and queues FX recalculation
   * when the workspace baseCurrency changes.
   */
  async updateCurrentWorkspace(
    scope: { userId: string; workspaceId: string },
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceDto & { fxRecalculationJobId?: string }> {
    const before = await workspaceRepository.findActiveById(scope.workspaceId);
    if (!before) {
      throw new NotFoundError('Workspace');
    }

    const membership = await workspaceMemberRepository.findPrimaryActiveMembership(
      scope.userId,
      scope.workspaceId,
    );
    if (!membership || membership.workspaceId !== scope.workspaceId) {
      throw new NotFoundError('Workspace');
    }

    const updates: Partial<
      Pick<
        WorkspaceDocument,
        'name' | 'baseCurrency' | 'timezone' | 'monthStartDay' | 'weekStartsOn' | 'financialYearStartMonth'
      >
    > = {};

    if (input.name !== undefined) updates.name = input.name;
    if (input.baseCurrency !== undefined) updates.baseCurrency = input.baseCurrency;
    if (input.timezone !== undefined) updates.timezone = input.timezone;
    if (input.monthStartDay !== undefined) updates.monthStartDay = input.monthStartDay;
    if (input.weekStartsOn !== undefined) updates.weekStartsOn = input.weekStartsOn;
    if (input.financialYearStartMonth !== undefined) {
      updates.financialYearStartMonth = input.financialYearStartMonth;
    }

    const updated = await workspaceRepository.updateWorkspaceWithVersion(
      scope.workspaceId,
      scope.userId,
      input.expectedVersion,
      updates,
    );

    await cacheDelete(
      CACHE_KEYS.USER_ACTIVE_WORKSPACE(scope.userId),
      CACHE_KEYS.WORKSPACE_DETAIL(scope.workspaceId),
      CACHE_KEYS.DASHBOARD_SUMMARY(scope.userId),
    );

    const dto = toWorkspaceDto(updated, membership.role);

    await emitDomainEvent('workspace.updated', {
      workspaceId: scope.workspaceId,
      userId: scope.userId,
      previousBaseCurrency: before.baseCurrency,
      newBaseCurrency: updated.baseCurrency,
      changedFields: Object.keys(updates),
    });

    if (input.baseCurrency && input.baseCurrency !== before.baseCurrency) {
      const fxJob = await enqueueBackgroundJob({
        type: 'fx_recalc',
        workspaceId: scope.workspaceId,
        userId: scope.userId,
        payload: {
          previousBaseCurrency: before.baseCurrency,
          newBaseCurrency: updated.baseCurrency,
        },
      });
      return {
        ...dto,
        fxRecalculationJobId: fxJob.id,
      };
    }

    return dto;
  },
};
