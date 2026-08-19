export const DOCUMENT_TYPES = [
  'bank_statement',
  'invoice',
  'receipt',
  'policy',
  'tax',
  'agreement',
  'id_proof',
  'other',
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export interface DocumentTypeMeta {
  value: DocumentType;
  label: string;
  shortLabel: string;
  description: string;
}

export const DOCUMENT_TYPE_META: Record<DocumentType, DocumentTypeMeta> = {
  bank_statement: {
    value: 'bank_statement',
    label: 'Bank Statement',
    shortLabel: 'Statement',
    description: 'Monthly account statements, passbooks, and card bills',
  },
  invoice: {
    value: 'invoice',
    label: 'Invoice',
    shortLabel: 'Invoice',
    description: 'Client bills, vendor invoices, and service statements',
  },
  receipt: {
    value: 'receipt',
    label: 'Receipt',
    shortLabel: 'Receipt',
    description: 'Purchase receipts, warranty slips, and proof of payment',
  },
  policy: {
    value: 'policy',
    label: 'Insurance & Policy',
    shortLabel: 'Policy',
    description: 'Health, term life, motor, and home insurance schedules',
  },
  tax: {
    value: 'tax',
    label: 'Tax Filing',
    shortLabel: 'Tax',
    description: 'ITR acknowledgements, Form 16, TDS certificates, and tax proofs',
  },
  agreement: {
    value: 'agreement',
    label: 'Agreement & Contract',
    shortLabel: 'Agreement',
    description: 'Rent leases, loan contracts, and employment agreements',
  },
  id_proof: {
    value: 'id_proof',
    label: 'ID & KYC Proof',
    shortLabel: 'ID Proof',
    description: 'PAN, passport, driving license, and KYC records',
  },
  other: {
    value: 'other',
    label: 'Other Document',
    shortLabel: 'Other',
    description: 'Miscellaneous financial or legal paperwork',
  },
};

export const DOCUMENT_LINKED_ENTITY_TYPES = [
  'account',
  'loan',
  'investment',
  'group',
] as const;

export type DocumentLinkedEntityType = (typeof DOCUMENT_LINKED_ENTITY_TYPES)[number];

export const DOCUMENT_LINKED_ENTITY_LABELS: Record<DocumentLinkedEntityType, string> = {
  account: 'Account',
  loan: 'Loan',
  investment: 'Investment',
  group: 'Group',
};

export const DOCUMENT_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export type DocumentAllowedMimeType = (typeof DOCUMENT_ALLOWED_MIME_TYPES)[number];

export const DOCUMENT_INLINE_PREVIEW_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const DOCUMENT_MIME_EXTENSION_MAP: Record<DocumentAllowedMimeType, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

export const DOCUMENT_MIME_LABELS: Record<DocumentAllowedMimeType, string> = {
  'application/pdf': 'PDF Document',
  'image/jpeg': 'JPEG Image',
  'image/png': 'PNG Image',
  'image/webp': 'WebP Image',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel Workbook',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word Document',
};

export const DOCUMENT_LIMITS = {
  MAX_FILE_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_TAGS: 12,
  MAX_TAG_LENGTH: 32,
  MAX_TITLE_LENGTH: 160,
  MAX_NOTES_LENGTH: 2_000,
  SIGNED_URL_TTL_SECONDS: 600, // 10 minutes
  EXPIRING_SOON_DAYS: 30,
  REMINDER_WINDOW_DAYS: 14,
  REMINDER_COOLDOWN_DAYS: 7,
} as const;

export const DOCUMENT_STORAGE_PROVIDERS = [
  'cloudinary',
  'vercel_blob',
  's3',
  'local_fs',
] as const;

export type DocumentStorageProviderName = (typeof DOCUMENT_STORAGE_PROVIDERS)[number];
