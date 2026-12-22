import { CACHE_KEYS } from '@/constants/cache';
import { DASHBOARD_WIDGET_IDS, type DashboardWidgetId } from '@/constants/dashboard';
import { INSIGHTS_LIMITS } from '@/constants/insights';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { connectToDatabase } from '@/lib/mongoose';
import { cacheDelete } from '@/lib/redis';
import { auditService } from '@/modules/activity/service';
import { UserModel } from '@/modules/auth/model';
import {
  addWidgetToLayout,
  buildDefaultOverviewWidgets,
  deriveBreakpointLayouts,
  removeWidgetFromLayout,
} from './layout-reducer';
import type { DashboardLayoutDocument } from './model';
import { chartDefinitionRepository, dashboardLayoutRepository } from './repository';
import type {
  AddDashboardWidgetInput,
  CreateDashboardInput,
  DashboardLayoutDTO,
  PatchDashboardLayoutInput,
  UpdateDashboardInput,
} from './schema';

const BUILTIN_WIDGET_SET = new Set<string>(DASHBOARD_WIDGET_IDS);

function toDashboardDTO(doc: DashboardLayoutDocument): DashboardLayoutDTO {
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description ?? '',
    isDefault: Boolean(doc.isDefault),
    sortOrder: doc.sortOrder ?? 0,
    widgets: (doc.widgets ?? []).slice().sort((a, b) => a.order - b.order),
    breakpoints: doc.breakpoints as DashboardLayoutDTO['breakpoints'],
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
  };
}

/**
 * Manages multi-dashboard layouts (tabs such as Overview, Investments, Family),
 * custom chart pinning, per-breakpoint persistence, and seamless migration from
 * legacy user.dashboardPreferences.
 */
export class DashboardLayoutService {
  /**
   * Lists all dashboards for a user, auto-provisioning the default Overview dashboard
   * seeded from the user's existing dashboardPreferences on first access.
   */
  async listDashboards(userId: string): Promise<DashboardLayoutDTO[]> {
    await connectToDatabase();
    let docs = await dashboardLayoutRepository.listAllForUser(userId);

    if (docs.length === 0) {
      const user = await UserModel.findOne({ _id: userId, deletedAt: null })
        .select('dashboardPreferences')
        .lean<{
          dashboardPreferences?: {
            order?: DashboardWidgetId[];
            hidden?: DashboardWidgetId[];
          };
        } | null>();

      const widgets = buildDefaultOverviewWidgets(
        user?.dashboardPreferences?.order?.length ? user.dashboardPreferences.order : undefined,
        user?.dashboardPreferences?.hidden ?? [],
      );

      const created = await dashboardLayoutRepository.create(userId, {
        name: 'Overview',
        description: 'Primary financial command center',
        isDefault: true,
        sortOrder: 0,
        widgets,
        breakpoints: deriveBreakpointLayouts(widgets),
      });
      docs = [created];
    }

    return docs.map(toDashboardDTO);
  }

  async getDashboardById(userId: string, dashboardId: string): Promise<DashboardLayoutDTO> {
    const doc = await dashboardLayoutRepository.findById(userId, dashboardId);
    if (!doc) {
      throw new NotFoundError('Dashboard');
    }
    return toDashboardDTO(doc);
  }

  async createDashboard(userId: string, input: CreateDashboardInput): Promise<DashboardLayoutDTO> {
    const existing = await this.listDashboards(userId);
    if (existing.length >= INSIGHTS_LIMITS.MAX_DASHBOARDS) {
      throw new ConflictError(`You can create up to ${INSIGHTS_LIMITS.MAX_DASHBOARDS} dashboards.`);
    }

    let widgets = input.widgets ?? [];
    if (input.duplicateFromId) {
      const source = await dashboardLayoutRepository.findById(userId, input.duplicateFromId);
      if (!source) {
        throw new NotFoundError('Source dashboard');
      }
      widgets = (source.widgets ?? []).map((w, idx) => ({
        ...w,
        id: `${w.kind}-${w.refId}-${idx}-${Date.now().toString(36)}`,
        order: idx,
      }));
    }

    if (input.isDefault) {
      await dashboardLayoutRepository.clearDefaultForUser(userId);
    }

    const created = await dashboardLayoutRepository.create(userId, {
      name: input.name,
      description: input.description ?? '',
      isDefault: input.isDefault,
      sortOrder: existing.length,
      widgets,
      breakpoints: deriveBreakpointLayouts(widgets),
    });

    await cacheDelete(CACHE_KEYS.DASHBOARD_SUMMARY(userId));
    void auditService.record({
      userId,
      entity: 'dashboard_layout',
      entityId: String(created._id),
      entityLabel: created.name,
      action: 'create',
      after: { name: created.name, widgetCount: widgets.length },
    });

    return toDashboardDTO(created);
  }

