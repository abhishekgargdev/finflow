'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import type { AiProviderName } from '@/constants/advisor';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import type {
  AiSettingsDTO,
  ConversationDetailDTO,
  ConversationDTO,
  CreateGoalInput,
  GenerateInsightsInput,
  GoalDTO,
  InsightDTO,
  MessageDTO,
  UpdateAiSettingsInput,
  UpdateGoalInput,
  WhatIfResultDTO,
  WhatIfSimulationInput,
} from './schema';

export const ADVISOR_QUERY_KEYS = {
  all: ['advisor'] as const,
  conversations: () => [...ADVISOR_QUERY_KEYS.all, 'conversations'] as const,
  conversationDetail: (id: string) => [...ADVISOR_QUERY_KEYS.all, 'conversation', id] as const,
  insights: (filters?: Record<string, unknown>) =>
    [...ADVISOR_QUERY_KEYS.all, 'insights', filters ?? {}] as const,
  goals: (status?: string) => [...ADVISOR_QUERY_KEYS.all, 'goals', status ?? 'all'] as const,
  settings: () => [...ADVISOR_QUERY_KEYS.all, 'settings'] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function useConversationsQuery(enabled = true) {
  return useQuery({
    queryKey: ADVISOR_QUERY_KEYS.conversations(),
    enabled,
    queryFn: async () => {
      const res = await http.get<ConversationDTO[]>(API_ROUTES.AI_CONVERSATIONS, {
        params: { page: 1, limit: 30 },
      });
      return res.data;
    },
  });
}

export function useConversationDetailQuery(conversationId: string | null) {
  return useQuery({
    queryKey: ADVISOR_QUERY_KEYS.conversationDetail(conversationId ?? 'none'),
    enabled: Boolean(conversationId),
    queryFn: async () => {
      const res = await http.get<ConversationDetailDTO>(
        `${API_ROUTES.AI_CONVERSATIONS}/${conversationId}`,
      );
      return res.data;
    },
  });
}

export function useDeleteConversationMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      await http.delete(`${API_ROUTES.AI_CONVERSATIONS}/${id}`);
      return id;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.conversations() });
      toast({ variant: 'success', title: 'Conversation removed' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not delete conversation',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useInsightsQuery(params?: {
  includeDismissed?: boolean;
  category?: string;
  severity?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ADVISOR_QUERY_KEYS.insights(params),
    queryFn: async () => {
      const res = await http.get<{ items: InsightDTO[]; disclaimer: string }>(
        API_ROUTES.AI_INSIGHTS,
        { params },
      );
      return res.data;
    },
  });
}

export function useGenerateInsightsMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: Partial<GenerateInsightsInput> = {}) => {
      const res = await http.post<{
        items: InsightDTO[];
        aiEnriched: boolean;
        disclaimer: string;
      }>(API_ROUTES.AI_INSIGHTS_GENERATE, {
        useAiEnrichment: payload.useAiEnrichment ?? true,
        forceRefresh: payload.forceRefresh ?? true,
      });
      return res.data;
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.all });
      toast({
        variant: 'success',
        title: 'Insights refreshed',
        description: data.aiEnriched
          ? `Generated ${data.items.length} AI-refined insights from your numbers.`
          : `Generated ${data.items.length} deterministic insights from your ledger.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not refresh insights',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useDismissInsightMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, dismissed }: { id: string; dismissed: boolean }) => {
      const res = await http.patch<InsightDTO>(`${API_ROUTES.AI_INSIGHTS}/${id}`, { dismissed });
      return res.data;
    },
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.all });
      toast({
        variant: 'info',
        title: vars.dismissed ? 'Insight dismissed' : 'Insight restored',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update insight',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useGoalsQuery(status?: string) {
  return useQuery({
    queryKey: ADVISOR_QUERY_KEYS.goals(status),
    queryFn: async () => {
      const res = await http.get<GoalDTO[]>(API_ROUTES.GOALS, {
        params: { status, page: 1, limit: 30 },
      });
      return res.data;
    },
  });
}

export function useCreateGoalMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateGoalInput) => {
      const res = await http.post<GoalDTO>(API_ROUTES.GOALS, input);
      return res.data;
    },
    onSuccess: (goal) => {
      void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.all });
      toast({ variant: 'success', title: `Goal "${goal.name}" created` });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not create goal',
        description: getErrorMessage(error, 'Please review your inputs.'),
      });
    },
  });
}

export function useUpdateGoalMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateGoalInput }) => {
      const res = await http.patch<GoalDTO>(`${API_ROUTES.GOALS}/${id}`, data);
      return res.data;
    },
    onSuccess: (goal) => {
      void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.all });
      toast({ variant: 'success', title: `Goal "${goal.name}" updated` });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update goal',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useDeleteGoalMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      await http.delete(`${API_ROUTES.GOALS}/${id}`);
      return id;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.all });
      toast({ variant: 'success', title: 'Goal deleted' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not delete goal',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export function useGenerateGoalPlanMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (goalId: string) => {
      const res = await http.post<GoalDTO>(`${API_ROUTES.GOALS}/${goalId}/plan`, {}, {
        timeoutMs: 30_000,
      });
      return res.data;
    },
    onSuccess: (goal) => {
      void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.all });
      toast({
        variant: 'success',
        title: 'AI monthly plan ready',
        description: `Updated savings roadmap for ${goal.name}.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not generate AI plan',
        description: getErrorMessage(error, 'Verify AI is enabled and configured.'),
      });
    },
  });
}

