import type { QueryFilter } from 'mongoose';
import { INSIGHTS_LIMITS } from '@/constants/insights';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  ChartDefinitionModel,
  ChartShareLinkModel,
  ChartVersionModel,
  DashboardLayoutModel,
  InsightReportModel,
  type ChartDefinitionDocument,
  type ChartShareLinkDocument,
  type ChartVersionDocument,
  type DashboardLayoutDocument,
  type InsightReportDocument,
} from './model';
import type { ChartDefinitionInput, ListChartsQuery } from './schema';

export class ChartDefinitionRepository extends BaseRepository<ChartDefinitionDocument> {
  constructor() {
    super(ChartDefinitionModel, {
      allowedSortFields: ['updatedAt', 'createdAt', 'name'],
      defaultSortField: 'updatedAt',
    });
  }

  async countForUser(userId: string): Promise<number> {
    await connectToDatabase();
    return this.model.countDocuments(this.buildScopeFilter(userId)).exec();
  }

  async listFiltered(userId: string, query: ListChartsQuery) {
    const filter: QueryFilter<ChartDefinitionDocument> = {};
    if (query.source) filter.source = query.source;
    if (query.chartType) filter.chartType = query.chartType;
    if (query.tag) filter.tags = query.tag;
    if (query.favoritesOnly) filter.isFavorite = true;

    return this.findPaginated(userId, {
      filter,
      search: query.search,
      searchFields: ['name', 'description', 'tags'],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      page: query.page,
      limit: query.limit,
    });
  }

  async findByIds(userId: string, ids: string[]): Promise<ChartDefinitionDocument[]> {
    if (ids.length === 0) return [];
    await connectToDatabase();
    return this.model
      .find(this.buildScopeFilter(userId, { _id: { $in: ids } }))
      .lean<ChartDefinitionDocument[]>()
      .exec();
  }
}

export class ChartVersionRepository {
  async createSnapshot(
    userId: string,
    chartId: string,
    version: number,
    snapshot: ChartDefinitionInput,
  ): Promise<ChartVersionDocument> {
    await connectToDatabase();
    const doc = await ChartVersionModel.create({
      userId,
      chartId,
      version,
      snapshot,
    });

    // Enforce bounded version history per chart
    const oldVersions = await ChartVersionModel.find({ userId, chartId })
      .sort({ version: -1 })
      .skip(INSIGHTS_LIMITS.MAX_VERSIONS_PER_CHART)
      .select('_id')
      .lean();
    if (oldVersions.length > 0) {
      await ChartVersionModel.deleteMany({
        _id: { $in: oldVersions.map((v) => v._id) },
      }).exec();
    }

    return doc.toObject() as ChartVersionDocument;
  }

  async listForChart(userId: string, chartId: string): Promise<ChartVersionDocument[]> {
    await connectToDatabase();
    return ChartVersionModel.find({ userId, chartId })
      .sort({ version: -1 })
      .limit(INSIGHTS_LIMITS.MAX_VERSIONS_PER_CHART)
      .lean<ChartVersionDocument[]>()
      .exec();
  }

  async findVersion(
    userId: string,
    chartId: string,
    version: number,
  ): Promise<ChartVersionDocument | null> {
    await connectToDatabase();
    return ChartVersionModel.findOne({ userId, chartId, version })
      .lean<ChartVersionDocument | null>()
      .exec();
  }
}

export class DashboardLayoutRepository extends BaseRepository<DashboardLayoutDocument> {
  constructor() {
    super(DashboardLayoutModel, {
      allowedSortFields: ['sortOrder', 'updatedAt', 'name'],
      defaultSortField: 'sortOrder',
    });
  }

  async listAllForUser(userId: string): Promise<DashboardLayoutDocument[]> {
    await connectToDatabase();
    return this.model
      .find(this.buildScopeFilter(userId))
      .sort({ isDefault: -1, sortOrder: 1, createdAt: 1 })
      .limit(INSIGHTS_LIMITS.MAX_DASHBOARDS)
      .lean<DashboardLayoutDocument[]>()
      .exec();
  }

  async clearDefaultForUser(userId: string, exceptId?: string): Promise<void> {
    await connectToDatabase();
    const filter = this.buildScopeFilter(
      userId,
      exceptId ? ({ _id: { $ne: exceptId } } as QueryFilter<DashboardLayoutDocument>) : {},
    );
    await this.model.updateMany(filter, { $set: { isDefault: false } }).exec();
  }

  async findDashboardsContainingChart(userId: string, chartId: string): Promise<string[]> {
    await connectToDatabase();
    const docs = await this.model
      .find(
        this.buildScopeFilter(userId, {
          widgets: { $elemMatch: { kind: 'custom', refId: chartId, hidden: { $ne: true } } },
        }),
      )
      .select('_id')
      .lean<Array<{ _id: unknown }>>()
      .exec();
    return docs.map((d) => String(d._id));
  }

  async removeCustomChartFromAllDashboards(userId: string, chartId: string): Promise<void> {
    await connectToDatabase();
    const dashboards = await this.listAllForUser(userId);
    for (const dash of dashboards) {
      const nextWidgets = (dash.widgets ?? []).filter(
        (w) => !(w.kind === 'custom' && w.refId === chartId),
      );
      if (nextWidgets.length !== (dash.widgets ?? []).length) {
        await this.updateById(userId, String(dash._id), {
          $set: { widgets: nextWidgets.map((w, idx) => ({ ...w, order: idx })) },
        });
      }
    }
  }
}

export class ChartShareLinkRepository {
  async create(payload: {
    userId: string;
    chartId: string;
    tokenHash: string;
    title: string;
    expiresAt: Date;
  }): Promise<ChartShareLinkDocument> {
    await connectToDatabase();
    const doc = await ChartShareLinkModel.create({
      ...payload,
      revokedAt: null,
      viewCount: 0,
    });
    return doc.toObject() as ChartShareLinkDocument;
  }

  async findActiveByTokenHash(tokenHash: string): Promise<ChartShareLinkDocument | null> {
    await connectToDatabase();
    return ChartShareLinkModel.findOne({
      tokenHash,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .lean<ChartShareLinkDocument | null>()
      .exec();
  }

  async incrementViews(id: string): Promise<void> {
    await connectToDatabase();
    await ChartShareLinkModel.updateOne({ _id: id }, { $inc: { viewCount: 1 } }).exec();
  }
}

export class InsightReportRepository extends BaseRepository<InsightReportDocument> {
  constructor() {
    super(InsightReportModel, {
      allowedSortFields: ['updatedAt', 'createdAt', 'name'],
      defaultSortField: 'updatedAt',
    });
  }

  async listAllForUser(userId: string): Promise<InsightReportDocument[]> {
    await connectToDatabase();
    return this.model
      .find(this.buildScopeFilter(userId))
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean<InsightReportDocument[]>()
      .exec();
  }
}

export const chartDefinitionRepository = new ChartDefinitionRepository();
export const chartVersionRepository = new ChartVersionRepository();
export const dashboardLayoutRepository = new DashboardLayoutRepository();
export const chartShareLinkRepository = new ChartShareLinkRepository();
export const insightReportRepository = new InsightReportRepository();
