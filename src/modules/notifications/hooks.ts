'use client';

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import {
  NOTIFICATION_LIMITS,
  type NotificationSeverity,
  type NotificationType,
} from '@/constants/notifications';
import { API_ROUTES } from '@/constants/routes';
import { http, HttpClientError } from '@/lib/http';
import type { NotificationDTO, NotificationListResponse } from './schema';

export interface NotificationFilterParams {
  tab: 'all' | 'unread';
  type?: NotificationType;
  severity?: NotificationSeverity;
  search?: string;
}

export const NOTIFICATION_QUERY_KEYS = {
  all: ['notifications'] as const,
  dropdown: () => ['notifications', 'dropdown'] as const,
  list: (filters: NotificationFilterParams) => ['notifications', 'list', filters] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/**
 * Fetches latest notifications + unread count for the top-bar bell dropdown.
 * Pairs with SSE real-time updates and falls back to 30s background polling.
 */
export function useNotificationsDropdownQuery(enabled = true) {
  return useQuery({
    queryKey: NOTIFICATION_QUERY_KEYS.dropdown(),
    queryFn: async () => {
      const res = await http.get<NotificationListResponse>(API_ROUTES.NOTIFICATIONS, {
        params: { tab: 'all', limit: NOTIFICATION_LIMITS.DROPDOWN_LIMIT },
      });
      return res.data;
    },
    enabled,
    staleTime: 15_000,
    refetchInterval: NOTIFICATION_LIMITS.POLL_INTERVAL_MS,
  });
}

/**
 * Cursor-paginated infinite query for the full /notifications inbox page.
 */
export function useNotificationsInfiniteQuery(filters: NotificationFilterParams) {
  return useInfiniteQuery({
    queryKey: NOTIFICATION_QUERY_KEYS.list(filters),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const res = await http.get<NotificationListResponse>(API_ROUTES.NOTIFICATIONS, {
        params: {
          tab: filters.tab,
          type: filters.type,
          severity: filters.severity,
          search: filters.search?.trim() || undefined,
          cursor: pageParam,
          limit: NOTIFICATION_LIMITS.DEFAULT_PAGE_SIZE,
        },
      });
      return res.data;
    },
    getNextPageParam: (lastPage) => (lastPage.hasMore ? (lastPage.nextCursor ?? undefined) : undefined),
    staleTime: 15_000,
  });
}

/**
 * Connects to Server-Sent Events (`/api/notifications/stream`) for real-time unread
 * badge updates and incoming notifications, plus listens for Service Worker push messages.
 */
