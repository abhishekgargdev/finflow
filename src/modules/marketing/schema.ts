import { z } from 'zod';

export const contactMessageSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name').max(80, 'Name is too long'),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(160),
  subject: z.string().trim().min(3, 'Please enter a subject').max(140, 'Subject is too long'),
  message: z
    .string()
    .trim()
    .min(15, 'Please include at least 15 characters in your message')
    .max(3000, 'Message must be under 3,000 characters'),
  /** Honeypot field: hidden from human visitors; filled values silently short-circuit bots. */
  website: z.string().max(200).optional().default(''),
  /** Optional Cloudflare Turnstile verification token (enforced when TURNSTILE_SECRET_KEY is configured). */
  turnstileToken: z.string().max(2048).optional(),
});

export type ContactMessageInput = z.infer<typeof contactMessageSchema>;

export const newsletterSubscribeSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(160),
  source: z.enum(['footer', 'landing', 'blog']).optional().default('footer'),
  /** Honeypot field for bot filtering */
  website: z.string().max(200).optional().default(''),
});

export type NewsletterSubscribeInput = z.infer<typeof newsletterSubscribeSchema>;

export const newsletterTokenQuerySchema = z.object({
  token: z.string().trim().min(16, 'Invalid or missing token').max(256),
});

export type NewsletterTokenQuery = z.infer<typeof newsletterTokenQuerySchema>;

export interface ContactSubmissionResult {
  id: string;
  deliveredNotification: boolean;
  message: string;
}

export interface NewsletterSubscribeResult {
  status: 'pending_confirmation' | 'already_subscribed';
  message: string;
}

export interface AdminOverviewDTO {
  stats: {
    totalUsers: number;
    verifiedUsers: number;
    activeSubscribers: number;
    pendingSubscribers: number;
    contactMessagesTotal: number;
    unreadContactMessages: number;
  };
  recentContacts: {
    id: string;
    name: string;
    email: string;
    subject: string;
    status: 'new' | 'reviewed' | 'replied';
    createdAt: string;
  }[];
  recentSubscribers: {
    id: string;
    email: string;
    status: 'pending' | 'active' | 'unsubscribed';
    source: string;
    createdAt: string;
  }[];
}
