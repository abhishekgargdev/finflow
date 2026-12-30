import type { ClientSession, QueryFilter } from 'mongoose';
import { BaseRepository, type PaginatedResult } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import { ImportJobModel, type ImportJobDocument } from './model';
import type { ListImportJobsQuery } from './schema';

class ImportJobRepository extends BaseRepository<ImportJobDocument> {
  constructor() {
    super(ImportJobModel);
  }

  async listJobs(
    userId: string,
    query: ListImportJobsQuery,
  ): Promise<PaginatedResult<ImportJobDocument>> {
    const filter: QueryFilter<ImportJobDocument> = {};
    if (query.targetType) {
      filter.targetType = query.targetType;
    }
    if (query.status) {
      filter.status = query.status;
    }

    return this.findPaginated(userId, {
      filter,
      page: query.page,
      limit: query.limit,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  }

  async markUndone(
    userId: string,
    jobId: string,
    session?: ClientSession,
  ): Promise<ImportJobDocument | null> {
    await connectToDatabase();
    return this.model
      .findOneAndUpdate(
        { _id: jobId, userId, deletedAt: null, status: { $ne: 'undone' } },
        { $set: { status: 'undone', undoneAt: new Date() } },
        { returnDocument: 'after', session },
      )
      .lean<ImportJobDocument>()
      .exec();
  }
}

export const importJobRepository = new ImportJobRepository();
