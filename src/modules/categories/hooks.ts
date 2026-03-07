'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import type { CategoryType } from '@/constants/categories';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import type {
  CategoryDTO,
  CategoryTreeResponse,
  CreateCategoryInput,
  CreateTagInput,
  DeleteCategoryResult,
  MergeCategoriesInput,
  MergeCategoryResult,
  TagDTO,
  UpdateCategoryInput,
  UpdateTagInput,
} from '@/modules/categories/schema';

export const categoryQueryKeys = {
  all: ['categories'] as const,
  tree: (params: { type?: CategoryType; includeArchived?: boolean; month?: string }) =>
    ['categories', 'tree', params] as const,
  tags: (search = '') => ['tags', search] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function useCategoryTreeQuery(params: {
  type?: CategoryType;
  includeArchived?: boolean;
  month?: string;
}) {
  return useQuery({
    queryKey: categoryQueryKeys.tree(params),
    queryFn: async () => {
      const result = await http.get<CategoryTreeResponse>(API_ROUTES.CATEGORIES_TREE, {
        params: {
          type: params.type,
          includeArchived: params.includeArchived,
          month: params.month,
        },
      });
      return result.data;
    },
  });
}

export function useCreateCategoryMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateCategoryInput) => {
      const result = await http.post<CategoryDTO>(API_ROUTES.CATEGORIES, input);
      return result.data;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Category created',
        description: `"${created.name}" is ready for tracking.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not create category',
        description: getErrorMessage(error, 'Please verify the details and try again.'),
      });
    },
  });
}

export function useUpdateCategoryMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateCategoryInput }) => {
      const result = await http.patch<CategoryDTO>(`${API_ROUTES.CATEGORIES}/${id}`, input);
      return result.data;
    },
    onMutate: async ({ id, input }) => {
      if (input.isArchived === undefined) return {};
      await queryClient.cancelQueries({ queryKey: categoryQueryKeys.all });
      const previous = queryClient.getQueriesData<CategoryTreeResponse>({
        queryKey: ['categories', 'tree'],
      });

      queryClient.setQueriesData<CategoryTreeResponse>(
        { queryKey: ['categories', 'tree'] },
        (current) => {
          if (!current) return current;
          return {
            ...current,
            nodes: current.nodes.map((node) => ({
              ...node,
              isArchived: node.id === id ? Boolean(input.isArchived) : node.isArchived,
              children: node.children.map((child) =>
                child.id === id ? { ...child, isArchived: Boolean(input.isArchived) } : child,
              ),
            })),
          };
        },
      );

      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        for (const [key, data] of context.previous) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({
        variant: 'error',
        title: 'Update failed',
        description: getErrorMessage(error, 'Could not save category changes.'),
      });
    },
    onSuccess: (updated, variables) => {
      queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
      if (variables.input.restore) {
        toast({
          variant: 'success',
          title: 'Category restored',
          description: `"${updated.name}" is active again.`,
        });
      } else if (variables.input.isArchived !== undefined) {
        toast({
          variant: 'success',
          title: variables.input.isArchived ? 'Category archived' : 'Category unarchived',
          description: `"${updated.name}" updated.`,
        });
      } else {
        toast({
          variant: 'success',
          title: 'Category updated',
          description: `Saved changes to "${updated.name}".`,
        });
      }
    },
  });
}

export function useDeleteCategoryMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const updateMutation = useUpdateCategoryMutation();

  return useMutation({
    mutationFn: async (params: {
      id: string;
      name: string;
      reassignToCategoryId?: string;
      archiveOnly?: boolean;
    }) => {
      const result = await http.delete<DeleteCategoryResult>(
        `${API_ROUTES.CATEGORIES}/${params.id}`,
        {
          params: {
            reassignToCategoryId: params.reassignToCategoryId,
            archiveOnly: params.archiveOnly,
          },
        },
      );
      return result.data;
    },
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
      if (result.action === 'archived') {
        toast({
          variant: 'success',
          title: 'Category archived',
          description: `"${variables.name}" has been hidden from new transactions.`,
        });
        return;
      }

      if (result.action === 'reassigned_and_deleted') {
        toast({
          variant: 'success',
          title: 'Category reassigned & deleted',
          description: `Moved ${result.reassignedTransactions} transaction(s) and ${result.reparentedSubcategories} subcategory(s).`,
        });
        return;
      }

      toast({
        variant: 'success',
        title: 'Category deleted',
        description: `"${variables.name}" was removed.`,
        actionLabel: 'Undo',
        onAction: () => {
          updateMutation.mutate({ id: result.categoryId, input: { restore: true } });
        },
      });
    },
    onError: (error) => {
      // Conflict (409 requiresAction) is handled interactively by SafeDeleteCategoryDialog.
      if (
        error instanceof HttpClientError &&
        error.status === 409 &&
        error.details?.requiresAction === 'reassign_or_archive'
      ) {
        return;
      }
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: getErrorMessage(error, 'Could not delete category.'),
      });
    },
  });
}

export function useMergeCategoriesMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: MergeCategoriesInput) => {
      const result = await http.post<MergeCategoryResult>(API_ROUTES.CATEGORIES_MERGE, input);
      return result.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Categories merged',
        description: `Reassigned ${result.reassignedTransactions} transaction(s) and ${result.reparentedSubcategories} subcategory(s).`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Merge failed',
        description: getErrorMessage(error, 'Could not merge selected categories.'),
      });
    },
  });
}

export function useSeedCategoriesMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      const result = await http.post<{ seededCount: number; skippedCount: number }>(
        API_ROUTES.CATEGORIES_SEED,
      );
      return result.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: categoryQueryKeys.all });
      toast({
        variant: 'success',
        title: 'Default categories seeded',
        description:
          result.seededCount > 0
            ? `Added ${result.seededCount} India default categories.`
            : 'All default categories are already present.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Seeding failed',
        description: getErrorMessage(error, 'Could not seed default categories.'),
      });
    },
  });
}

export function useTagsQuery(search = '') {
  return useQuery({
    queryKey: categoryQueryKeys.tags(search),
    queryFn: async () => {
      const result = await http.get<TagDTO[]>(API_ROUTES.TAGS, {
        params: { search: search || undefined, limit: 100 },
      });
      return result.data;
    },
  });
}

export function useCreateTagMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: CreateTagInput) => {
      const result = await http.post<TagDTO>(API_ROUTES.TAGS, input);
      return result.data;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      toast({
        variant: 'success',
        title: 'Tag created',
        description: `Added #${created.name}.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not create tag',
        description: getErrorMessage(error, 'Please try a different tag name.'),
      });
    },
  });
}

export function useUpdateTagMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateTagInput }) => {
      const result = await http.patch<TagDTO>(`${API_ROUTES.TAGS}/${id}`, input);
      return result.data;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      toast({
        variant: 'success',
        title: 'Tag updated',
        description: `Saved #${updated.name}.`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not update tag',
        description: getErrorMessage(error, 'Tag update failed.'),
      });
    },
  });
}

export function useDeleteTagMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const result = await http.delete<{ tagId: string }>(`${API_ROUTES.TAGS}/${id}`);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      toast({
        variant: 'success',
        title: 'Tag removed',
        description: 'Detached from linked transactions.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not remove tag',
        description: getErrorMessage(error, 'Tag deletion failed.'),
      });
    },
  });
}
