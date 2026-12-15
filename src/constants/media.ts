export const MEDIA_UPLOAD_KINDS = [
  'avatar',
  'receipt',
  'document',
  'blog_cover',
  'og_image',
  'import_file',
] as const;

export type MediaUploadKind = (typeof MEDIA_UPLOAD_KINDS)[number];

export const MEDIA_RESOURCE_TYPES = ['image', 'raw', 'auto'] as const;
export type MediaResourceType = (typeof MEDIA_RESOURCE_TYPES)[number];

export const MEDIA_DELIVERY_TYPES = ['upload', 'authenticated'] as const;
export type MediaDeliveryType = (typeof MEDIA_DELIVERY_TYPES)[number];

export const MEDIA_STATUSES = ['active', 'pending_delete', 'deleted'] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

export const MEDIA_LINKED_ENTITY_TYPES = [
  'user_profile',
  'expense',
  'document',
  'blog_post',
  'og_asset',
  'import_job',
] as const;

export type MediaLinkedEntityType = (typeof MEDIA_LINKED_ENTITY_TYPES)[number];

export interface MediaKindRule {
  kind: MediaUploadKind;
  label: string;
  description: string;
  allowedFormats: readonly string[];
  allowedMimeTypes: readonly string[];
  maxBytes: number;
  resourceType: MediaResourceType;
  deliveryType: MediaDeliveryType;
  adminOnly: boolean;
  temporary: boolean;
  ttlHours: number | null;
  stripExif: boolean;
  defaultTransformation: string | null;
  acceptAttribute: string;
}

export const MEDIA_RULES: Record<MediaUploadKind, MediaKindRule> = {
  avatar: {
    kind: 'avatar',
    label: 'Profile Avatar',
    description: 'Square face-aware profile picture (JPG, PNG, WebP, AVIF up to 5 MB)',
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp', 'avif'],
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    maxBytes: 5 * 1024 * 1024,
    resourceType: 'image',
    deliveryType: 'upload',
    adminOnly: false,
    temporary: false,
    ttlHours: null,
    stripExif: true,
    defaultTransformation: 'c_fill,g_face,w_512,h_512',
    acceptAttribute: 'image/jpeg,image/png,image/webp,image/avif',
  },
  receipt: {
    kind: 'receipt',
    label: 'Expense Receipt',
    description: 'Private receipt image or PDF (JPG, PNG, WebP, PDF up to 10 MB)',
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 10 * 1024 * 1024,
    resourceType: 'auto',
    deliveryType: 'authenticated',
    adminOnly: false,
    temporary: false,
    ttlHours: null,
    stripExif: true,
    defaultTransformation: null,
    acceptAttribute: 'image/jpeg,image/png,image/webp,application/pdf',
  },
  document: {
    kind: 'document',
    label: 'Vault Document',
    description: 'Private statement, policy, tax proof, or spreadsheet (PDF, Image, XLSX, DOCX up to 10 MB)',
    allowedFormats: ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'xlsx', 'docx'],
    allowedMimeTypes: [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    maxBytes: 10 * 1024 * 1024,
    resourceType: 'auto',
    deliveryType: 'authenticated',
    adminOnly: false,
    temporary: false,
    ttlHours: null,
    stripExif: true,
    defaultTransformation: null,
    acceptAttribute:
      'application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.jpg,.jpeg,.png,.webp,.xlsx,.docx',
  },
  blog_cover: {
    kind: 'blog_cover',
    label: 'Blog Cover Image',
    description: 'Public editorial cover image for blog posts (Admin only, up to 10 MB)',
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp', 'avif'],
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    maxBytes: 10 * 1024 * 1024,
    resourceType: 'image',
    deliveryType: 'upload',
    adminOnly: true,
    temporary: false,
    ttlHours: null,
    stripExif: true,
    defaultTransformation: 'c_fill,g_auto,w_1200,h_630',
    acceptAttribute: 'image/jpeg,image/png,image/webp,image/avif',
  },
  og_image: {
    kind: 'og_image',
    label: 'Open Graph Image',
    description: 'Public social sharing card image (Admin only, up to 5 MB)',
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 5 * 1024 * 1024,
    resourceType: 'image',
    deliveryType: 'upload',
    adminOnly: true,
    temporary: false,
    ttlHours: null,
    stripExif: true,
    defaultTransformation: 'c_fill,g_auto,w_1200,h_630',
    acceptAttribute: 'image/jpeg,image/png,image/webp',
  },
  import_file: {
    kind: 'import_file',
    label: 'Import Spreadsheet',
    description: 'Temporary CSV or XLSX import file (auto-deleted after processing, up to 5 MB)',
    allowedFormats: ['xlsx', 'csv'],
    allowedMimeTypes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv',
      'application/csv',
      'text/plain',
    ],
    maxBytes: 5 * 1024 * 1024,
    resourceType: 'raw',
    deliveryType: 'authenticated',
    adminOnly: false,
    temporary: true,
    ttlHours: 24,
    stripExif: false,
    defaultTransformation: null,
    acceptAttribute: '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
} as const;

export const MEDIA_LIMITS = {
  ROOT_FOLDER: 'finflow',
  SIGNED_URL_TTL_SECONDS: 300,
  ORPHAN_AGE_HOURS: 24,
  STORAGE_WARNING_THRESHOLD_PCT: 80,
  DEFAULT_LOCAL_PLAN_LIMIT_BYTES: 100 * 1024 * 1024, // 100 MB workspace baseline when Cloudinary plan API is unconfigured
  DELETE_MAX_ATTEMPTS: 5,
  RESPONSIVE_WIDTHS: [320, 640, 960, 1280, 1600] as const,
} as const;

export function sanitizeFolderSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '') || 'default';
}

/**
 * Builds the canonical Cloudinary folder path: finflow/<env>/<workspaceId>/<kind>.
 */
export function buildMediaFolder(
  environment: string,
  workspaceId: string,
  kind: MediaUploadKind,
): string {
  const safeEnv = sanitizeFolderSegment(environment.toLowerCase());
  const safeWorkspace = sanitizeFolderSegment(workspaceId);
  return `${MEDIA_LIMITS.ROOT_FOLDER}/${safeEnv}/${safeWorkspace}/${kind}`;
}
