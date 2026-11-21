import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  FeedbackModel,
  HelpArticleVoteModel,
  type FeedbackDocument,
  type HelpArticleVoteDocument,
} from './model';

export interface ArticleVoteAggregate {
  slug: string;
  helpfulCount: number;
  notHelpfulCount: number;
}

class HelpVoteRepository extends BaseRepository<HelpArticleVoteDocument> {
  constructor() {
    super(HelpArticleVoteModel, {
      allowedSortFields: ['createdAt', 'updatedAt', 'slug'],
      defaultSortField: 'updatedAt',
    });
  }

  async findUserVotes(userId: string): Promise<Map<string, boolean>> {
    await connectToDatabase();
    const docs = await this.model
      .find({ userId, deletedAt: null })
      .select({ slug: 1, helpful: 1 })
      .lean<Array<{ slug: string; helpful: boolean }>>()
      .exec();

    const map = new Map<string, boolean>();
    for (const doc of docs) {
      map.set(doc.slug, doc.helpful);
    }
    return map;
  }

  async aggregateCountsBySlug(slugs?: readonly string[]): Promise<Map<string, ArticleVoteAggregate>> {
    await connectToDatabase();
    const match: Record<string, unknown> = { deletedAt: null };
    if (slugs && slugs.length > 0) {
      match.slug = { $in: [...slugs] };
    }

    const rows = await this.model
      .aggregate<{
        _id: string;
        helpfulCount: number;
        notHelpfulCount: number;
      }>([
        { $match: match },
        {
          $group: {
            _id: '$slug',
            helpfulCount: { $sum: { $cond: ['$helpful', 1, 0] } },
            notHelpfulCount: { $sum: { $cond: ['$helpful', 0, 1] } },
          },
        },
      ])
      .exec();

    const map = new Map<string, ArticleVoteAggregate>();
    for (const row of rows) {
      map.set(row._id, {
        slug: row._id,
        helpfulCount: row.helpfulCount,
        notHelpfulCount: row.notHelpfulCount,
      });
    }
    return map;
  }

  async upsertVote(userId: string, slug: string, helpful: boolean): Promise<HelpArticleVoteDocument> {
    await connectToDatabase();
    const doc = await this.model
      .findOneAndUpdate(
        { userId, slug },
        { $set: { helpful, deletedAt: null } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      )
      .lean<HelpArticleVoteDocument>()
      .exec();

    return doc;
  }
}

class FeedbackRepository extends BaseRepository<FeedbackDocument> {
  constructor() {
    super(FeedbackModel, {
      allowedSortFields: ['createdAt', 'updatedAt', 'status', 'type'],
      defaultSortField: 'createdAt',
    });
  }

  async markEmailSent(userId: string, id: string, sentAt: Date): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne({ _id: id, userId }, { $set: { emailSentAt: sentAt } })
      .exec();
  }
}

export const helpVoteRepository = new HelpVoteRepository();
export const feedbackRepository = new FeedbackRepository();
