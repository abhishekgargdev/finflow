import mongoose, { type ClientSession, type QueryFilter } from 'mongoose';
import { connectToDatabase } from '@/lib/mongoose';
import {
  GroupActivityModel,
  GroupExpenseModel,
  GroupModel,
  GroupSettlementModel,
  type GroupActivityDocument,
  type GroupDocument,
  type GroupExpenseDocument,
  type GroupMemberRecord,
  type GroupSettlementDocument,
} from '@/modules/groups/model';

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildUserAccessFilter(userId: string, userEmail?: string | null): QueryFilter<GroupDocument> {
  const orConditions: QueryFilter<GroupDocument>[] = [
    { createdBy: userId },
    { 'members.userId': userId },
  ];
  if (userEmail && userEmail.trim().length > 0) {
    orConditions.push({ 'members.email': userEmail.trim().toLowerCase() });
  }
  return {
    deletedAt: null,
    $or: orConditions,
  };
}

export class GroupRepository {
  async findAccessibleGroups(
    userId: string,
    userEmail: string | null | undefined,
    options: { search?: string; page: number; limit: number },
  ): Promise<{ items: GroupDocument[]; total: number }> {
    await connectToDatabase();
    const filter: QueryFilter<GroupDocument> = buildUserAccessFilter(userId, userEmail);

    if (options.search && options.search.trim().length > 0) {
      filter.name = { $regex: escapeRegex(options.search.trim()), $options: 'i' };
    }

    const skip = (options.page - 1) * options.limit;
    const [items, total] = await Promise.all([
      GroupModel.find(filter)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(options.limit)
        .lean<GroupDocument[]>()
        .exec(),
      GroupModel.countDocuments(filter).exec(),
    ]);

    return { items, total };
  }

  async findAllAccessibleGroups(
    userId: string,
    userEmail?: string | null,
    limit = 100,
  ): Promise<GroupDocument[]> {
    await connectToDatabase();
    return GroupModel.find(buildUserAccessFilter(userId, userEmail))
      .sort({ updatedAt: -1 })
      .limit(limit)
      .lean<GroupDocument[]>()
      .exec();
  }

  async findAccessibleById(
    groupId: string,
    userId: string,
    userEmail?: string | null,
    session?: ClientSession,
  ): Promise<GroupDocument | null> {
    if (!mongoose.Types.ObjectId.isValid(groupId)) return null;
    await connectToDatabase();
    const query = GroupModel.findOne({
      _id: groupId,
      ...buildUserAccessFilter(userId, userEmail),
    }).lean<GroupDocument | null>();
    if (session) query.session(session);
    return query.exec();
  }

  async findByInviteTokenHash(
    tokenHash: string,
    session?: ClientSession,
  ): Promise<GroupDocument | null> {
    await connectToDatabase();
    const query = GroupModel.findOne({
      deletedAt: null,
      'members.inviteTokenHash': tokenHash,
    }).lean<GroupDocument | null>();
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    payload: Omit<GroupDocument, '_id' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
    session?: ClientSession,
  ): Promise<GroupDocument> {
    await connectToDatabase();
    const [created] = await GroupModel.create([{ ...payload, deletedAt: null }], { session });
    return created.toObject() as GroupDocument;
  }

  async updateFields(
    groupId: string,
    updates: Partial<Pick<GroupDocument, 'name' | 'icon' | 'color' | 'currency' | 'members'>>,
    session?: ClientSession,
  ): Promise<GroupDocument | null> {
    if (!mongoose.Types.ObjectId.isValid(groupId)) return null;
    await connectToDatabase();
    return GroupModel.findOneAndUpdate(
      { _id: groupId, deletedAt: null },
      { $set: updates },
      { new: true, session },
    )
      .lean<GroupDocument | null>()
      .exec();
  }

  async addMember(
    groupId: string,
    member: GroupMemberRecord,
    session?: ClientSession,
  ): Promise<GroupDocument | null> {
    if (!mongoose.Types.ObjectId.isValid(groupId)) return null;
    await connectToDatabase();
    return GroupModel.findOneAndUpdate(
      { _id: groupId, deletedAt: null },
      { $push: { members: member } },
      { new: true, session },
    )
      .lean<GroupDocument | null>()
      .exec();
  }

  async removeMember(
    groupId: string,
    memberId: string,
    session?: ClientSession,
  ): Promise<GroupDocument | null> {
    if (!mongoose.Types.ObjectId.isValid(groupId)) return null;
    await connectToDatabase();
    return GroupModel.findOneAndUpdate(
      { _id: groupId, deletedAt: null },
      { $pull: { members: { memberId } } },
      { new: true, session },
    )
      .lean<GroupDocument | null>()
      .exec();
  }

