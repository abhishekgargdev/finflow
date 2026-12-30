import crypto from 'node:crypto';
import type { ClientSession } from 'mongoose';
import { getEnv } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import { GROUP_LIMITS } from '@/constants/groups';
import { ROUTES } from '@/constants/routes';
import { buildGroupInviteTemplate, buildGroupReminderTemplate, sendEmail } from '@/lib/email';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { formatMoney } from '@/lib/money';
import { withTransaction } from '@/lib/mongoose';
import { cacheDelete } from '@/lib/redis';
import { accountRepository } from '@/modules/accounts/repository';
import { UserModel } from '@/modules/auth/model';
import { categoryRepository } from '@/modules/categories/repository';
import { expenseService } from '@/modules/expenses/service';
import {
  buildExpenseAuditDiff,
  computeMemberBalances,
  simplifyDebts,
} from '@/modules/groups/calculations';
import type {
  GroupActivityDocument,
  GroupDocument,
  GroupExpenseDocument,
  GroupMemberRecord,
  GroupSettlementDocument,
} from '@/modules/groups/model';
import {
  groupActivityRepository,
  groupExpenseRepository,
  groupRepository,
  groupSettlementRepository,
} from '@/modules/groups/repository';
import type {
  AcceptGroupInviteInput,
  AddGroupMemberInput,
  CreateGroupExpenseInput,
  CreateGroupInput,
  GroupActivityDTO,
  GroupBalancesDTO,
  GroupDetailResponse,
  GroupExpenseDTO,
  GroupMemberDTO,
  GroupSettlementDTO,
  GroupSummaryCardDTO,
  GroupsOverviewResponse,
  ListGroupExpensesQuery,
  ListGroupsQuery,
  MemberBalanceDTO,
  MirrorExpenseResponse,
  MirrorGroupExpenseInput,
  RecordSettlementInput,
  SendGroupReminderInput,
  SendReminderResponse,
  SimplifiedDebtDTO,
  UpdateGroupExpenseInput,
  UpdateGroupInput,
} from '@/modules/groups/schema';
import { NotificationService } from '@/modules/notifications/service';
import type { PaginationMeta, SessionUser } from '@/types/api';

function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateMemberId(): string {
  return `mem_${crypto.randomBytes(6).toString('hex')}`;
}

function isTransactionUnsupportedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('Transaction numbers are only allowed on a replica set') ||
    message.includes('Transaction is not supported')
  );
}

async function runAtomic<T>(work: (session?: ClientSession) => Promise<T>): Promise<T> {
  try {
    return await withTransaction((session) => work(session));
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      logger.warn('MongoDB standalone instance detected; executing group write sequentially');
      return work(undefined);
    }
    throw error;
  }
}

function toMemberDTO(member: GroupMemberRecord): GroupMemberDTO {
  return {
    memberId: member.memberId,
    userId: member.userId ?? null,
    email: member.email ?? null,
    name: member.name,
    status: member.status,
    joinedAt: member.joinedAt ? new Date(member.joinedAt).toISOString() : null,
  };
}

function resolveUserMemberId(group: GroupDocument, user: SessionUser): string | null {
  const lowerEmail = user.email.trim().toLowerCase();
  const byUser = group.members.find((m) => m.userId === user.id);
  if (byUser) return byUser.memberId;
  const byEmail = group.members.find((m) => m.email && m.email.toLowerCase() === lowerEmail);
  return byEmail?.memberId ?? null;
}

function computeBalancesDTO(
  group: GroupDocument,
  expenses: readonly GroupExpenseDocument[],
  settlements: readonly GroupSettlementDocument[],
): GroupBalancesDTO {
  const memberIds = group.members.map((m) => m.memberId);
  const memberMap = new Map(group.members.map((m) => [m.memberId, m]));

  const computed = computeMemberBalances(memberIds, expenses, settlements);
  const memberBalances: MemberBalanceDTO[] = computed
    .map((row) => {
      const m = memberMap.get(row.memberId);
      return {
        memberId: row.memberId,
        name: m?.name ?? 'Member',
        email: m?.email ?? null,
        status: m?.status ?? 'guest',
        paidMinor: row.paidMinor,
        owedMinor: row.owedMinor,
        settledOutMinor: row.settledOutMinor,
        settledInMinor: row.settledInMinor,
        netBalanceMinor: row.netBalanceMinor,
      };
    })
    .sort((a, b) => b.netBalanceMinor - a.netBalanceMinor || a.name.localeCompare(b.name));

  const transfers = simplifyDebts(memberBalances);
  const simplifiedDebts: SimplifiedDebtDTO[] = transfers.map((t) => {
    const from = memberMap.get(t.fromMemberId);
    const to = memberMap.get(t.toMemberId);
    return {
      fromMemberId: t.fromMemberId,
      fromName: from?.name ?? 'Member',
      fromEmail: from?.email ?? null,
      toMemberId: t.toMemberId,
      toName: to?.name ?? 'Member',
      amountMinor: t.amountMinor,
    };
  });

  const totalSpentMinor = expenses.reduce((sum, e) => sum + Math.trunc(e.amount), 0);
  const totalSettledMinor = settlements.reduce((sum, s) => sum + Math.trunc(s.amount), 0);

  return {
    groupId: String(group._id),
    currency: group.currency,
    totalSpentMinor,
    totalSettledMinor,
    unsettledCount: simplifiedDebts.length,
    members: memberBalances,
    simplifiedDebts,
  };
}

