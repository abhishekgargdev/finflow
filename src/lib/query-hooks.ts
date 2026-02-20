'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseMutationOptions,
  type UseQueryOptions,
} from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/http';

export interface UseApiQueryOptions<TData>
  extends Omit<UseQueryOptions<TData, ApiError, TData, QueryKey>, 'queryKey' | 'queryFn'> {
  queryKey: QueryKey;
  queryFn: (ctx: { signal: AbortSignal }) => Promise<TData>;
}

/**
 * Standardized TanStack Query wrapper exposing consistent loading/fetching/refetching flags
 * and normalized ApiError typing.
 */
export function useApiQuery<TData>(options: UseApiQueryOptions<TData>) {
  const query = useQuery<TData, ApiError, TData, QueryKey>({
    ...options,
    queryKey: options.queryKey,
    queryFn: ({ signal }) => options.queryFn({ signal }),
  });

  return {
    data: query.data,
    error: query.error,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isRefetching: query.isRefetching,
    refetch: query.refetch,
    query,
  };
}

export interface UseApiMutationOptions<TData, TVariables, TContext = unknown>
  extends Omit<UseMutationOptions<TData, ApiError, TVariables, TContext>, 'mutationFn'> {
  mutationFn: (variables: TVariables) => Promise<TData>;
  /** Query keys to automatically invalidate upon success. */
  invalidateKeys?: QueryKey[];
  /** Optional toast shown automatically on success. */
  successToast?: string | { title: string; description?: string };
  /** Disable automatic error toast when handled inline (e.g., inside a ConfirmDialog). */
  suppressErrorToast?: boolean;
}

/**
 * Standardized mutation wrapper with automatic error toasts, optional success toasts,
 * and declarative cache invalidation.
 */
export function useApiMutation<TData, TVariables = void, TContext = unknown>(
  options: UseApiMutationOptions<TData, TVariables, TContext>,
) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const {
    mutationFn,
    invalidateKeys,
    successToast,
    suppressErrorToast = false,
    onSuccess,
    onError,
    ...rest
  } = options;

  const mutation = useMutation<TData, ApiError, TVariables, TContext>({
    ...rest,
    mutationFn,
    onSuccess: async (data, variables, onMutateResult, context) => {
      if (invalidateKeys && invalidateKeys.length > 0) {
        await Promise.all(
          invalidateKeys.map((key) => queryClient.invalidateQueries({ queryKey: key })),
        );
      }
      if (successToast) {
        if (typeof successToast === 'string') {
          toast({ variant: 'success', title: successToast });
        } else {
          toast({
            variant: 'success',
            title: successToast.title,
            description: successToast.description,
          });
        }
      }
      await onSuccess?.(data, variables, onMutateResult, context);
    },
    onError: (error, variables, onMutateResult, context) => {
      if (!suppressErrorToast) {
        toast({
          variant: 'error',
          title: 'Action failed',
          description: error.message || 'Please try again.',
        });
      }
      onError?.(error, variables, onMutateResult, context);
    },
  });

  return {
    data: mutation.data,
    error: mutation.error,
    isLoading: mutation.isPending,
    isPending: mutation.isPending,
    mutate: mutation.mutate,
    mutateAsync: mutation.mutateAsync,
    reset: mutation.reset,
    mutation,
  };
}

/**
 * Helper building optimistic cache update + automatic rollback callbacks for TanStack Query mutations.
 */
export function createOptimisticUpdater<TCache, TVariables>(
  queryClient: ReturnType<typeof useQueryClient>,
  queryKey: QueryKey,
  updater: (previous: TCache | undefined, variables: TVariables) => TCache | undefined,
) {
  return {
    onMutate: async (variables: TVariables): Promise<{ previous: TCache | undefined }> => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TCache>(queryKey);
      queryClient.setQueryData<TCache | undefined>(queryKey, (old) => updater(old, variables));
      return { previous };
    },
    onError: (_err: unknown, _vars: TVariables, context?: { previous: TCache | undefined }) => {
      if (context && context.previous !== undefined) {
        queryClient.setQueryData<TCache>(queryKey, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  };
}