export function useNotificationStream(enabled = true): {
  connected: boolean;
  lastIncomingId: string | null;
} {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [lastIncomingId, setLastIncomingId] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return;
    }

    let source: EventSource | null = null;
    try {
      source = new EventSource(API_ROUTES.NOTIFICATIONS_STREAM, { withCredentials: true });
    } catch {
      return;
    }

    const handleReady = (event: MessageEvent) => {
      setConnected(true);
      try {
        const parsed = JSON.parse(event.data) as { unreadCount?: number };
        if (typeof parsed.unreadCount === 'number') {
          queryClient.setQueryData<NotificationListResponse | undefined>(
            NOTIFICATION_QUERY_KEYS.dropdown(),
            (prev) => (prev ? { ...prev, unreadCount: parsed.unreadCount! } : prev),
          );
        }
      } catch {
        // Ignore malformed SSE event payload
      }
    };

    const handleUnread = (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data) as { unreadCount?: number };
        if (typeof parsed.unreadCount === 'number') {
          const prevCount =
            queryClient.getQueryData<NotificationListResponse>(
              NOTIFICATION_QUERY_KEYS.dropdown(),
            )?.unreadCount ?? 0;
          if (parsed.unreadCount > prevCount) {
            void queryClient.invalidateQueries({ queryKey: NOTIFICATION_QUERY_KEYS.all });
          } else {
            queryClient.setQueryData<NotificationListResponse | undefined>(
              NOTIFICATION_QUERY_KEYS.dropdown(),
              (prev) => (prev ? { ...prev, unreadCount: parsed.unreadCount! } : prev),
            );
          }
        }
      } catch {
        // Ignore malformed SSE event payload
      }
    };

    const handleNotification = (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data) as {
          notification?: NotificationDTO;
          unreadCount?: number;
        };
        if (parsed.notification) {
          setLastIncomingId(parsed.notification.id);
          queryClient.setQueryData<NotificationListResponse | undefined>(
            NOTIFICATION_QUERY_KEYS.dropdown(),
            (prev) => {
              if (!prev) return prev;
              const deduped = [
                parsed.notification!,
                ...prev.items.filter((item) => item.id !== parsed.notification!.id),
              ].slice(0, NOTIFICATION_LIMITS.DROPDOWN_LIMIT);
              return {
                ...prev,
                items: deduped,
                unreadCount: parsed.unreadCount ?? prev.unreadCount + 1,
                total: prev.total + 1,
              };
            },
          );
          void queryClient.invalidateQueries({
            queryKey: ['notifications', 'list'],
          });
        }
      } catch {
        // Ignore malformed SSE event payload
      }
    };

    const handleError = () => {
      setConnected(false);
    };

    source.addEventListener('ready', handleReady as EventListener);
    source.addEventListener('unread_count', handleUnread as EventListener);
    source.addEventListener('notification', handleNotification as EventListener);
    source.onerror = handleError;

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && typeof event.data === 'object' && event.data.type === 'PUSH_RECEIVED') {
        void queryClient.invalidateQueries({ queryKey: NOTIFICATION_QUERY_KEYS.all });
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      source?.close();
      setConnected(false);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [enabled, queryClient]);

  return { connected, lastIncomingId };
}

/**
 * Optimistically marks a single notification read or unread with automatic rollback on failure.
 */
export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, read }: { id: string; read: boolean }) => {
      const res = await http.patch<{ notification: NotificationDTO; unreadCount: number }>(
        `${API_ROUTES.NOTIFICATIONS}/${encodeURIComponent(id)}`,
        { read },
      );
      return res.data;
    },
    onMutate: async ({ id, read }) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_QUERY_KEYS.all });
      const prevDropdown = queryClient.getQueryData<NotificationListResponse>(
        NOTIFICATION_QUERY_KEYS.dropdown(),
      );
      const prevLists = queryClient.getQueriesData<InfiniteData<NotificationListResponse>>({
        queryKey: ['notifications', 'list'],
      });

      const nextReadAt = read ? new Date().toISOString() : null;

      if (prevDropdown) {
        const target = prevDropdown.items.find((n) => n.id === id);
        const delta =
          target && Boolean(target.readAt) !== read ? (read ? -1 : 1) : 0;
        queryClient.setQueryData<NotificationListResponse>(NOTIFICATION_QUERY_KEYS.dropdown(), {
          ...prevDropdown,
          unreadCount: Math.max(0, prevDropdown.unreadCount + delta),
          items: prevDropdown.items.map((item) =>
            item.id === id ? { ...item, readAt: nextReadAt } : item,
          ),
        });
      }

      for (const [key, data] of prevLists) {
        if (!data) continue;
        queryClient.setQueryData<InfiniteData<NotificationListResponse>>(key, {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((item) =>
              item.id === id ? { ...item, readAt: nextReadAt } : item,
            ),
          })),
        });
      }

      return { prevDropdown, prevLists };
    },
    onSuccess: (data) => {
      queryClient.setQueryData<NotificationListResponse | undefined>(
        NOTIFICATION_QUERY_KEYS.dropdown(),
        (prev) => (prev ? { ...prev, unreadCount: data.unreadCount } : prev),
      );
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] });
    },
    onError: (error, _vars, ctx) => {
      if (ctx?.prevDropdown) {
        queryClient.setQueryData(NOTIFICATION_QUERY_KEYS.dropdown(), ctx.prevDropdown);
      }
      if (ctx?.prevLists) {
        for (const [key, data] of ctx.prevLists) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({
        title: 'Could not update notification',
        description: getErrorMessage(error, 'Please try again.'),
        variant: 'error',
      });
    },
  });
}