function toGroupExpenseDTO(
  doc: GroupExpenseDocument,
  userId: string,
  myMemberId: string | null,
): GroupExpenseDTO {
  const mySplit = myMemberId ? (doc.splits.find((s) => s.memberId === myMemberId)?.amount ?? 0) : 0;
  const mirror = doc.mirroredBy?.find((m) => m.userId === userId) ?? null;

  return {
    id: String(doc._id),
    groupId: doc.groupId,
    title: doc.title,
    amount: Math.trunc(doc.amount),
    currency: doc.currency,
    paidBy: doc.paidBy.map((p) => ({ memberId: p.memberId, amount: Math.trunc(p.amount) })),
    splitType: doc.splitType,
    splits: doc.splits.map((s) => ({
      memberId: s.memberId,
      amount: Math.trunc(s.amount),
      percentage: s.percentage,
      shares: s.shares,
    })),
    category: doc.category,
    date: new Date(doc.date).toISOString(),
    notes: doc.notes ?? '',
    receipt: doc.receipt ?? null,
    myShareMinor: Math.trunc(mySplit),
    mirroredExpenseId: mirror?.personalExpenseId ?? null,
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function toSettlementDTO(
  doc: GroupSettlementDocument,
  memberNameMap: Map<string, string>,
): GroupSettlementDTO {
  return {
    id: String(doc._id),
    groupId: doc.groupId,
    from: doc.from,
    fromName: memberNameMap.get(doc.from) ?? 'Member',
    to: doc.to,
    toName: memberNameMap.get(doc.to) ?? 'Member',
    amount: Math.trunc(doc.amount),
    currency: doc.currency,
    date: new Date(doc.date).toISOString(),
    method: doc.method,
    notes: doc.notes ?? '',
    isPartial: Boolean(doc.isPartial),
    recordedBy: doc.recordedBy,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

function toActivityDTO(doc: GroupActivityDocument): GroupActivityDTO {
  return {
    id: String(doc._id),
    groupId: doc.groupId,
    action: doc.action,
    actorUserId: doc.actorUserId,
    actorName: doc.actorName,
    summary: doc.summary,
    entityId: doc.entityId ?? null,
    changes: Array.isArray(doc.changes) ? doc.changes : [],
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

async function invalidateGroupCaches(group: GroupDocument): Promise<void> {
  const keys = new Set<string>([
    CACHE_KEYS.GROUP_BALANCES(String(group._id)),
    CACHE_KEYS.GROUPS_LIST(group.createdBy),
    CACHE_KEYS.DASHBOARD_SUMMARY(group.createdBy),
  ]);

  for (const member of group.members) {
    if (member.userId) {
      keys.add(CACHE_KEYS.GROUPS_LIST(member.userId));
      keys.add(CACHE_KEYS.DASHBOARD_SUMMARY(member.userId));
    }
  }

  await cacheDelete(...keys);
}

function getAppBaseUrl(): string {
  const env = getEnv();
  return (env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

async function trySendInviteEmail(params: {
  inviterName: string;
  inviteeName: string;
  inviteeEmail: string;
  groupName: string;
  rawToken: string;
}): Promise<{ sent: boolean; note: string }> {
  const inviteUrl = `${getAppBaseUrl()}${ROUTES.GROUPS}?invite=${encodeURIComponent(params.rawToken)}`;
  const template = buildGroupInviteTemplate({
    inviterName: params.inviterName,
    inviteeName: params.inviteeName,
    groupName: params.groupName,
    inviteUrl,
  });

  try {
    await sendEmail({
      to: params.inviteeEmail,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
    return { sent: true, note: 'Invitation email delivered.' };
  } catch (error) {
    logger.warn('Group invite email skipped or failed (SMTP may not be configured)', {
      groupName: params.groupName,
      error,
    });
    return {
      sent: false,
      note: 'Member added as invited (configure SMTP env vars to deliver email automatically).',
    };
  }
}

export class GroupsService {
  async listGroups(
    user: SessionUser,
    query: ListGroupsQuery,
  ): Promise<{ data: GroupsOverviewResponse; pagination: PaginationMeta }> {
    const { items: groups, total } = await groupRepository.findAccessibleGroups(
      user.id,
      user.email,
      {
        search: query.search,
        page: query.page,
        limit: query.limit,
      },
    );

    const groupIds = groups.map((g) => String(g._id));
    const [allExpenses, allSettlements] = await Promise.all([
      groupExpenseRepository.findAllForGroups(groupIds),
      groupSettlementRepository.findAllForGroups(groupIds),
    ]);

    const expensesByGroup = new Map<string, GroupExpenseDocument[]>();
    for (const exp of allExpenses) {
      const list = expensesByGroup.get(exp.groupId) ?? [];
      list.push(exp);
      expensesByGroup.set(exp.groupId, list);
    }

    const settlementsByGroup = new Map<string, GroupSettlementDocument[]>();
    for (const st of allSettlements) {
      const list = settlementsByGroup.get(st.groupId) ?? [];
      list.push(st);
      settlementsByGroup.set(st.groupId, list);
    }

    let youOweMinor = 0;
    let owedToYouMinor = 0;
    let unsettledCount = 0;

    const cards: GroupSummaryCardDTO[] = groups.map((group) => {
      const gid = String(group._id);
      const exps = expensesByGroup.get(gid) ?? [];
      const sets = settlementsByGroup.get(gid) ?? [];
      const balances = computeBalancesDTO(group, exps, sets);
      const myMemberId = resolveUserMemberId(group, user);
      const myBalance = myMemberId
        ? (balances.members.find((m) => m.memberId === myMemberId)?.netBalanceMinor ?? 0)
        : 0;

      if (myBalance > 0) {
        owedToYouMinor += myBalance;
        unsettledCount += 1;
      } else if (myBalance < 0) {
        youOweMinor += Math.abs(myBalance);
        unsettledCount += 1;
      }

      return {
        id: gid,
        name: group.name,
        icon: group.icon,
        color: group.color,
        currency: group.currency,
        createdBy: group.createdBy,
        members: group.members.map(toMemberDTO),
        expenseCount: exps.length,
        totalSpentMinor: balances.totalSpentMinor,
        myMemberId,
        myNetBalanceMinor: myBalance,
        unsettledCount: balances.unsettledCount,
        updatedAt: new Date(group.updatedAt).toISOString(),
      };
    });

    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      data: {
        items: cards,
        summary: {
          groupCount: total,
          youOweMinor,
          owedToYouMinor,
          netBalanceMinor: owedToYouMinor - youOweMinor,
          unsettledCount,
        },
      },
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1,
      },
    };
  }

  async createGroup(user: SessionUser, input: CreateGroupInput): Promise<GroupSummaryCardDTO> {
    const creatorEmail = user.email.trim().toLowerCase();
    const creatorMember: GroupMemberRecord = {
      memberId: generateMemberId(),
      userId: user.id,
      email: creatorEmail,
      name: user.name,
      status: 'active',
      inviteTokenHash: null,
      inviteExpiresAt: null,
      joinedAt: new Date(),
    };

    const members: GroupMemberRecord[] = [creatorMember];
    const seenEmails = new Set<string>([creatorEmail]);
    const pendingInviteEmails: Array<{ email: string; name: string; rawToken: string }> = [];

    for (const rawMember of input.members) {
      const normalizedEmail = rawMember.email ? rawMember.email.trim().toLowerCase() : null;
      if (normalizedEmail) {
        if (seenEmails.has(normalizedEmail)) continue;
        seenEmails.add(normalizedEmail);

        const existingUser = await UserModel.findOne({ email: normalizedEmail })
          .select({ _id: 1, name: 1 })
          .lean()
          .exec();

        const rawToken = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(
          Date.now() + GROUP_LIMITS.INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
        );

        members.push({
          memberId: generateMemberId(),
          userId: existingUser ? String(existingUser._id) : null,
          email: normalizedEmail,
          name: rawMember.name.trim(),
          status: existingUser ? 'active' : 'invited',
          inviteTokenHash: existingUser ? null : hashInviteToken(rawToken),
          inviteExpiresAt: existingUser ? null : expiresAt,
          joinedAt: existingUser ? new Date() : null,
        });

        if (!existingUser) {
          pendingInviteEmails.push({
            email: normalizedEmail,
            name: rawMember.name.trim(),
            rawToken,
          });
        }
      } else {
        members.push({
          memberId: generateMemberId(),
          userId: null,
          email: null,
          name: rawMember.name.trim(),
          status: 'guest',
          inviteTokenHash: null,
          inviteExpiresAt: null,
          joinedAt: new Date(),
        });
      }
    }

    const group = await runAtomic(async (session) => {
      const created = await groupRepository.create(
        {
          name: input.name,
          icon: input.icon,
          color: input.color,
          currency: input.currency,
          createdBy: user.id,
          members,
        },
        session,
      );

      await groupActivityRepository.create(
        {
          groupId: String(created._id),
          action: 'group_created',
          actorUserId: user.id,
          actorName: user.name,
          summary: `Created group "${created.name}" with ${created.members.length} member(s)`,
          entityId: String(created._id),
          changes: [],
        },
        session,
      );

      return created;
    });

    for (const inv of pendingInviteEmails) {
      await trySendInviteEmail({
        inviterName: user.name,
        inviteeName: inv.name,
        inviteeEmail: inv.email,
        groupName: group.name,
        rawToken: inv.rawToken,
      });
    }

    // Notify existing registered FinFlow users added to the group via NotificationService
    const registeredPeers = group.members.filter((m) => m.userId && m.userId !== user.id);
    await Promise.all(
      registeredPeers.map((peer) =>
        NotificationService.notify(peer.userId!, {
          type: 'group_invite',
          severity: 'info',
          title: `Added to "${group.name}"`,
          body: `${user.name} added you to the shared expense group "${group.name}".`,
          link: `${ROUTES.GROUPS}/${String(group._id)}`,
          dedupeKey: `group-invite:${String(group._id)}:${peer.userId}`,
          metadata: { groupId: String(group._id) },
        }).catch((err) =>
          logger.warn('Group invite notification failed', { groupId: String(group._id), err }),
        ),
      ),
    );

    await invalidateGroupCaches(group);

    return {
      id: String(group._id),
      name: group.name,
      icon: group.icon,
      color: group.color,
      currency: group.currency,
      createdBy: group.createdBy,
      members: group.members.map(toMemberDTO),
      expenseCount: 0,
      totalSpentMinor: 0,
      myMemberId: creatorMember.memberId,
      myNetBalanceMinor: 0,
      unsettledCount: 0,
      updatedAt: new Date(group.updatedAt).toISOString(),
    };
  }

  async getGroupDetail(user: SessionUser, groupId: string): Promise<GroupDetailResponse> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) {
      throw new NotFoundError('Group');
    }

    const [expenses, settlements, activities] = await Promise.all([
      groupExpenseRepository.findAllForGroups([groupId], 300),
      groupSettlementRepository.findAllForGroups([groupId], 300),
      groupActivityRepository.listByGroup(groupId, 60),
    ]);

    const balances = computeBalancesDTO(group, expenses, settlements);
    const myMemberId = resolveUserMemberId(group, user);
    const myNetBalanceMinor = myMemberId
      ? (balances.members.find((m) => m.memberId === myMemberId)?.netBalanceMinor ?? 0)
      : 0;
    const memberNameMap = new Map(group.members.map((m) => [m.memberId, m.name]));

    return {
      group: {
        id: String(group._id),
        name: group.name,
        icon: group.icon,
        color: group.color,
        currency: group.currency,
        createdBy: group.createdBy,
        members: group.members.map(toMemberDTO),
        expenseCount: expenses.length,
        totalSpentMinor: balances.totalSpentMinor,
        myMemberId,
        myNetBalanceMinor,
        unsettledCount: balances.unsettledCount,
        updatedAt: new Date(group.updatedAt).toISOString(),
      },
      balances,
      expenses: expenses.map((e) => toGroupExpenseDTO(e, user.id, myMemberId)),
      settlements: settlements.map((s) => toSettlementDTO(s, memberNameMap)),
      activities: activities.map(toActivityDTO),
    };
  }

  async updateGroup(
    user: SessionUser,
    groupId: string,
    input: UpdateGroupInput,
  ): Promise<GroupSummaryCardDTO> {
    const existing = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!existing) throw new NotFoundError('Group');

    const updated = await runAtomic(async (session) => {
      const next = await groupRepository.updateFields(groupId, input, session);
      if (!next) throw new NotFoundError('Group');

      await groupActivityRepository.create(
        {
          groupId,
          action: 'group_updated',
          actorUserId: user.id,
          actorName: user.name,
          summary: `Updated group settings for "${next.name}"`,
          entityId: groupId,
          changes:
            input.name && input.name !== existing.name
              ? [{ field: 'name', before: existing.name, after: input.name }]
              : [],
        },
        session,
      );

      return next;
    });

    await invalidateGroupCaches(updated);
    const detail = await this.getGroupDetail(user, groupId);
    return detail.group;
  }

  async deleteGroup(user: SessionUser, groupId: string): Promise<{ id: string; deleted: boolean }> {
    const existing = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!existing) throw new NotFoundError('Group');
    if (existing.createdBy !== user.id) {
      throw new ForbiddenError('Only the group creator can delete this group');
    }

    await groupRepository.softDelete(groupId);
    await invalidateGroupCaches(existing);
    return { id: groupId, deleted: true };
  }

  async addMember(
    user: SessionUser,
    groupId: string,
    input: AddGroupMemberInput,
  ): Promise<{ member: GroupMemberDTO; inviteSent: boolean; note: string }> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    if (group.members.length >= GROUP_LIMITS.MAX_MEMBERS_PER_GROUP) {
      throw new ValidationError(
        `A group cannot have more than ${GROUP_LIMITS.MAX_MEMBERS_PER_GROUP} members`,
      );
    }

    const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;
    if (
      normalizedEmail &&
      group.members.some((m) => m.email && m.email.toLowerCase() === normalizedEmail)
    ) {
      throw new ConflictError('A member with this email is already in the group');
    }

    let existingUserId: string | null = null;
    if (normalizedEmail) {
      const existingUser = await UserModel.findOne({ email: normalizedEmail })
        .select({ _id: 1 })
        .lean()
        .exec();
      existingUserId = existingUser ? String(existingUser._id) : null;
    }

    const rawToken =
      normalizedEmail && !existingUserId ? crypto.randomBytes(32).toString('hex') : null;
    const member: GroupMemberRecord = {
      memberId: generateMemberId(),
      userId: existingUserId,
      email: normalizedEmail,
      name: input.name.trim(),
      status: normalizedEmail ? (existingUserId ? 'active' : 'invited') : 'guest',
      inviteTokenHash: rawToken ? hashInviteToken(rawToken) : null,
      inviteExpiresAt: rawToken
        ? new Date(Date.now() + GROUP_LIMITS.INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000)
        : null,
      joinedAt: normalizedEmail && !existingUserId ? null : new Date(),
    };

    const updated = await runAtomic(async (session) => {
      const next = await groupRepository.addMember(groupId, member, session);
      if (!next) throw new NotFoundError('Group');

      await groupActivityRepository.create(
        {
          groupId,
          action: normalizedEmail ? 'member_invited' : 'member_added',
          actorUserId: user.id,
          actorName: user.name,
          summary: normalizedEmail
            ? `Invited ${member.name} (${normalizedEmail})`
            : `Added guest member ${member.name}`,
          entityId: member.memberId,
          changes: [],
        },
        session,
      );

      return next;
    });

    let inviteSent = false;
    let note = normalizedEmail ? 'Member added to group.' : 'Guest member added to group.';

    if (existingUserId && existingUserId !== user.id) {
      const res = await NotificationService.notify(existingUserId, {
        type: 'group_invite',
        severity: 'info',
        title: `Invited to "${updated.name}"`,
        body: `${user.name} added you to "${updated.name}" for shared expense tracking.`,
        link: `${ROUTES.GROUPS}/${groupId}`,
        dedupeKey: `group-invite:${groupId}:${existingUserId}`,
        metadata: { groupId },
      }).catch((err) => {
        logger.warn('Group member notification failed', { groupId, err });
        return null;
      });
      inviteSent = Boolean(res?.created);
      note = 'Member added and notified inside FinFlow.';
    } else if (normalizedEmail && input.sendInvite && rawToken) {
      const delivery = await trySendInviteEmail({
        inviterName: user.name,
        inviteeName: member.name,
        inviteeEmail: normalizedEmail,
        groupName: updated.name,
        rawToken,
      });
      inviteSent = delivery.sent;
      note = delivery.note;
    }

    await invalidateGroupCaches(updated);

    return {
      member: toMemberDTO(member),
      inviteSent,
      note,
    };
  }

  async removeMember(
    user: SessionUser,
    groupId: string,
    memberId: string,
  ): Promise<{ removedMemberId: string }> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const target = group.members.find((m) => m.memberId === memberId);
    if (!target) throw new NotFoundError('Group member');
    if (target.userId === group.createdBy) {
      throw new ConflictError('The group creator cannot be removed');
    }

    const [expenses, settlements] = await Promise.all([
      groupExpenseRepository.findAllForGroups([groupId], 1000),
      groupSettlementRepository.findAllForGroups([groupId], 1000),
    ]);
    const balances = computeBalancesDTO(group, expenses, settlements);
    const targetBalance =
      balances.members.find((m) => m.memberId === memberId)?.netBalanceMinor ?? 0;

    if (targetBalance !== 0) {
      throw new ConflictError(
        `${target.name} still has an unsettled balance of ${formatMoney(Math.abs(targetBalance), { currency: group.currency })}. Settle up before removing.`,
      );
    }

    const updated = await runAtomic(async (session) => {
      const next = await groupRepository.removeMember(groupId, memberId, session);
      if (!next) throw new NotFoundError('Group');

      await groupActivityRepository.create(
        {
          groupId,
          action: 'member_removed',
          actorUserId: user.id,
          actorName: user.name,
          summary: `Removed ${target.name} from the group`,
          entityId: memberId,
          changes: [],
        },
        session,
      );

      return next;
    });

    await invalidateGroupCaches(updated);
    return { removedMemberId: memberId };
  }

  async acceptInvite(
    user: SessionUser,
    input: AcceptGroupInviteInput,
  ): Promise<{ groupId: string; groupName: string }> {
    const tokenHash = hashInviteToken(input.token);
    const group = await groupRepository.findByInviteTokenHash(tokenHash);
    if (!group) {
      throw new NotFoundError('Group invitation');
    }

    const memberIndex = group.members.findIndex((m) => m.inviteTokenHash === tokenHash);
    if (memberIndex === -1) {
      throw new NotFoundError('Group invitation');
    }

    const target = group.members[memberIndex];
    if (target.inviteExpiresAt && new Date(target.inviteExpiresAt).getTime() < Date.now()) {
      throw new ValidationError('This group invite link has expired');
    }

    const nextMembers = group.members.map((m, idx) =>
      idx === memberIndex
        ? {
            ...m,
            userId: user.id,
            email: user.email.trim().toLowerCase(),
            name: m.name || user.name,
            status: 'active' as const,
            inviteTokenHash: null,
            inviteExpiresAt: null,
            joinedAt: new Date(),
          }
        : m,
    );

    const updated = await runAtomic(async (session) => {
      const next = await groupRepository.updateFields(
        String(group._id),
        { members: nextMembers },
        session,
      );
      if (!next) throw new NotFoundError('Group');

      await groupActivityRepository.create(
        {
          groupId: String(group._id),
          action: 'member_joined',
          actorUserId: user.id,
          actorName: user.name,
          summary: `${user.name} accepted the invitation and joined the group`,
          entityId: target.memberId,
          changes: [],
        },
        session,
      );

      return next;
    });

    await invalidateGroupCaches(updated);
    return { groupId: String(updated._id), groupName: updated.name };
  }

  async listExpenses(
    user: SessionUser,
    groupId: string,
    query: ListGroupExpensesQuery,
  ): Promise<{ items: GroupExpenseDTO[]; pagination: PaginationMeta }> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const { items, total } = await groupExpenseRepository.listByGroup(groupId, {
      search: query.search,
      category: query.category,
      page: query.page,
      limit: query.limit,
    });
    const myMemberId = resolveUserMemberId(group, user);
    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      items: items.map((doc) => toGroupExpenseDTO(doc, user.id, myMemberId)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1,
      },
    };
  }

  async createExpense(
    user: SessionUser,
    groupId: string,
    input: CreateGroupExpenseInput,
  ): Promise<GroupExpenseDTO> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const validMemberIds = new Set(group.members.map((m) => m.memberId));
    for (const payer of input.paidBy) {
      if (!validMemberIds.has(payer.memberId)) {
        throw new ValidationError('Payer must be a member of this group');
      }
    }
    for (const split of input.splits) {
      if (!validMemberIds.has(split.memberId)) {
        throw new ValidationError('Every split participant must be a member of this group');
      }
    }

    const created = await runAtomic(async (session) => {
      const expense = await groupExpenseRepository.create(
        {
          groupId,
          title: input.title,
          amount: input.amount,
          currency: group.currency,
          paidBy: input.paidBy,
          splitType: input.splitType,
          splits: input.splits,
          category: input.category,
          date: new Date(input.date),
          notes: input.notes,
          receipt: input.receipt ?? null,
          mirroredBy: [],
          createdBy: user.id,
          updatedBy: user.id,
        },
        session,
      );

      await groupActivityRepository.create(
        {
          groupId,
          action: 'expense_created',
          actorUserId: user.id,
          actorName: user.name,
          summary: `Added "${expense.title}" (${formatMoney(expense.amount, { currency: group.currency })}, ${expense.splitType} split)`,
          entityId: String(expense._id),
          changes: [],
        },
        session,
      );

      return expense;
    });

    await invalidateGroupCaches(group);
    return toGroupExpenseDTO(created, user.id, resolveUserMemberId(group, user));
  }

  async updateExpense(
    user: SessionUser,
    groupId: string,
    expenseId: string,
    input: UpdateGroupExpenseInput,
  ): Promise<GroupExpenseDTO> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const existing = await groupExpenseRepository.findById(groupId, expenseId);
    if (!existing) throw new NotFoundError('Group expense');

    const validMemberIds = new Set(group.members.map((m) => m.memberId));
    for (const payer of input.paidBy) {
      if (!validMemberIds.has(payer.memberId)) {
        throw new ValidationError('Payer must be a member of this group');
      }
    }
    for (const split of input.splits) {
      if (!validMemberIds.has(split.memberId)) {
        throw new ValidationError('Every split participant must be a member of this group');
      }
    }

    const diffs = buildExpenseAuditDiff(
      {
        title: existing.title,
        amount: existing.amount,
        splitType: existing.splitType,
        category: existing.category,
        date: new Date(existing.date).toISOString(),
        notes: existing.notes,
      },
      {
        title: input.title,
        amount: input.amount,
        splitType: input.splitType,
        category: input.category,
        date: new Date(input.date).toISOString(),
        notes: input.notes,
      },
    );

    const updated = await runAtomic(async (session) => {
      const next = await groupExpenseRepository.update(
        groupId,
        expenseId,
        {
          title: input.title,
          amount: input.amount,
          paidBy: input.paidBy,
          splitType: input.splitType,
          splits: input.splits,
          category: input.category,
          date: new Date(input.date),
          notes: input.notes,
          receipt: input.receipt ?? null,
          updatedBy: user.id,
        },
        session,
      );
      if (!next) throw new NotFoundError('Group expense');

      await groupActivityRepository.create(
        {
          groupId,
          action: 'expense_updated',
          actorUserId: user.id,
          actorName: user.name,
          summary: `Edited "${next.title}" (${formatMoney(next.amount, { currency: group.currency })})`,
          entityId: expenseId,
          changes: diffs,
        },
        session,
      );

      return next;
    });

    await invalidateGroupCaches(group);
    return toGroupExpenseDTO(updated, user.id, resolveUserMemberId(group, user));
  }

  async deleteExpense(
    user: SessionUser,
    groupId: string,
    expenseId: string,
  ): Promise<{ id: string; deleted: boolean }> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const existing = await groupExpenseRepository.findById(groupId, expenseId);
    if (!existing) throw new NotFoundError('Group expense');

    await runAtomic(async (session) => {
      await groupExpenseRepository.softDelete(groupId, expenseId, session);
      await groupActivityRepository.create(
        {
          groupId,
          action: 'expense_deleted',
          actorUserId: user.id,
          actorName: user.name,
          summary: `Deleted "${existing.title}" (${formatMoney(existing.amount, { currency: group.currency })})`,
          entityId: expenseId,
          changes: [
            { field: 'title', before: existing.title, after: 'deleted' },
            { field: 'amount', before: String(existing.amount), after: '0' },
          ],
        },
        session,
      );
    });

    await invalidateGroupCaches(group);
    return { id: expenseId, deleted: true };
  }

  /**
   * Mirrors the authenticated user's share of a group expense into their personal Expenses ledger,
   * linked by `groupExpenseId` and updating their chosen/default account balance atomically.
   */
  async mirrorExpenseToPersonal(
    user: SessionUser,
    groupId: string,
    expenseId: string,
    input: MirrorGroupExpenseInput,
  ): Promise<MirrorExpenseResponse> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const groupExpense = await groupExpenseRepository.findById(groupId, expenseId);
    if (!groupExpense) throw new NotFoundError('Group expense');

    const alreadyMirrored = groupExpense.mirroredBy?.find((m) => m.userId === user.id);
    if (alreadyMirrored) {
      throw new ConflictError('Your share is already mirrored to Personal Expenses');
    }

    const myMemberId = resolveUserMemberId(group, user);
    const myShare = myMemberId
      ? (groupExpense.splits.find((s) => s.memberId === myMemberId)?.amount ?? 0)
      : 0;

    if (myShare <= 0) {
      throw new ValidationError('You have no expense share to mirror for this item');
    }

    // Resolve accountId (prefer input -> default account -> first active account)
    let targetAccountId = input.accountId;
    if (!targetAccountId) {
      const accounts = await accountRepository.findAllForUser(user.id, { includeArchived: false });
      const preferred = accounts.find((a) => a.isDefault) ?? accounts[0];
      if (!preferred) {
        throw new ValidationError(
          'Create an active personal account first before mirroring group expenses',
        );
      }
      targetAccountId = String(preferred._id);
    }

    // Resolve categoryId (prefer input -> matching expense category name -> Other -> first expense category)
    let targetCategoryId = input.categoryId;
    if (!targetCategoryId) {
      const categories = await categoryRepository.findAllForTree(user.id, {
        type: 'expense',
        includeArchived: false,
      });
      const wanted = groupExpense.category.trim().toLowerCase();
      const matched =
        categories.find((c) => c.name.trim().toLowerCase() === wanted) ??
        categories.find((c) => c.name.trim().toLowerCase() === 'other') ??
        categories[0];

      if (!matched) {
        throw new ValidationError(
          'Seed or create an expense category first before mirroring group expenses',
        );
      }
      targetCategoryId = String(matched._id);
    }

    const personalResult = await expenseService.create(user.id, {
      accountId: targetAccountId,
      categoryId: targetCategoryId,
      subCategoryId: null,
      amount: Math.trunc(myShare),
      currency: group.currency,
      date: new Date(groupExpense.date),
      merchant: `${groupExpense.title} (${group.name})`,
      notes: groupExpense.notes
        ? `Mirrored from group "${group.name}": ${groupExpense.notes}`
        : `Mirrored share from group "${group.name}"`,
      tags: ['group-split'],
      paymentMethod: input.paymentMethod,
      attachments: groupExpense.receipt ? [groupExpense.receipt] : [],
      isRecurring: false,
      recurrenceRule: null,
      isSplit: true,
      groupExpenseId: expenseId,
    });

    try {
      await groupExpenseRepository.attachMirror(groupId, expenseId, {
        userId: user.id,
        personalExpenseId: personalResult.expense.id,
        mirroredAt: new Date(),
      });
    } catch (error) {
      // Compensate personal expense & account debit so retries never create duplicates
      await expenseService
        .remove(user.id, personalResult.expense.id)
        .catch((rollbackErr) =>
          logger.warn('Failed to roll back mirrored personal expense', { rollbackErr }),
        );
      throw error;
    }

    await groupActivityRepository.create({
      groupId,
      action: 'expense_mirrored',
      actorUserId: user.id,
      actorName: user.name,
      summary: `Mirrored personal share (${formatMoney(myShare, { currency: group.currency })}) of "${groupExpense.title}"`,
      entityId: expenseId,
      changes: [],
    });

    await invalidateGroupCaches(group);

    return {
      groupExpenseId: expenseId,
      personalExpenseId: personalResult.expense.id,
      amountMinor: Math.trunc(myShare),
      currency: group.currency,
      paymentMethod: input.paymentMethod,
    };
  }

  async getBalances(user: SessionUser, groupId: string): Promise<GroupBalancesDTO> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const [expenses, settlements] = await Promise.all([
      groupExpenseRepository.findAllForGroups([groupId], 1000),
      groupSettlementRepository.findAllForGroups([groupId], 1000),
    ]);

    return computeBalancesDTO(group, expenses, settlements);
  }

  async listSettlements(user: SessionUser, groupId: string): Promise<GroupSettlementDTO[]> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const settlements = await groupSettlementRepository.findAllForGroups([groupId], 300);
    const memberNameMap = new Map(group.members.map((m) => [m.memberId, m.name]));
    return settlements.map((s) => toSettlementDTO(s, memberNameMap));
  }

  async recordSettlement(
    user: SessionUser,
    groupId: string,
    input: RecordSettlementInput,
  ): Promise<GroupSettlementDTO> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const fromMember = group.members.find((m) => m.memberId === input.from);
    const toMember = group.members.find((m) => m.memberId === input.to);
    if (!fromMember || !toMember) {
      throw new ValidationError('Both settlement participants must belong to this group');
    }

    const currentBalances = await this.getBalances(user, groupId);
    const suggested = currentBalances.simplifiedDebts.find(
      (d) => d.fromMemberId === input.from && d.toMemberId === input.to,
    );
    const isPartial = suggested ? input.amount < suggested.amountMinor : false;

    const settlement = await runAtomic(async (session) => {
      const created = await groupSettlementRepository.create(
        {
          groupId,
          from: input.from,
          to: input.to,
          amount: input.amount,
          currency: group.currency,
          date: input.date ? new Date(input.date) : new Date(),
          method: input.method,
          notes: input.notes,
          isPartial,
          recordedBy: user.id,
        },
        session,
      );

      await groupActivityRepository.create(
        {
          groupId,
          action: 'settlement_recorded',
          actorUserId: user.id,
          actorName: user.name,
          summary: `Recorded ${isPartial ? 'partial ' : ''}settlement: ${fromMember.name} paid ${toMember.name} ${formatMoney(created.amount, { currency: group.currency })} via ${created.method.toUpperCase()}`,
          entityId: String(created._id),
          changes: [],
        },
        session,
      );

      return created;
    });

    await invalidateGroupCaches(group);

    // Notify the other participant if they have a FinFlow account
    const formattedSettlement = formatMoney(settlement.amount, { currency: group.currency });
    const recipientUserIds = [fromMember.userId, toMember.userId].filter(
      (uid): uid is string => Boolean(uid) && uid !== user.id,
    );
    await Promise.all(
      recipientUserIds.map((targetUserId) =>
        NotificationService.notify(targetUserId, {
          type: 'group_settlement',
          severity: 'success',
          title: `Settlement recorded in ${group.name}`,
          body: `${fromMember.name} paid ${toMember.name} ${formattedSettlement} via ${settlement.method.toUpperCase()}.`,
          link: `${ROUTES.GROUPS}/${groupId}`,
          dedupeKey: `group-settlement:${String(settlement._id)}:${targetUserId}`,
          metadata: { groupId, settlementId: String(settlement._id) },
        }).catch((err) => logger.warn('Group settlement notification failed', { groupId, err })),
      ),
    );

    const memberNameMap = new Map(group.members.map((m) => [m.memberId, m.name]));
    return toSettlementDTO(settlement, memberNameMap);
  }

  async sendReminder(
    user: SessionUser,
    groupId: string,
    input: SendGroupReminderInput,
  ): Promise<SendReminderResponse> {
    const group = await groupRepository.findAccessibleById(groupId, user.id, user.email);
    if (!group) throw new NotFoundError('Group');

    const debtor = group.members.find((m) => m.memberId === input.fromMemberId);
    const creditor = group.members.find((m) => m.memberId === input.toMemberId);
    if (!debtor || !creditor) {
      throw new ValidationError('Selected members do not belong to this group');
    }

    if (!debtor.email) {
      throw new ValidationError(
        `${debtor.name} is a guest member without an email address. Add an email to send reminders.`,
      );
    }

    const balances = await this.getBalances(user, groupId);
    const suggested = balances.simplifiedDebts.find(
      (d) => d.fromMemberId === debtor.memberId && d.toMemberId === creditor.memberId,
    );
    const amountMinor = input.amount ?? suggested?.amountMinor ?? 0;
    if (amountMinor <= 0) {
      throw new ValidationError(
        `No outstanding balance found from ${debtor.name} to ${creditor.name}`,
      );
    }

    const formattedAmount = formatMoney(amountMinor, { currency: group.currency });
    const groupUrl = `${getAppBaseUrl()}${ROUTES.GROUPS}/${groupId}`;
    const template = buildGroupReminderTemplate({
      senderName: user.name,
      recipientName: debtor.name,
      creditorName: creditor.name,
      groupName: group.name,
      formattedAmount,
      note: input.note,
      groupUrl,
    });

    let sent = false;
    let deliveryNote = 'Reminder delivered.';
    if (debtor.userId) {
      try {
        const res = await NotificationService.notify(debtor.userId, {
          type: 'group_settlement',
          severity: 'info',
          title: `Settlement reminder · ${group.name}`,
          body: `${user.name} reminded you to settle ${formattedAmount} with ${creditor.name}${input.note ? `: "${input.note}"` : '.'}`,
          link: `${ROUTES.GROUPS}/${groupId}`,
          emailTemplate: template,
          metadata: { groupId, amountMinor },
        });
        sent = res.delivery.inApp || res.delivery.email === 'sent' || res.delivery.push === 'sent';
        deliveryNote =
          res.delivery.email === 'sent'
            ? 'In-app alert and reminder email delivered.'
            : 'In-app notification delivered to member.';
      } catch (error) {
        logger.warn('Group settlement reminder notification failed', { groupId, error });
        deliveryNote = 'Reminder logged in group activity.';
      }
    } else {
      try {
        await sendEmail({
          to: debtor.email,
          subject: template.subject,
          html: template.html,
          text: template.text,
        });
        sent = true;
        deliveryNote = 'Reminder email delivered.';
      } catch (error) {
        logger.warn('Settlement reminder email skipped or failed (SMTP may not be configured)', {
          groupId,
          error,
        });
        deliveryNote =
          'Reminder logged in group activity (configure SMTP env vars to deliver email automatically).';
      }
    }

    await groupActivityRepository.create({
      groupId,
      action: 'reminder_sent',
      actorUserId: user.id,
      actorName: user.name,
      summary: `Sent settlement reminder to ${debtor.name} for ${formattedAmount} payable to ${creditor.name}`,
      entityId: debtor.memberId,
      changes: [],
    });

    return {
      sent,
      recipientEmail: debtor.email,
      recipientName: debtor.name,
      amountMinor,
      deliveryNote,
    };
  }
}

export const groupsService = new GroupsService();