  async updateDashboard(
    userId: string,
    dashboardId: string,
    input: UpdateDashboardInput,
  ): Promise<DashboardLayoutDTO> {
    const existing = await dashboardLayoutRepository.findById(userId, dashboardId);
    if (!existing) {
      throw new NotFoundError('Dashboard');
    }

    if (input.isDefault) {
      await dashboardLayoutRepository.clearDefaultForUser(userId, dashboardId);
    }

    const updated = await dashboardLayoutRepository.updateById(userId, dashboardId, {
      $set: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
      },
    });
    if (!updated) {
      throw new NotFoundError('Dashboard');
    }

    void auditService.record({
      userId,
      entity: 'dashboard_layout',
      entityId: dashboardId,
      entityLabel: updated.name,
      action: 'update',
      before: { name: existing.name, isDefault: existing.isDefault },
      after: { name: updated.name, isDefault: updated.isDefault },
    });

    return toDashboardDTO(updated);
  }

  async deleteDashboard(userId: string, dashboardId: string): Promise<{ deleted: true }> {
    const all = await this.listDashboards(userId);
    if (all.length <= 1) {
      throw new ConflictError('You must keep at least one dashboard.');
    }

    const target = all.find((d) => d.id === dashboardId);
    if (!target) {
      throw new NotFoundError('Dashboard');
    }

    await dashboardLayoutRepository.softDeleteById(userId, dashboardId);

    if (target.isDefault) {
      const replacement = all.find((d) => d.id !== dashboardId);
      if (replacement) {
        await dashboardLayoutRepository.updateById(userId, replacement.id, {
          $set: { isDefault: true },
        });
      }
    }

    void auditService.record({
      userId,
      entity: 'dashboard_layout',
      entityId: dashboardId,
      entityLabel: target.name,
      action: 'delete',
    });

    return { deleted: true };
  }

  async patchLayout(
    userId: string,
    dashboardId: string,
    input: PatchDashboardLayoutInput,
  ): Promise<DashboardLayoutDTO> {
    const existing = await dashboardLayoutRepository.findById(userId, dashboardId);
    if (!existing) {
      throw new NotFoundError('Dashboard');
    }

    const normalizedWidgets = input.widgets.map((w, idx) => ({
      ...w,
      order: idx,
    }));
    const breakpoints = input.breakpoints ?? deriveBreakpointLayouts(normalizedWidgets);

    const updated = await dashboardLayoutRepository.updateById(userId, dashboardId, {
      $set: {
        widgets: normalizedWidgets,
        breakpoints,
      },
    });
    if (!updated) {
      throw new NotFoundError('Dashboard');
    }

    return toDashboardDTO(updated);
  }

  async addWidget(
    userId: string,
    dashboardId: string,
    input: AddDashboardWidgetInput,
  ): Promise<DashboardLayoutDTO> {
    const existing = await dashboardLayoutRepository.findById(userId, dashboardId);
    if (!existing) {
      throw new NotFoundError('Dashboard');
    }

    if (input.kind === 'builtin' && !BUILTIN_WIDGET_SET.has(input.refId)) {
      throw new ValidationError(`Unknown built-in widget "${input.refId}"`);
    }
    if (input.kind === 'custom') {
      const chart = await chartDefinitionRepository.findById(userId, input.refId);
      if (!chart) {
        throw new NotFoundError('Custom chart');
      }
    }

    let nextWidgets;
    try {
      const res = addWidgetToLayout(existing.widgets ?? [], input);
      nextWidgets = res.widgets;
    } catch (error) {
      throw new ConflictError(error instanceof Error ? error.message : 'Widget limit reached');
    }

    const updated = await dashboardLayoutRepository.updateById(userId, dashboardId, {
      $set: {
        widgets: nextWidgets,
        breakpoints: deriveBreakpointLayouts(nextWidgets),
      },
    });
    if (!updated) {
      throw new NotFoundError('Dashboard');
    }

    return toDashboardDTO(updated);
  }

  async removeWidget(
    userId: string,
    dashboardId: string,
    widgetId: string,
  ): Promise<DashboardLayoutDTO> {
    const existing = await dashboardLayoutRepository.findById(userId, dashboardId);
    if (!existing) {
      throw new NotFoundError('Dashboard');
    }

    const nextWidgets = removeWidgetFromLayout(existing.widgets ?? [], widgetId);
    const updated = await dashboardLayoutRepository.updateById(userId, dashboardId, {
      $set: {
        widgets: nextWidgets,
        breakpoints: deriveBreakpointLayouts(nextWidgets),
      },
    });
    if (!updated) {
      throw new NotFoundError('Dashboard');
    }

    return toDashboardDTO(updated);
  }
}

export const dashboardLayoutService = new DashboardLayoutService();