export function useWhatIfSimulationMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: WhatIfSimulationInput) => {
      const res = await http.post<WhatIfResultDTO>(API_ROUTES.AI_SIMULATE, input, {
        timeoutMs: 30_000,
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.settings() });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Simulation failed',
        description: getErrorMessage(error, 'Check your simulation inputs and try again.'),
      });
    },
  });
}

export function useAiSettingsQuery() {
  return useQuery({
    queryKey: ADVISOR_QUERY_KEYS.settings(),
    queryFn: async () => {
      const res = await http.get<AiSettingsDTO>(API_ROUTES.AI_SETTINGS);
      return res.data;
    },
    retry: false,
  });
}

export function useUpdateAiSettingsMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: UpdateAiSettingsInput) => {
      const res = await http.patch<AiSettingsDTO>(API_ROUTES.AI_SETTINGS, input);
      return res.data;
    },
    onSuccess: (settings) => {
      queryClient.setQueryData(ADVISOR_QUERY_KEYS.settings(), settings);
      toast({
        variant: 'success',
        title: settings.aiEnabled ? 'AI Advisor enabled' : 'AI Advisor turned off',
        description: settings.aiEnabled
          ? 'PII-stripped financial coaching is active.'
          : 'No data will be sent to external AI providers.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update AI preference',
        description: getErrorMessage(error, 'Please try again.'),
      });
    },
  });
}

export interface StreamingChatState {
  messages: MessageDTO[];
  conversationId: string | null;
  streamingText: string;
  streamingProvider: AiProviderName | null;
  isStreaming: boolean;
  errorMessage: string | null;
}

/**
 * Manages Server-Sent Events (SSE) streaming chat against POST /api/ai/chat via http.streamPost.
 */
export function useAdvisorChatStream(pageContext: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const abortRef = useRef<AbortController | null>(null);

  const [state, setState] = useState<StreamingChatState>({
    messages: [],
    conversationId: null,
    streamingText: '',
    streamingProvider: null,
    isStreaming: false,
    errorMessage: null,
  });

  const loadMessages = useCallback((conversationId: string | null, messages: MessageDTO[]) => {
    abortRef.current?.abort();
    setState({
      messages,
      conversationId,
      streamingText: '',
      streamingProvider: null,
      isStreaming: false,
      errorMessage: null,
    });
  }, []);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    setState((prev) => ({
      ...prev,
      isStreaming: false,
    }));
  }, []);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (trimmed.length < 2 || state.isStreaming) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const optimisticUserMsg: MessageDTO = {
        id: `temp-user-${Date.now()}`,
        conversationId: state.conversationId ?? 'pending',
        role: 'user',
        content: trimmed,
        structured: null,
        provider: null,
        model: null,
        disclaimer: null,
        createdAt: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        messages: [...prev.messages, optimisticUserMsg],
        streamingText: '',
        streamingProvider: null,
        isStreaming: true,
        errorMessage: null,
      }));

      let resolvedConversationId = state.conversationId;

      try {
        await http.streamPost<Record<string, unknown>>(
          API_ROUTES.AI_CHAT,
          {
            conversationId: state.conversationId ?? undefined,
            message: trimmed,
            pageContext,
          },
          {
            signal: controller.signal,
            onEvent: (eventName, payload) => {
              if (eventName === 'meta') {
                const cid = String(payload.conversationId ?? '');
                resolvedConversationId = cid || resolvedConversationId;
                setState((prev) => ({
                  ...prev,
                  conversationId: resolvedConversationId,
                }));
              } else if (eventName === 'delta') {
                const delta = String(payload.delta ?? '');
                const provider = (payload.provider as AiProviderName | undefined) ?? null;
                setState((prev) => ({
                  ...prev,
                  streamingText: prev.streamingText + delta,
                  streamingProvider: provider ?? prev.streamingProvider,
                }));
              } else if (eventName === 'done') {
                const assistantMsg = payload.message as MessageDTO | undefined;
                const cid = String(payload.conversationId ?? resolvedConversationId ?? '');
                resolvedConversationId = cid || resolvedConversationId;
                setState((prev) => ({
                  ...prev,
                  conversationId: resolvedConversationId,
                  messages: assistantMsg ? [...prev.messages, assistantMsg] : prev.messages,
                  streamingText: '',
                  isStreaming: false,
                }));
              } else if (eventName === 'error') {
                const msg = String(payload.message ?? 'AI stream interrupted');
                setState((prev) => ({
                  ...prev,
                  isStreaming: false,
                  streamingText: '',
                  errorMessage: msg,
                }));
                toast({ variant: 'error', title: 'Advisor error', description: msg });
              }
            },
          },
        );

        void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.conversations() });
        void queryClient.invalidateQueries({ queryKey: ADVISOR_QUERY_KEYS.settings() });
        if (resolvedConversationId) {
          void queryClient.invalidateQueries({
            queryKey: ADVISOR_QUERY_KEYS.conversationDetail(resolvedConversationId),
          });
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const msg = getErrorMessage(error, 'Could not reach AI Advisor.');
        setState((prev) => ({
          ...prev,
          isStreaming: false,
          streamingText: '',
          errorMessage: msg,
        }));
        toast({ variant: 'error', title: 'AI Advisor unavailable', description: msg });
      }
    },
    [pageContext, queryClient, state.conversationId, state.isStreaming, toast],
  );

  return {
    ...state,
    sendMessage,
    stopStreaming,
    loadMessages,
  };
}
