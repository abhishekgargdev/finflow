'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import type { FeedbackType, HelpCategory } from '@/constants/support';
import { http, HttpClientError } from '@/lib/http';
import type {
  FeedbackDTO,
  HelpArticlesResponseDTO,
  HelpVoteInput,
  HelpVoteResultDTO,
  WhatsNewResponseDTO,
} from './schema';

export const supportKeys = {
  all: ['support'] as const,
  helpArticles: (params: { q?: string; category?: HelpCategory; slug?: string }) =>
    ['support', 'help-articles', params] as const,
  releases: () => ['support', 'releases'] as const,
};

export function useHelpArticlesQuery(
  params: { q?: string; category?: HelpCategory; slug?: string } = {},
  options: { initialData?: HelpArticlesResponseDTO } = {},
) {
  return useQuery({
    queryKey: supportKeys.helpArticles(params),
    queryFn: async () => {
      const res = await http.get<HelpArticlesResponseDTO>(API_ROUTES.HELP_ARTICLES, {
        params: {
          q: params.q || undefined,
          category: params.category || undefined,
          slug: params.slug || undefined,
        },
      });
      return res.data;
    },
    initialData: options.initialData,
    staleTime: 60_000,
  });
}

export function useHelpVoteMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: HelpVoteInput) => {
      const res = await http.post<HelpVoteResultDTO>(API_ROUTES.HELP_VOTE, input);
      return res.data;
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: ['support', 'help-articles'] });
      const previousQueries = queryClient.getQueriesData<HelpArticlesResponseDTO>({
        queryKey: ['support', 'help-articles'],
      });

      const applyOptimistic = (
        data: HelpArticlesResponseDTO | undefined,
      ): HelpArticlesResponseDTO | undefined => {
        if (!data) return data;
        const nextVote: 'yes' | 'no' = input.helpful ? 'yes' : 'no';

        const patchArticle = <T extends HelpArticlesResponseDTO['articles'][number]>(
          article: T,
        ): T => {
          if (article.slug !== input.slug) return article;
          let helpfulCount = article.helpfulCount;
          let notHelpfulCount = article.notHelpfulCount;

          if (article.userVote === 'yes') helpfulCount = Math.max(0, helpfulCount - 1);
          if (article.userVote === 'no') notHelpfulCount = Math.max(0, notHelpfulCount - 1);

          if (nextVote === 'yes') helpfulCount += 1;
          else notHelpfulCount += 1;

          return {
            ...article,
            userVote: nextVote,
            helpfulCount,
            notHelpfulCount,
          };
        };

        return {
          ...data,
          articles: data.articles.map(patchArticle),
          activeArticle: data.activeArticle ? patchArticle(data.activeArticle) : null,
        };
      };

      for (const [key, value] of previousQueries) {
        queryClient.setQueryData<HelpArticlesResponseDTO>(key, applyOptimistic(value));
      }

      return { previousQueries };
    },
    onError: (error, _input, context) => {
      if (context?.previousQueries) {
        for (const [key, value] of context.previousQueries) {
          queryClient.setQueryData(key, value);
        }
      }
      const message =
        error instanceof HttpClientError ? error.message : 'Could not save your feedback vote.';
      toast({ variant: 'error', title: 'Vote failed', description: message });
    },
    onSuccess: (result) => {
      toast({
        variant: 'success',
        title: result.userVote === 'yes' ? 'Glad that helped' : 'Thanks for letting us know',
        description: 'Your article rating has been saved.',
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['support', 'help-articles'] });
    },
  });
}

export interface SubmitFeedbackClientInput {
  type: FeedbackType;
  message: string;
  currentPage: string;
  appVersion: string;
  screenshot?: File | null;
}

export function useSubmitFeedbackMutation() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: SubmitFeedbackClientInput) => {
      if (input.screenshot) {
        const formData = new FormData();
        formData.append('type', input.type);
        formData.append('message', input.message);
        formData.append('currentPage', input.currentPage);
        formData.append('appVersion', input.appVersion);
        formData.append('screenshot', input.screenshot);
        const res = await http.postFormData<FeedbackDTO>(API_ROUTES.FEEDBACK, formData);
        return res.data;
      }

      const res = await http.post<FeedbackDTO>(API_ROUTES.FEEDBACK, {
        type: input.type,
        message: input.message,
        currentPage: input.currentPage,
        appVersion: input.appVersion,
      });
      return res.data;
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Feedback sent',
        description: 'Thank you—your note has been recorded for the FinFlow team.',
      });
    },
    onError: (error) => {
      const message =
        error instanceof HttpClientError
          ? error.message
          : 'Could not submit feedback right now. Please try again.';
      toast({ variant: 'error', title: 'Submission failed', description: message });
    },
  });
}

export function useWhatsNewQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: supportKeys.releases(),
    queryFn: async () => {
      const res = await http.get<WhatsNewResponseDTO>(API_ROUTES.SUPPORT_RELEASES);
      return res.data;
    },
    enabled: options.enabled ?? true,
    staleTime: 10 * 60_000,
  });
}
