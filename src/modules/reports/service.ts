import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { getAuthSecret, getEnv } from '@/config/env';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  PREBUILT_REPORT_MAP,
  REPORT_LIMITS,
  type PrebuiltReportType,
  type ReportType,
} from '@/constants/reports';
import { ROUTES } from '@/constants/routes';
import { buildScheduledReportTemplate, sendEmail } from '@/lib/email';
import { ConflictError, ExternalServiceError, NotFoundError, UnauthorizedError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { formatMoney } from '@/lib/money';
import { connectToDatabase } from '@/lib/mongoose';
import { cacheGet, cacheSet, getCacheVersion } from '@/lib/redis';
import { UserModel } from '@/modules/auth/model';
import { notificationService } from '@/modules/notifications/service';
import type { PaginatedResult } from '@/lib/base-repository';
import { executeReportAggregation } from './aggregations';
import { computeNextScheduleRunAt } from './calculations';
import {
  buildReportFilename,
  renderReportCsvString,
  renderReportExcelBuffer,
  renderReportPdfBuffer,
} from './exporters';
import type {
  ReportConfigRecord,
  ReportScheduleDocument,
  ReportShareLinkDocument,
  SavedReportDocument,
} from './model';
import {
  reportScheduleRepository,
  reportShareLinkRepository,
  savedReportRepository,
} from './repository';
import {
  reportConfigSchema,
  type CreateSavedReportInput,
  type CreateScheduleInput,
  type CreateShareLinkInput,
  type ExportReportInput,
  type ListSavedReportsQuery,
  type ReportConfigInput,
  type ReportResultDTO,
  type ReportRunQueryInput,
  type ReportScheduleDTO,
  type ReportShareLinkDTO,
  type SavedReportDTO,
  type UpdateSavedReportInput,
  type UpdateScheduleInput,
} from './schema';

function hashString(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function getSigningKey(): Uint8Array {
  return new TextEncoder().encode(getAuthSecret());
}

function toSavedReportDTO(doc: SavedReportDocument): SavedReportDTO {
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description,
    reportType: doc.reportType,
    config: reportConfigSchema.parse(doc.config ?? {}),
    isPinned: Boolean(doc.isPinned),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toScheduleDTO(doc: ReportScheduleDocument): ReportScheduleDTO {
  return {
    id: String(doc._id),
    name: doc.name,
    reportType: doc.reportType,
    savedReportId: doc.savedReportId ?? null,
    frequency: doc.frequency,
    dayOfWeek: doc.dayOfWeek,
    dayOfMonth: doc.dayOfMonth,
    recipientEmail: doc.recipientEmail,
    config: reportConfigSchema.parse(doc.config ?? {}),
    active: Boolean(doc.active),
    lastRunAt: doc.lastRunAt ? doc.lastRunAt.toISOString() : null,
    nextRunAt: doc.nextRunAt.toISOString(),
    lastStatus: doc.lastStatus,
    createdAt: doc.createdAt.toISOString(),
  };
}

function toShareLinkDTO(doc: ReportShareLinkDocument, rawToken?: string): ReportShareLinkDTO {
  const appUrl = getEnv().APP_URL.replace(/\/$/, '');
  return {
    id: String(doc._id),
    title: doc.title,
    reportType: doc.reportType,
    shareUrl: rawToken ? `${appUrl}${ROUTES.REPORTS}/share/${rawToken}` : '',
    expiresAt: doc.expiresAt.toISOString(),
    revokedAt: doc.revokedAt ? doc.revokedAt.toISOString() : null,
    viewCount: doc.viewCount,
    createdAt: doc.createdAt.toISOString(),
  };
}

function buildConfigFromQuery(
  reportType: ReportType,
  query: ReportRunQueryInput,
  baseConfig?: ReportConfigRecord,
): ReportConfigInput {
  const defaultPreset =
    reportType !== 'custom'
      ? PREBUILT_REPORT_MAP[reportType as PrebuiltReportType].defaultPreset
      : 'this_month';
  const defaultChart =
    reportType !== 'custom'
      ? PREBUILT_REPORT_MAP[reportType as PrebuiltReportType].defaultChartType
      : 'bar';

  return reportConfigSchema.parse({
    datePreset: query.datePreset ?? baseConfig?.datePreset ?? defaultPreset,
    from: query.from ?? baseConfig?.from,
    to: query.to ?? baseConfig?.to,
    financialYearStart: query.financialYearStart ?? baseConfig?.financialYearStart,
    compare: query.compare ?? baseConfig?.compare ?? 'none',
    groupBy: query.groupBy ?? baseConfig?.groupBy ?? 'month',
    metric: query.metric ?? baseConfig?.metric ?? 'sum',
    dataSource: query.dataSource ?? baseConfig?.dataSource ?? 'expenses',
    chartType: query.chartType ?? baseConfig?.chartType ?? defaultChart,
    filters: {
      accountIds:
        query.accountIds && query.accountIds.length > 0
          ? query.accountIds
          : (baseConfig?.filters?.accountIds ?? []),
      categoryIds:
        query.categoryIds && query.categoryIds.length > 0
          ? query.categoryIds
          : (baseConfig?.filters?.categoryIds ?? []),
      tags:
        query.tags && query.tags.length > 0 ? query.tags : (baseConfig?.filters?.tags ?? []),
      deductibleCategoryIds:
        query.deductibleCategoryIds && query.deductibleCategoryIds.length > 0
          ? query.deductibleCategoryIds
          : (baseConfig?.filters?.deductibleCategoryIds ?? []),
      minAmountMinor: query.minAmountMinor ?? baseConfig?.filters?.minAmountMinor,
      maxAmountMinor: query.maxAmountMinor ?? baseConfig?.filters?.maxAmountMinor,
      search: query.search ?? baseConfig?.filters?.search,
    },
  });
}

export class ReportsService {
  /**
   * Executes a prebuilt or custom report with versioned Upstash Redis caching.
   */
  async runReport(
    userId: string,
    currency: CurrencyCode,
    reportType: ReportType,
    query: ReportRunQueryInput,
  ): Promise<ReportResultDTO> {
    await connectToDatabase();

    let savedTitle: string | undefined;
    let baseConfig: ReportConfigRecord | undefined;
    let resolvedType: ReportType = reportType;

    if (query.savedReportId) {
      const saved = await savedReportRepository.findById(userId, query.savedReportId);
      if (!saved) {
        throw new NotFoundError('Saved report not found');
      }
      savedTitle = saved.name;
      baseConfig = saved.config;
      resolvedType = saved.reportType;
    }

    const config = buildConfigFromQuery(resolvedType, query, baseConfig);
    return this.executeWithCache(userId, currency, resolvedType, config, savedTitle);
  }

  /**
   * Internal cached executor keyed by the user's monotonic financial data version.
   */
  async executeWithCache(
    userId: string,
    currency: CurrencyCode,
    reportType: ReportType,
    config: ReportConfigInput,
    customTitle?: string,
  ): Promise<ReportResultDTO> {
    const version = await getCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId));
    const reportHash = hashString(JSON.stringify({ reportType, currency, config, customTitle })).slice(0, 24);
    const cacheKey = CACHE_KEYS.REPORT_DATA(userId, version, reportHash);

    const cached = await cacheGet<ReportResultDTO>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const result = await executeReportAggregation({
      userId,
      currency,
      reportType,
      config,
      customTitle,
    });

    await cacheSet(cacheKey, result, CACHE_TTL_SECONDS.REPORT_DATA);
    return result;
  }

  // -------------------------------------------------------------------------
  // Saved Reports CRUD
  // -------------------------------------------------------------------------

  async listSavedReports(
    userId: string,
    query: ListSavedReportsQuery,
  ): Promise<PaginatedResult<SavedReportDTO>> {
    const filter = query.reportType ? { reportType: query.reportType } : {};
    const result = await savedReportRepository.findPaginated(userId, {
      page: query.page,
      limit: query.limit,
      search: query.search,
      searchFields: ['name', 'description'],
      filter,
      sortBy: 'updatedAt',
      sortOrder: 'desc',
    });

    return {
      items: result.items.map(toSavedReportDTO),
      pagination: result.pagination,
    };
  }

  async createSavedReport(userId: string, input: CreateSavedReportInput): Promise<SavedReportDTO> {
    const activeCount = await savedReportRepository.countActiveByUser(userId);
    if (activeCount >= REPORT_LIMITS.MAX_SAVED_REPORTS_PER_USER) {
      throw new ConflictError(
        `You can save up to ${REPORT_LIMITS.MAX_SAVED_REPORTS_PER_USER} custom reports.`,
      );
    }

    const created = await savedReportRepository.create(userId, {
      name: input.name,
      description: input.description,
      reportType: input.reportType,
      config: input.config,
      isPinned: input.isPinned,
    });

    return toSavedReportDTO(created);
  }

  async updateSavedReport(
    userId: string,
    id: string,
    input: UpdateSavedReportInput,
  ): Promise<SavedReportDTO> {
    const existing = await savedReportRepository.findById(userId, id);
    if (!existing) {
      throw new NotFoundError('Saved report not found');
    }

    const updated = await savedReportRepository.updateById(userId, id, {
      $set: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.reportType !== undefined ? { reportType: input.reportType } : {}),
        ...(input.config !== undefined ? { config: input.config } : {}),
        ...(input.isPinned !== undefined ? { isPinned: input.isPinned } : {}),
      },
    });

    if (!updated) {
      throw new NotFoundError('Saved report not found');
    }

    return toSavedReportDTO(updated);
  }

  async deleteSavedReport(userId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const deleted = await savedReportRepository.softDeleteById(userId, id);
    if (!deleted) {
      throw new NotFoundError('Saved report not found');
    }
    return { id, deleted: true };
  }

  // -------------------------------------------------------------------------
  // Exports (PDF, Excel, CSV)
  // -------------------------------------------------------------------------

  async exportReport(
    userId: string,
    currency: CurrencyCode,
    input: ExportReportInput,
  ): Promise<{ body: Buffer | string; contentType: string; filename: string }> {
    await connectToDatabase();

    let config: ReportConfigInput = input.config ?? reportConfigSchema.parse({});
    let title = input.title;
    let reportType: ReportType = input.reportType;

    if (input.savedReportId) {
      const saved = await savedReportRepository.findById(userId, input.savedReportId);
      if (!saved) throw new NotFoundError('Saved report not found');
      config = input.config ?? reportConfigSchema.parse(saved.config ?? {});
      title = title ?? saved.name;
      reportType = saved.reportType;
    }

    const report = await this.executeWithCache(userId, currency, reportType, config, title);
    const filename = buildReportFilename(report.title, input.format);

    if (input.format === 'pdf') {
      const pdfBuffer = await renderReportPdfBuffer(report, input.chartImageDataUrl);
      return {
        body: pdfBuffer,
        contentType: 'application/pdf',
        filename,
      };
    }

    if (input.format === 'xlsx') {
      const excelBuffer = await renderReportExcelBuffer(report);
      return {
        body: excelBuffer,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename,
      };
    }

    const csvString = renderReportCsvString(report);
    return {
      body: csvString,
      contentType: 'text/csv; charset=utf-8',
      filename,
    };
  }

  // -------------------------------------------------------------------------
  // Scheduled Reports (Weekly / Monthly PDF Email)
  // -------------------------------------------------------------------------

  async listSchedules(userId: string): Promise<ReportScheduleDTO[]> {
    const docs = await reportScheduleRepository.listAllByUser(userId);
    return docs.map(toScheduleDTO);
  }

  async createSchedule(
    userId: string,
    accountEmail: string,
    input: CreateScheduleInput,
  ): Promise<ReportScheduleDTO> {
    const activeCount = await reportScheduleRepository.countActiveByUser(userId);
    if (activeCount >= REPORT_LIMITS.MAX_SCHEDULES_PER_USER) {
      throw new ConflictError(
        `You can maintain up to ${REPORT_LIMITS.MAX_SCHEDULES_PER_USER} active report schedules.`,
      );
    }

    let config = input.config ?? reportConfigSchema.parse({});
    if (input.savedReportId) {
      const saved = await savedReportRepository.findById(userId, input.savedReportId);
      if (!saved) throw new NotFoundError('Saved report not found');
      config = input.config ?? reportConfigSchema.parse(saved.config ?? {});
    }

    const nextRunAt = computeNextScheduleRunAt({
      frequency: input.frequency,
      dayOfWeek: input.dayOfWeek,
      dayOfMonth: input.dayOfMonth,
    });

    const created = await reportScheduleRepository.create(userId, {
      name: input.name,
      reportType: input.reportType,
      savedReportId: input.savedReportId ?? null,
      frequency: input.frequency,
      dayOfWeek: input.dayOfWeek,
      dayOfMonth: input.dayOfMonth,
      recipientEmail: (input.recipientEmail ?? accountEmail).toLowerCase().trim(),
      config,
      active: input.active,
      lastRunAt: null,
      nextRunAt,
      lastStatus: 'pending',
    });

    return toScheduleDTO(created);
  }

  async updateSchedule(
    userId: string,
    id: string,
    input: UpdateScheduleInput,
  ): Promise<ReportScheduleDTO> {
    const existing = await reportScheduleRepository.findById(userId, id);
    if (!existing) throw new NotFoundError('Report schedule not found');

    const nextFrequency = input.frequency ?? existing.frequency;
    const nextDow = input.dayOfWeek ?? existing.dayOfWeek;
    const nextDom = input.dayOfMonth ?? existing.dayOfMonth;
    const nextRunAt = computeNextScheduleRunAt({
      frequency: nextFrequency,
      dayOfWeek: nextDow,
      dayOfMonth: nextDom,
    });

    const updated = await reportScheduleRepository.updateById(userId, id, {
      $set: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        frequency: nextFrequency,
        dayOfWeek: nextDow,
        dayOfMonth: nextDom,
        ...(input.recipientEmail !== undefined
          ? { recipientEmail: input.recipientEmail.toLowerCase().trim() }
          : {}),
        ...(input.config !== undefined ? { config: input.config } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        nextRunAt,
      },
    });

    if (!updated) throw new NotFoundError('Report schedule not found');
    return toScheduleDTO(updated);
  }

  async deleteSchedule(userId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const deleted = await reportScheduleRepository.softDeleteById(userId, id);
    if (!deleted) throw new NotFoundError('Report schedule not found');
    return { id, deleted: true };
  }

  /**
   * Cron handler: runs all due weekly/monthly scheduled reports, generates their PDF
   * attachment, delivers via Nodemailer, and dispatches an in-app notification.
   */
  async runScheduledReportsCron(): Promise<{
    processed: number;
    sent: number;
    failed: number;
  }> {
    await connectToDatabase();
    const now = new Date();
    const due = await reportScheduleRepository.findDueSchedules(now, 50);

    let sent = 0;
    let failed = 0;
    const appUrl = getEnv().APP_URL.replace(/\/$/, '');

    for (const schedule of due) {
      const nextRunAt = computeNextScheduleRunAt(
        {
          frequency: schedule.frequency,
          dayOfWeek: schedule.dayOfWeek,
          dayOfMonth: schedule.dayOfMonth,
        },
        new Date(now.getTime() + 60_000),
      );

      try {
        const user = await UserModel.findOne({ _id: schedule.userId, deletedAt: null })
          .select('name email currency')
          .lean()
          .exec();

        if (!user) {
          await reportScheduleRepository.updateById(schedule.userId, String(schedule._id), {
            $set: { active: false, lastStatus: 'failed', lastRunAt: now },
          });
          failed += 1;
          continue;
        }

        const currency = (user.currency || DEFAULT_CURRENCY) as CurrencyCode;
        const parsedConfig = reportConfigSchema.parse(schedule.config ?? {});
        const report = await this.executeWithCache(
          schedule.userId,
          currency,
          schedule.reportType,
          parsedConfig,
          schedule.name,
        );

        const pdfBuffer = await renderReportPdfBuffer(report);
        const filename = buildReportFilename(report.title, 'pdf');

        const highlights = report.kpis.slice(0, 4).map((kpi) => {
          const val =
            kpi.unit === 'money'
              ? formatMoney(kpi.valueMinor ?? 0, { currency })
              : kpi.unit === 'percent'
                ? `${(kpi.numericValue ?? 0).toFixed(1)}%`
                : String(kpi.numericValue ?? 0);
          return `${kpi.label}: ${val}`;
        });

        const template = buildScheduledReportTemplate({
          ownerName: user.name,
          reportTitle: report.title,
          cadenceLabel: schedule.frequency === 'weekly' ? 'Weekly' : 'Monthly',
          periodLabel: report.period.label,
          highlights,
          reportsUrl: `${appUrl}${ROUTES.REPORTS}`,
        });

        await sendEmail({
          to: schedule.recipientEmail,
          subject: template.subject,
          html: template.html,
          text: template.text,
          attachments: [
            {
              filename,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ],
        });

        await reportScheduleRepository.updateById(schedule.userId, String(schedule._id), {
          $set: { lastRunAt: now, nextRunAt, lastStatus: 'sent' },
        });

        await notificationService.notify(schedule.userId, {
          type: 'system',
          title: `Scheduled report sent: ${report.title}`,
          body: `Your ${schedule.frequency} PDF report for ${report.period.label} was emailed to ${schedule.recipientEmail}.`,
          link: ROUTES.REPORTS,
          severity: 'success',
          dedupeKey: `report-schedule:${String(schedule._id)}:${now.toISOString().slice(0, 10)}`,
        });

        sent += 1;
      } catch (error) {
        failed += 1;
        if (!(error instanceof ExternalServiceError)) {
          logger.error('Scheduled report cron failed', {
            scheduleId: String(schedule._id),
            error,
          });
        }
        await reportScheduleRepository.updateById(schedule.userId, String(schedule._id), {
          $set: { lastRunAt: now, nextRunAt, lastStatus: 'failed' },
        });
      }
    }

    return { processed: due.length, sent, failed };
  }

  // -------------------------------------------------------------------------
  // Expiring Signed Read-Only Share Links
  // -------------------------------------------------------------------------

  async listShareLinks(userId: string): Promise<ReportShareLinkDTO[]> {
    const docs = await reportShareLinkRepository.listByUser(userId);
    return docs.map((doc) => toShareLinkDTO(doc));
  }

  async createShareLink(userId: string, input: CreateShareLinkInput): Promise<ReportShareLinkDTO> {
    const activeCount = await reportShareLinkRepository.countActiveByUser(userId);
    if (activeCount >= REPORT_LIMITS.MAX_SHARE_LINKS_PER_USER) {
      throw new ConflictError(
        `Maximum of ${REPORT_LIMITS.MAX_SHARE_LINKS_PER_USER} active share links reached. Revoke an old link first.`,
      );
    }

    let config = input.config ?? reportConfigSchema.parse({});
    let reportType: ReportType = input.reportType;
    if (input.savedReportId) {
      const saved = await savedReportRepository.findById(userId, input.savedReportId);
      if (!saved) throw new NotFoundError('Saved report not found');
      config = input.config ?? reportConfigSchema.parse(saved.config ?? {});
      reportType = saved.reportType;
    }

    const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);
    const nonce = crypto.randomBytes(16).toString('hex');

    const signedToken = await new SignJWT({
      purpose: 'report_share',
      uid: userId,
      rt: reportType,
      nonce,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(getSigningKey());

    const tokenHash = hashString(signedToken);

    const created = await reportShareLinkRepository.create(userId, {
      tokenHash,
      title: input.title,
      reportType,
      config,
      expiresAt,
      revokedAt: null,
      viewCount: 0,
    });

    return toShareLinkDTO(created, signedToken);
  }

  async revokeShareLink(userId: string, id: string): Promise<{ id: string; revoked: boolean }> {
    const updated = await reportShareLinkRepository.updateById(userId, id, {
      $set: { revokedAt: new Date() },
    });
    if (!updated) throw new NotFoundError('Share link not found');
    return { id, revoked: true };
  }

  /**
   * Verifies an expiring signed read-only report token and returns the scoped report result.
   * Never exposes user emails, credentials, or raw database records outside the report payload.
   */
  async resolveSharedReport(token: string): Promise<{
    title: string;
    expiresAt: string;
    report: ReportResultDTO;
  }> {
    let payload: Record<string, unknown>;
    try {
      const verified = await jwtVerify(token, getSigningKey(), { algorithms: ['HS256'] });
      payload = verified.payload as Record<string, unknown>;
    } catch {
      throw new UnauthorizedError('This shared report link is invalid or has expired.');
    }

    if (payload.purpose !== 'report_share' || typeof payload.uid !== 'string') {
      throw new UnauthorizedError('Invalid shared report token.');
    }

    const tokenHash = hashString(token);
    const shareDoc = await reportShareLinkRepository.findActiveByTokenHash(tokenHash);
    if (!shareDoc || shareDoc.userId !== payload.uid) {
      throw new NotFoundError('This shared report link has been revoked or expired.');
    }

    const user = await UserModel.findOne({ _id: shareDoc.userId, deletedAt: null })
      .select('currency')
      .lean()
      .exec();
    const currency = (user?.currency || DEFAULT_CURRENCY) as CurrencyCode;

    const parsedConfig = reportConfigSchema.parse(shareDoc.config ?? {});
    const report = await this.executeWithCache(
      shareDoc.userId,
      currency,
      shareDoc.reportType,
      parsedConfig,
      shareDoc.title,
    );

    await reportShareLinkRepository.incrementViewCount(String(shareDoc._id));

    return {
      title: shareDoc.title,
      expiresAt: shareDoc.expiresAt.toISOString(),
      report: {
        ...report,
        // Strip private filter dropdown catalogs from read-only shared payloads
        filterOptions: { accounts: [], categories: [], tags: [] },
      },
    };
  }
}

export const reportsService = new ReportsService();
