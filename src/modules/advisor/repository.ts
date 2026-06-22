import type { QueryFilter } from 'mongoose';
import type { InsightCategory, InsightSeverity } from '@/constants/advisor';
import { BaseRepository } from '@/lib/base-repository';
import {
  ConversationModel,
  GoalModel,
  InsightModel,
  MessageModel,
  type ConversationDocument,
  type GoalDocument,
  type InsightDocument,
  type MessageDocument,
} from './model';

class ConversationRepository extends BaseRepository<ConversationDocument> {
  constructor() {
    super(ConversationModel, {
      allowedSortFields: ['lastMessageAt'],
      defaultSortField: 'lastMessageAt',
    });
  }

  public async incrementMessageCount(
    userId: string,
    conversationId: string,
    delta = 1,
  ): Promise<void> {
    await this.model.updateOne(
      { _id: conversationId, userId, deletedAt: null },
      {
        $inc: { messageCount: delta },
        $set: { lastMessageAt: new Date() },
      },
    );
  }
}

class MessageRepository extends BaseRepository<MessageDocument> {
  constructor() {
    super(MessageModel);
  }

  public async listForConversation(
    userId: string,
    conversationId: string,
    limit = 60,
  ): Promise<MessageDocument[]> {
    return this.model
      .find({ userId, conversationId, deletedAt: null })
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean<MessageDocument[]>();
  }

  public async softDeleteForConversation(userId: string, conversationId: string): Promise<void> {
    await this.model.updateMany(
      { userId, conversationId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
    );
  }
}

class InsightRepository extends BaseRepository<InsightDocument> {
  constructor() {
    super(InsightModel, {
      allowedSortFields: ['generatedAt'],
      defaultSortField: 'generatedAt',
    });
  }

  public async listActive(
    userId: string,
    options: {
      includeDismissed?: boolean;
      category?: InsightCategory;
      severity?: InsightSeverity;
      limit?: number;
    },
  ): Promise<InsightDocument[]> {
    const filter: QueryFilter<InsightDocument> = {
      userId,
      deletedAt: null,
    };
    if (!options.includeDismissed) {
      filter.dismissedAt = null;
    }
    if (options.category) {
      filter.category = options.category;
    }
    if (options.severity) {
      filter.severity = options.severity;
    }

    return this.model
      .find(filter)
      .sort({ generatedAt: -1, createdAt: -1 })
      .limit(options.limit ?? 12)
      .lean<InsightDocument[]>();
  }

  public async upsertByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
    data: Partial<InsightDocument>,
  ): Promise<InsightDocument> {
    const updated = await this.model
      .findOneAndUpdate(
        { userId, idempotencyKey },
        {
          $set: {
            ...data,
            userId,
            idempotencyKey,
            deletedAt: null,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .lean<InsightDocument>();

    return updated;
  }

  public async setDismissed(
    userId: string,
    insightId: string,
    dismissed: boolean,
  ): Promise<InsightDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: insightId, userId, deletedAt: null },
        { $set: { dismissedAt: dismissed ? new Date() : null } },
        { new: true },
      )
      .lean<InsightDocument | null>();
  }
}

class GoalRepository extends BaseRepository<GoalDocument> {
  constructor() {
    super(GoalModel);
  }

  public async listAllActive(userId: string): Promise<GoalDocument[]> {
    return this.model
      .find({ userId, deletedAt: null, status: 'active' })
      .sort({ deadline: 1 })
      .limit(20)
      .lean<GoalDocument[]>();
  }
}

export const conversationRepository = new ConversationRepository();
export const messageRepository = new MessageRepository();
export const insightRepository = new InsightRepository();
export const goalRepository = new GoalRepository();