  async softDelete(groupId: string, session?: ClientSession): Promise<boolean> {
    if (!mongoose.Types.ObjectId.isValid(groupId)) return false;
    await connectToDatabase();
    const res = await GroupModel.updateOne(
      { _id: groupId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { session },
    ).exec();
    return res.modifiedCount > 0;
  }
}

export class GroupExpenseRepository {
  async listByGroup(
    groupId: string,
    options: { search?: string; category?: string; page: number; limit: number },
  ): Promise<{ items: GroupExpenseDocument[]; total: number }> {
    await connectToDatabase();
    const filter: QueryFilter<GroupExpenseDocument> = {
      groupId,
      deletedAt: null,
    };

    if (options.search && options.search.trim().length > 0) {
      const pattern = { $regex: escapeRegex(options.search.trim()), $options: 'i' };
      filter.$or = [{ title: pattern }, { notes: pattern }, { category: pattern }];
    }
    if (options.category && options.category.trim().length > 0) {
      filter.category = options.category.trim();
    }

    const skip = (options.page - 1) * options.limit;
    const [items, total] = await Promise.all([
      GroupExpenseModel.find(filter)
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(options.limit)
        .lean<GroupExpenseDocument[]>()
        .exec(),
      GroupExpenseModel.countDocuments(filter).exec(),
    ]);

    return { items, total };
  }

  async findAllForGroups(groupIds: readonly string[], limit = 2000): Promise<GroupExpenseDocument[]> {
    if (groupIds.length === 0) return [];
    await connectToDatabase();
    return GroupExpenseModel.find({
      groupId: { $in: [...groupIds] },
      deletedAt: null,
    })
      .sort({ date: -1, createdAt: -1 })
      .limit(limit)
      .lean<GroupExpenseDocument[]>()
      .exec();
  }

  async findById(
    groupId: string,
    expenseId: string,
    session?: ClientSession,
  ): Promise<GroupExpenseDocument | null> {
    if (!mongoose.Types.ObjectId.isValid(expenseId)) return null;
    await connectToDatabase();
    const query = GroupExpenseModel.findOne({
      _id: expenseId,
      groupId,
      deletedAt: null,
    }).lean<GroupExpenseDocument | null>();
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    payload: Omit<GroupExpenseDocument, '_id' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
    session?: ClientSession,
  ): Promise<GroupExpenseDocument> {
    await connectToDatabase();
    const [created] = await GroupExpenseModel.create([{ ...payload, deletedAt: null }], {
      session,
    });
    return created.toObject() as GroupExpenseDocument;
  }

  async update(
    groupId: string,
    expenseId: string,
    updates: Partial<
      Pick<
        GroupExpenseDocument,
        'title' | 'amount' | 'paidBy' | 'splitType' | 'splits' | 'category' | 'date' | 'notes' | 'receipt' | 'updatedBy'
      >
    >,
    session?: ClientSession,
  ): Promise<GroupExpenseDocument | null> {
    if (!mongoose.Types.ObjectId.isValid(expenseId)) return null;
    await connectToDatabase();
    return GroupExpenseModel.findOneAndUpdate(
      { _id: expenseId, groupId, deletedAt: null },
      { $set: updates },
      { new: true, session },
    )
      .lean<GroupExpenseDocument | null>()
      .exec();
  }

  async attachMirror(
    groupId: string,
    expenseId: string,
    record: { userId: string; personalExpenseId: string; mirroredAt: Date },
    session?: ClientSession,
  ): Promise<void> {
    if (!mongoose.Types.ObjectId.isValid(expenseId)) return;
    await connectToDatabase();
    await GroupExpenseModel.updateOne(
      { _id: expenseId, groupId, deletedAt: null },
      { $push: { mirroredBy: record } },
      { session },
    ).exec();
  }

  async softDelete(groupId: string, expenseId: string, session?: ClientSession): Promise<boolean> {
    if (!mongoose.Types.ObjectId.isValid(expenseId)) return false;
    await connectToDatabase();
    const res = await GroupExpenseModel.updateOne(
      { _id: expenseId, groupId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { session },
    ).exec();
    return res.modifiedCount > 0;
  }
}

export class GroupSettlementRepository {
  async findAllForGroups(
    groupIds: readonly string[],
    limit = 2000,
  ): Promise<GroupSettlementDocument[]> {
    if (groupIds.length === 0) return [];
    await connectToDatabase();
    return GroupSettlementModel.find({
      groupId: { $in: [...groupIds] },
      deletedAt: null,
    })
      .sort({ date: -1, createdAt: -1 })
      .limit(limit)
      .lean<GroupSettlementDocument[]>()
      .exec();
  }

  async create(
    payload: Omit<GroupSettlementDocument, '_id' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
    session?: ClientSession,
  ): Promise<GroupSettlementDocument> {
    await connectToDatabase();
    const [created] = await GroupSettlementModel.create([{ ...payload, deletedAt: null }], {
      session,
    });
    return created.toObject() as GroupSettlementDocument;
  }
}

export class GroupActivityRepository {
  async listByGroup(groupId: string, limit = 50): Promise<GroupActivityDocument[]> {
    await connectToDatabase();
    return GroupActivityModel.find({ groupId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<GroupActivityDocument[]>()
      .exec();
  }

  async create(
    payload: Omit<GroupActivityDocument, '_id' | 'createdAt' | 'updatedAt'>,
    session?: ClientSession,
  ): Promise<GroupActivityDocument> {
    await connectToDatabase();
    const [created] = await GroupActivityModel.create([payload], { session });
    return created.toObject() as GroupActivityDocument;
  }
}

export const groupRepository = new GroupRepository();
export const groupExpenseRepository = new GroupExpenseRepository();
export const groupSettlementRepository = new GroupSettlementRepository();
export const groupActivityRepository = new GroupActivityRepository();
