'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import { dashboardQueryKeys } from '@/modules/dashboard/hooks';
import type {
  AcceptGroupInviteInput,
  AddGroupMemberInput,
  CreateGroupExpenseInput,
  CreateGroupInput,
  GroupDetailResponse,
  GroupExpenseDTO,
  GroupMemberDTO,
  GroupSettlementDTO,
  GroupSummaryCardDTO,
  GroupsOverviewResponse,
  MirrorExpenseResponse,
  MirrorGroupExpenseInput,
  RecordSettlementInput,
  SendGroupReminderInput,
  SendReminderResponse,
  UpdateGroupExpenseInput,
  UpdateGroupInput,
} from '@/modules/groups/schema';

export const groupsQueryKeys = {
  all: ['groups'] as const,
  list: (search = '') => ['groups', 'list', search] as const,
  detail: (groupId: string) => ['groups', 'detail', groupId] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function useGroupsQuery(search = '') {
  return useQuery({
    queryKey: groupsQueryKeys.list(search),
    staleTime: 30_000,
    queryFn: async () => {
      const res = await http.get<GroupsOverviewResponse>(API_ROUTES.GROUPS, {
        params: { search: search.trim() || undefined, limit: 50 },
      });
      return res.data;
    },
  });
}

export function useGroupDetailQuery(groupId: string) {
  return useQuery({
    queryKey: groupsQueryKeys.detail(groupId),
    enabled: Boolean(groupId),
    staleTime: 20_000,
    queryFn: async () => {
      const res = await http.get<GroupDetailResponse>(`${API_ROUTES.GROUPS}/${groupId}`);
      return res.data;
    },
  });
}

export function useCreateGroupMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateGroupInput) => {
      const res = await http.post<GroupSummaryCardDTO>(API_ROUTES.GROUPS, input);
      return res.data;
    },
    onSuccess: (group) => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      toast({
        variant: 'success',
        title: `Group "${group.name}" created`,
        description: `${group.members.length} member(s) ready for shared expenses.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not create group',
        description: getErrorMessage(error, 'Please check the form fields and try again.'),
      });
    },
  });
}

export function useUpdateGroupMutation(groupId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: UpdateGroupInput) => {
      const res = await http.patch<GroupSummaryCardDTO>(`${API_ROUTES.GROUPS}/${groupId}`, input);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      toast({ variant: 'success', title: 'Group updated' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update group',
        description: getErrorMessage(error, 'Try again in a moment.'),
      });
    },
  });
}

export function useDeleteGroupMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (groupId: string) => {
      const res = await http.delete<{ id: string; deleted: boolean }>(
        `${API_ROUTES.GROUPS}/${groupId}`,
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      toast({ variant: 'success', title: 'Group deleted' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not delete group',
        description: getErrorMessage(error, 'Only the group creator can delete a group.'),
      });
    },
  });
}

export function useAddGroupMemberMutation(groupId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: AddGroupMemberInput) => {
      const res = await http.post<{ member: GroupMemberDTO; inviteSent: boolean; note: string }>(
        `${API_ROUTES.GROUPS}/${groupId}/members`,
        input,
      );
      return res.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      toast({
        variant: 'success',
        title: `${result.member.name} added`,
        description: result.note,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not add member',
        description: getErrorMessage(error, 'Please verify the member details.'),
      });
    },
  });
}

export function useRemoveGroupMemberMutation(groupId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (memberId: string) => {
      const res = await http.delete<{ removedMemberId: string }>(
        `${API_ROUTES.GROUPS}/${groupId}/members`,
        { params: { memberId } },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      toast({ variant: 'success', title: 'Member removed from group' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not remove member',
        description: getErrorMessage(error, 'Member may still have an unsettled balance.'),
      });
    },
  });
}

export function useAcceptGroupInviteMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: AcceptGroupInviteInput) => {
      const res = await http.post<{ groupId: string; groupName: string }>(
        API_ROUTES.GROUPS_ACCEPT_INVITE,
        input,
      );
      return res.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      toast({
        variant: 'success',
        title: `Joined "${result.groupName}"`,
        description: 'You can now view balances and add shared expenses.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not accept invite',
        description: getErrorMessage(error, 'The invitation link may be invalid or expired.'),
      });
    },
  });
}

export function useCreateGroupExpenseMutation(groupId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateGroupExpenseInput) => {
      const res = await http.post<GroupExpenseDTO>(
        `${API_ROUTES.GROUPS}/${groupId}/expenses`,
        input,
      );
      return res.data;
    },
    onSuccess: (exp) => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      toast({
        variant: 'success',
        title: `Added "${exp.title}"`,
        description: 'Group balances and simplified settlements updated.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not add expense',
        description: getErrorMessage(error, 'Ensure split amounts sum exactly to total.'),
      });
    },
  });
}

export function useUpdateGroupExpenseMutation(groupId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      expenseId,
      input,
    }: {
      expenseId: string;
      input: UpdateGroupExpenseInput;
    }) => {
      const res = await http.patch<GroupExpenseDTO>(
        `${API_ROUTES.GROUPS}/${groupId}/expenses/${expenseId}`,
        input,
      );
      return res.data;
    },
    onSuccess: (exp) => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      toast({
        variant: 'success',
        title: `Updated "${exp.title}"`,
        description: 'Audit trail entry recorded.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update expense',
        description: getErrorMessage(error, 'Please verify the split amounts.'),
      });
    },
  });
}

export function useDeleteGroupExpenseMutation(groupId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (expenseId: string) => {
      const res = await http.delete<{ id: string; deleted: boolean }>(
        `${API_ROUTES.GROUPS}/${groupId}/expenses/${expenseId}`,
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Expense removed',
        description: 'Deletion logged in group activity and balances recalculated.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not delete expense',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useMirrorGroupExpenseMutation(groupId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      expenseId,
      input,
    }: {
      expenseId: string;
      input?: MirrorGroupExpenseInput;
    }) => {
      const res = await http.post<MirrorExpenseResponse>(
        `${API_ROUTES.GROUPS}/${groupId}/expenses/${expenseId}/mirror`,
        input ?? { paymentMethod: 'upi' },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Mirrored to Personal Expenses',
        description: 'Your share was logged and linked via groupExpenseId.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not mirror expense',
        description: getErrorMessage(error, 'Ensure you have an active personal account and category.'),
      });
    },
  });
}

export function useRecordSettlementMutation(groupId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: RecordSettlementInput) => {
      const res = await http.post<GroupSettlementDTO>(
        `${API_ROUTES.GROUPS}/${groupId}/settle`,
        input,
      );
      return res.data;
    },
    onSuccess: (settlement) => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      toast({
        variant: 'success',
        title: settlement.isPartial ? 'Partial settlement recorded' : 'Settlement recorded',
        description: `${settlement.fromName} paid ${settlement.toName}.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not record settlement',
        description: getErrorMessage(error, 'Please verify the settlement details.'),
      });
    },
  });
}

export function useSendReminderMutation(groupId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: SendGroupReminderInput) => {
      const res = await http.post<SendReminderResponse>(
        `${API_ROUTES.GROUPS}/${groupId}/remind`,
        input,
      );
      return res.data;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: groupsQueryKeys.detail(groupId) });
      toast({
        variant: res.sent ? 'success' : 'info',
        title: `Reminder for ${res.recipientName}`,
        description: res.deliveryNote,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not send reminder',
        description: getErrorMessage(error, 'Member needs a valid email address.'),
      });
    },
  });
}
