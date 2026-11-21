import crypto from 'node:crypto';
import { getEnv } from '@/config/env';
import { APP_CONFIG } from '@/constants/app';
import {
  HELP_CATEGORIES,
  HELP_CATEGORY_META,
  type FeedbackType,
} from '@/constants/support';
import { sendEmail, type EmailAttachment } from '@/lib/email';
import { NotFoundError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import type { SessionUser } from '@/types/api';
import {
  filterAndRankHelpArticles,
  resolveFeedbackRecipientEmail,
  validateFeedbackScreenshot,
} from './calculations';
import { buildFeedbackOwnerEmailTemplate } from './emails';
import type { FeedbackScreenshotSubdoc } from './model';
import { loadAllHelpArticles, loadChangelogReleases } from './reader';
import { feedbackRepository, helpVoteRepository } from './repository';
import type {
  CreateFeedbackInput,
  FeedbackDTO,
  HelpArticleDetailDTO,
  HelpArticlesResponseDTO,
  HelpVoteInput,
  HelpVoteResultDTO,
  ListHelpArticlesQuery,
  WhatsNewResponseDTO,
} from './schema';

export interface FeedbackScreenshotUpload {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

async function storeFeedbackScreenshot(
  userId: string,
  upload: FeedbackScreenshotUpload,
): Promise<{ stored: FeedbackScreenshotSubdoc; buffer: Buffer }> {
  const { safeName, verifiedMime, sizeBytes } = validateFeedbackScreenshot(upload);
  const buffer = Buffer.from(upload.bytes);
  const token = getEnv().BLOB_READ_WRITE_TOKEN;

  if (token) {
    const suffix = crypto.randomBytes(6).toString('hex');
    const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '');
    const pathname = `feedback/${safeUser}/${Date.now()}-${suffix}-${safeName}`;
    const endpoint = `https://blob.vercel-storage.com/${encodeURI(pathname)}`;

    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': verifiedMime,
          'x-api-version': '7',
          'x-add-random-suffix': '0',
        },
        body: buffer,
      });

      if (response.ok) {
        const json = (await response.json()) as { url?: string };
        if (json.url && json.url.startsWith('https://')) {
          return {
            stored: {
              name: safeName,
              url: json.url,
              mimeType: verifiedMime,
              sizeBytes,
              provider: 'vercel_blob',
            },
            buffer,
          };
        }
      }
      logger.warn('Vercel Blob feedback screenshot upload failed; falling back to inline base64', {
        status: response.status,
      });
    } catch (error) {
      logger.warn('Vercel Blob feedback screenshot error; falling back to inline base64', {
        error,
      });
    }
  }

  return {
    stored: {
      name: safeName,
      url: `data:${verifiedMime};base64,${buffer.toString('base64')}`,
      mimeType: verifiedMime,
      sizeBytes,
      provider: 'base64',
    },
    buffer,
  };
}

class SupportService {
  /**
   * Lists searchable Help Center articles enriched with per-user vote state,
   * aggregate helpfulness tallies, category counts, and resolved related links.
   */
  async listArticles(
    userId: string,
    query: ListHelpArticlesQuery = {},
  ): Promise<HelpArticlesResponseDTO> {
    const parsedArticles = await loadAllHelpArticles();
    const bySlug = new Map(parsedArticles.map((article) => [article.slug, article]));

    let userVotes = new Map<string, boolean>();
    let voteAggregates = new Map<
      string,
      { slug: string; helpfulCount: number; notHelpfulCount: number }
    >();

    try {
      [userVotes, voteAggregates] = await Promise.all([
        helpVoteRepository.findUserVotes(userId),
        helpVoteRepository.aggregateCountsBySlug(parsedArticles.map((a) => a.slug)),
      ]);
    } catch (error) {
      // Allow help center articles to render even if DB is temporarily unreachable
      logger.warn('Could not load help article votes from database', { error });
    }

    const enriched: HelpArticleDetailDTO[] = parsedArticles.map((article) => {
      const counts = voteAggregates.get(article.slug);
      const rawVote = userVotes.get(article.slug);
      const related = article.relatedSlugs
        .map((relSlug) => bySlug.get(relSlug))
        .filter((rel): rel is NonNullable<typeof rel> => Boolean(rel && rel.slug !== article.slug))
        .slice(0, 4)
        .map((rel) => ({
          slug: rel.slug,
          title: rel.title,
          category: rel.category,
          categoryLabel: HELP_CATEGORY_META[rel.category].label,
          readMinutes: rel.readMinutes,
        }));

      return {
        slug: article.slug,
        title: article.title,
        category: article.category,
        categoryLabel: HELP_CATEGORY_META[article.category].label,
        summary: article.summary,
        keywords: article.keywords,
        updatedAt: article.updatedAt,
        readMinutes: article.readMinutes,
        content: article.content,
        helpfulCount: counts?.helpfulCount ?? 0,
        notHelpfulCount: counts?.notHelpfulCount ?? 0,
        userVote: rawVote === undefined ? null : rawVote ? 'yes' : 'no',
        related,
      };
    });

    const categories = HELP_CATEGORIES.map((categoryId) => ({
      ...HELP_CATEGORY_META[categoryId],
      count: enriched.filter((article) => article.category === categoryId).length,
    }));

    const filtered = filterAndRankHelpArticles(enriched, {
      q: query.q,
      category: query.category,
    });

    let activeArticle: HelpArticleDetailDTO | null = null;
    if (query.slug) {
      activeArticle = enriched.find((article) => article.slug === query.slug) ?? null;
    }
    if (!activeArticle && filtered.length > 0) {
      activeArticle = filtered[0];
    }

    return {
      articles: filtered,
      activeArticle,
      categories,
      totalCount: enriched.length,
    };
  }