/**
 * Optimistically marks all (or one category of) notifications as read.
 */
export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (type?: NotificationType) => {
      const res = await http.post<{ modifiedCount: number; unreadCount: number }>(
        API_ROUTES.NOTIFICATIONS_READ_ALL,
        type ? { type } : {},
      );
      return res.data;
    },
    onMutate: async (type) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_QUERY_KEYS.all });
      const prevDropdown = queryClient.getQueryData<NotificationListResponse>(
        NOTIFICATION_QUERY_KEYS.dropdown(),
      );
      const nowIso = new Date().toISOString();

      if (prevDropdown) {
        queryClient.setQueryData<NotificationListResponse>(NOTIFICATION_QUERY_KEYS.dropdown(), {
          ...prevDropdown,
          unreadCount: type ? prevDropdown.unreadCount : 0,
          items: prevDropdown.items.map((item) =>
            !type || item.type === type ? { ...item, readAt: item.readAt ?? nowIso } : item,
          ),
        });
      }

      return { prevDropdown };
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATION_QUERY_KEYS.all });
      toast({
        title:
          data.modifiedCount > 0
            ? `Marked ${data.modifiedCount} notification${data.modifiedCount === 1 ? '' : 's'} as read`
            : 'All caught up',
        variant: 'success',
      });
    },
    onError: (error, _vars, ctx) => {
      if (ctx?.prevDropdown) {
        queryClient.setQueryData(NOTIFICATION_QUERY_KEYS.dropdown(), ctx.prevDropdown);
      }
      toast({
        title: 'Could not mark notifications read',
        description: getErrorMessage(error, 'Please try again.'),
        variant: 'error',
      });
    },
  });
}

/**
 * Soft-deletes a notification with optimistic UI removal and rollback on failure.
 */
export function useDeleteNotificationMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await http.delete<{ deleted: boolean; unreadCount: number }>(
        `${API_ROUTES.NOTIFICATIONS}/${encodeURIComponent(id)}`,
      );
      return res.data;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_QUERY_KEYS.all });
      const prevDropdown = queryClient.getQueryData<NotificationListResponse>(
        NOTIFICATION_QUERY_KEYS.dropdown(),
      );
      const prevLists = queryClient.getQueriesData<InfiniteData<NotificationListResponse>>({
        queryKey: ['notifications', 'list'],
      });

      if (prevDropdown) {
        const target = prevDropdown.items.find((item) => item.id === id);
        queryClient.setQueryData<NotificationListResponse>(NOTIFICATION_QUERY_KEYS.dropdown(), {
          ...prevDropdown,
          unreadCount:
            target && !target.readAt
              ? Math.max(0, prevDropdown.unreadCount - 1)
              : prevDropdown.unreadCount,
          total: Math.max(0, prevDropdown.total - 1),
          items: prevDropdown.items.filter((item) => item.id !== id),
        });
      }

      for (const [key, data] of prevLists) {
        if (!data) continue;
        queryClient.setQueryData<InfiniteData<NotificationListResponse>>(key, {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.filter((item) => item.id !== id),
          })),
        });
      }

      return { prevDropdown, prevLists };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATION_QUERY_KEYS.all });
      toast({ title: 'Notification dismissed', variant: 'info' });
    },
    onError: (error, _id, ctx) => {
      if (ctx?.prevDropdown) {
        queryClient.setQueryData(NOTIFICATION_QUERY_KEYS.dropdown(), ctx.prevDropdown);
      }
      if (ctx?.prevLists) {
        for (const [key, data] of ctx.prevLists) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({
        title: 'Could not delete notification',
        description: getErrorMessage(error, 'Please try again.'),
        variant: 'error',
      });
    },
  });
}
