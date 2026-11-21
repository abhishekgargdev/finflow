import { z } from 'zod';
import {
  FEEDBACK_STATUSES,
  FEEDBACK_TYPES,
  HELP_CATEGORIES,
  SUPPORT_LIMITS,
  type FeedbackStatus,
  type FeedbackType,
  type HelpCategory,
} from '@/constants/support';

export const helpSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[a-z0-9-]+$/, 'Invalid article slug');

export const listHelpArticlesQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(SUPPORT_LIMITS.MAX_SEARCH_QUERY_LENGTH)
    .optional(),
  category: z.enum(HELP_CATEGORIES).optional(),
  slug: helpSlugSchema.optional(),
});

export type ListHelpArticlesQuery = z.infer<typeof listHelpArticlesQuerySchema>;

export const helpVoteSchema = z.object({
  slug: helpSlugSchema,
  helpful: z.boolean(),
});

export type HelpVoteInput = z.infer<typeof helpVoteSchema>;

export const createFeedbackSchema = z.object({
  type: z.enum(FEEDBACK_TYPES),
  message: z
    .string()
    .trim()
    .min(
      SUPPORT_LIMITS.MIN_FEEDBACK_MESSAGE_LENGTH,
      `Please include at least ${SUPPORT_LIMITS.MIN_FEEDBACK_MESSAGE_LENGTH} characters`,
    )
    .max(
      SUPPORT_LIMITS.MAX_FEEDBACK_MESSAGE_LENGTH,
      `Feedback must be ${SUPPORT_LIMITS.MAX_FEEDBACK_MESSAGE_LENGTH} characters or fewer`,
    ),
  currentPage: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((val) => {
      if (!val || !val.startsWith('/')) return '/dashboard';
      return val.slice(0, 300);
    }),
  appVersion: z.string().trim().max(40).optional(),
});

export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;

export interface HelpArticleSummaryDTO {
  slug: string;
  title: string;
  category: HelpCategory;
  categoryLabel: string;
  summary: string;
  keywords: string[];
  updatedAt: string;
  readMinutes: number;
  helpfulCount: number;
  notHelpfulCount: number;
  userVote: 'yes' | 'no' | null;
}

export interface HelpArticleDetailDTO extends HelpArticleSummaryDTO {
  content: string;
  related: Array<{
    slug: string;
    title: string;
    category: HelpCategory;
    categoryLabel: string;
    readMinutes: number;
  }>;
}

export interface HelpCategoryCountDTO {
  id: HelpCategory;
  label: string;
  description: string;
  count: number;
}

export interface HelpArticlesResponseDTO {
  articles: HelpArticleDetailDTO[];
  activeArticle: HelpArticleDetailDTO | null;
  categories: HelpCategoryCountDTO[];
  totalCount: number;
}

export interface HelpVoteResultDTO {
  slug: string;
  userVote: 'yes' | 'no';
  helpfulCount: number;
  notHelpfulCount: number;
}

export interface FeedbackScreenshotDTO {
  name: string;
  mimeType: string;
  sizeBytes: number;
  hasUrl: boolean;
}

export interface FeedbackDTO {
  id: string;
  type: FeedbackType;
  message: string;
  currentPage: string;
  appVersion: string;
  status: FeedbackStatus;
  screenshot: FeedbackScreenshotDTO | null;
  emailDispatched: boolean;
  createdAt: string;
}

export interface WhatsNewHighlightDTO {
  title: string;
  description: string;
  section: string;
}

export interface WhatsNewReleaseDTO {
  version: string;
  date: string;
  highlights: WhatsNewHighlightDTO[];
}

export interface WhatsNewResponseDTO {
  currentVersion: string;
  releases: WhatsNewReleaseDTO[];
}

export const feedbackStatusEnumSchema = z.enum(FEEDBACK_STATUSES);