  /**
   * Records or updates the authenticated user's helpfulness vote for a verified Help article.
   */
  async castVote(userId: string, input: HelpVoteInput): Promise<HelpVoteResultDTO> {
    const allArticles = await loadAllHelpArticles();
    const exists = allArticles.some((article) => article.slug === input.slug);
    if (!exists) {
      throw new NotFoundError('Help article');
    }

    await helpVoteRepository.upsertVote(userId, input.slug, input.helpful);
    const countsMap = await helpVoteRepository.aggregateCountsBySlug([input.slug]);
    const counts = countsMap.get(input.slug);

    return {
      slug: input.slug,
      userVote: input.helpful ? 'yes' : 'no',
      helpfulCount: counts?.helpfulCount ?? (input.helpful ? 1 : 0),
      notHelpfulCount: counts?.notHelpfulCount ?? (input.helpful ? 0 : 1),
    };
  }

  /**
   * Saves user feedback (with optional verified screenshot) and notifies the owner via Nodemailer.
   */
  async submitFeedback(
    user: SessionUser,
    input: CreateFeedbackInput,
    options: {
      screenshot?: FeedbackScreenshotUpload | null;
      userAgent?: string | null;
    } = {},
  ): Promise<FeedbackDTO> {
    let storedScreenshot: FeedbackScreenshotSubdoc | null = null;
    let attachmentBuffer: Buffer | null = null;

    if (options.screenshot) {
      const uploadResult = await storeFeedbackScreenshot(user.id, options.screenshot);
      storedScreenshot = uploadResult.stored;
      attachmentBuffer = uploadResult.buffer;
    }

    const appVersion = input.appVersion || APP_CONFIG.VERSION;
    const currentPage = input.currentPage || '/dashboard';

    const created = await feedbackRepository.create(user.id, {
      userEmail: user.email,
      userName: user.name,
      type: input.type as FeedbackType,
      message: input.message,
      currentPage,
      appVersion,
      userAgent: options.userAgent ? options.userAgent.slice(0, 300) : null,
      screenshot: storedScreenshot,
      status: 'new',
      emailSentAt: null,
    });

    const feedbackId = String(created._id);
    const env = getEnv();
    const ownerEmail = resolveFeedbackRecipientEmail(env);
    let emailDispatched = false;

    if (ownerEmail && env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
      try {
        const template = buildFeedbackOwnerEmailTemplate({
          feedbackId,
          type: created.type,
          message: created.message,
          userName: user.name,
          userEmail: user.email,
          currentPage,
          appVersion,
          screenshotName: storedScreenshot?.name ?? null,
          appUrl: env.APP_URL,
        });

        const attachments: EmailAttachment[] | undefined =
          storedScreenshot && attachmentBuffer
            ? [
                {
                  filename: storedScreenshot.name,
                  content: attachmentBuffer,
                  contentType: storedScreenshot.mimeType,
                },
              ]
            : undefined;

        await sendEmail({
          to: ownerEmail,
          subject: template.subject,
          html: template.html,
          text: template.text,
          attachments,
        });

        await feedbackRepository.markEmailSent(user.id, feedbackId, new Date());
        emailDispatched = true;
      } catch (error) {
        logger.warn('Feedback saved to database but owner notification email failed', {
          feedbackId,
          error,
        });
      }
    } else {
      logger.info('Feedback saved to database; SMTP owner delivery skipped (not configured)', {
        feedbackId,
      });
    }

    return {
      id: feedbackId,
      type: created.type,
      message: created.message,
      currentPage: created.currentPage,
      appVersion: created.appVersion,
      status: created.status,
      screenshot: storedScreenshot
        ? {
            name: storedScreenshot.name,
            mimeType: storedScreenshot.mimeType,
            sizeBytes: storedScreenshot.sizeBytes,
            hasUrl: Boolean(storedScreenshot.url),
          }
        : null,
      emailDispatched,
      createdAt:
        created.createdAt instanceof Date
          ? created.createdAt.toISOString()
          : new Date().toISOString(),
    };
  }

  /**
   * Returns parsed CHANGELOG.md release highlights for the in-app What's New modal.
   */
  async getWhatsNewReleases(): Promise<WhatsNewResponseDTO> {
    const releases = await loadChangelogReleases();
    return {
      currentVersion: APP_CONFIG.VERSION,
      releases,
    };
  }
}

export const supportService = new SupportService();
