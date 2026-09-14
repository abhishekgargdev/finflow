'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { httpClient, type NormalizedHttpError } from '@/lib/http';
import type {
  AdminOverviewDTO,
  ContactMessageInput,
  ContactSubmissionResult,
  NewsletterSubscribeInput,
  NewsletterSubscribeResult,
} from './schema';

export function useContactMutation() {
  const { toast } = useToast();
  return useMutation<ContactSubmissionResult, NormalizedHttpError, ContactMessageInput>({
    mutationFn: (payload) =>
      httpClient.post<ContactSubmissionResult>(API_ROUTES.CONTACT, payload),
    onSuccess: (data) => {
      toast({
        variant: 'success',
        title: 'Message sent',
        description: data.message,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not send message',
        description: err.message,
      });
    },
  });
}

export function useNewsletterSubscribeMutation() {
  const { toast } = useToast();
  return useMutation<NewsletterSubscribeResult, NormalizedHttpError, NewsletterSubscribeInput>({
    mutationFn: (payload) =>
      httpClient.post<NewsletterSubscribeResult>(API_ROUTES.NEWSLETTER_SUBSCRIBE, payload),
    onSuccess: (data) => {
      toast({
        variant: 'success',
        title:
          data.status === 'already_subscribed'
            ? 'Already subscribed'
            : 'Confirm your email',
        description: data.message,
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Subscription failed',
        description: err.message,
      });
    },
  });
}

export function useAdminOverviewQuery(enabled = true) {
  return useQuery<AdminOverviewDTO, NormalizedHttpError>({
    queryKey: ['admin', 'overview'],
    queryFn: () => httpClient.get<AdminOverviewDTO>(API_ROUTES.ADMIN_OVERVIEW),
    enabled,
    retry: false,
  });
}
