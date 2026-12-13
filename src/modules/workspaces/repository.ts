import type { ClientSession } from 'mongoose';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  WorkspaceMemberModel,
  WorkspaceModel,
  type WorkspaceDocument,
  type WorkspaceMemberDocument,
} from '@/modules/workspaces/model';

class WorkspaceRepository extends BaseRepository<WorkspaceDocument> {
  constructor() {
    super(WorkspaceModel, {
      allowedSortFields: ['name', 'createdAt', 'updatedAt'],
      requireWorkspace: false,
    });
  }

  async findActiveById(workspaceId: string, session?: ClientSession): Promise<WorkspaceDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({ _id: workspaceId, deletedAt: null })
      .session(session ?? null)
      .lean<WorkspaceDocument>()
      .exec();
  }

  async createWorkspace(
    data: {
      name: string;
      ownerId: string;
      baseCurrency: WorkspaceDocument['baseCurrency'];
      timezone: string;
      monthStartDay: number;
      weekStartsOn: WorkspaceDocument['weekStartsOn'];
      financialYearStartMonth: number;
    },
    session?: ClientSession,
  ): Promise<WorkspaceDocument> {
    await connectToDatabase();
    const doc = new this.model({
      ...data,
      userId: data.ownerId,
      createdBy: data.ownerId,
      updatedBy: data.ownerId,
      deletedAt: null,
      version: 1,
    });
    const saved = await doc.save(session ? { session } : undefined);
    return saved.toObject() as WorkspaceDocument;
  }

  async updateWorkspaceWithVersion(
    workspaceId: string,
    actorUserId: string,
    expectedVersion: number,
    updates: Partial<
      Pick<
        WorkspaceDocument,
        'name' | 'baseCurrency' | 'timezone' | 'monthStartDay' | 'weekStartsOn' | 'financialYearStartMonth'
      >
    >,
    session?: ClientSession,
  ): Promise<WorkspaceDocument> {
    return this.updateByIdWithVersion(
      { userId: actorUserId },
      workspaceId,
      expectedVersion,
      { $set: updates },
      session,
      'Workspace',
    );
  }
}

class WorkspaceMemberRepository extends BaseRepository<WorkspaceMemberDocument> {
  constructor() {
    super(WorkspaceMemberModel, {
      allowedSortFields: ['createdAt', 'role'],
      requireWorkspace: false,
    });
  }

  async findPrimaryActiveMembership(
    userId: string,
    preferredWorkspaceId?: string,
    session?: ClientSession,
  ): Promise<WorkspaceMemberDocument | null> {
    await connectToDatabase();
    if (preferredWorkspaceId) {
      const preferred = await this.model
        .findOne({
          userId,
          workspaceId: preferredWorkspaceId,
          status: 'active',
          deletedAt: null,
        })
        .session(session ?? null)
        .lean<WorkspaceMemberDocument>()
        .exec();
      if (preferred) return preferred;
    }

    return this.model
      .findOne({
        userId,
        status: 'active',
        deletedAt: null,
      })
      .sort({ createdAt: 1 })
      .session(session ?? null)
      .lean<WorkspaceMemberDocument>()
      .exec();
  }

  async createMembership(
    data: {
      workspaceId: string;
      userId: string;
      role: WorkspaceMemberDocument['role'];
      status: WorkspaceMemberDocument['status'];
      invitedBy: string | null;
    },
    session?: ClientSession,
  ): Promise<WorkspaceMemberDocument> {
    await connectToDatabase();
    const doc = new this.model({
      ...data,
      createdBy: data.invitedBy ?? data.userId,
      updatedBy: data.userId,
      deletedAt: null,
      version: 1,
    });
    const saved = await doc.save(session ? { session } : undefined);
    return saved.toObject() as WorkspaceMemberDocument;
  }
}

export const workspaceRepository = new WorkspaceRepository();
export const workspaceMemberRepository = new WorkspaceMemberRepository();
