import { DOCUMENT_LIMITS } from '@/constants/documents';
import { ValidationError } from '@/lib/errors';

export interface ParsedMultipartDocument {
  rawMeta: Record<string, unknown>;
  file: {
    fileName: string;
    mimeType: string;
    bytes: Uint8Array;
  } | null;
}

function parseTagsField(raw: FormDataEntryValue | null): string[] | undefined {
  if (raw === null || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v).trim()).filter(Boolean);
      }
    } catch {
      // Fallback to comma-separated parsing
    }
  }
  return trimmed
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function parseLinkedEntityField(
  formData: FormData,
): { type: string; id: string } | null | undefined {
  const jsonField = formData.get('linkedEntity');
  if (typeof jsonField === 'string') {
    const trimmed = jsonField.trim();
    if (!trimmed || trimmed === 'null') return null;
    try {
      const parsed = JSON.parse(trimmed) as { type?: unknown; id?: unknown };
      if (parsed && typeof parsed.type === 'string' && typeof parsed.id === 'string') {
        return { type: parsed.type, id: parsed.id };
      }
    } catch {
      throw new ValidationError('Invalid linkedEntity JSON payload');
    }
  }

  const linkedType = formData.get('linkedEntityType');
  const linkedId = formData.get('linkedEntityId');
  if (linkedType === null && linkedId === null) {
    return undefined;
  }

  const typeStr = typeof linkedType === 'string' ? linkedType.trim() : '';
  const idStr = typeof linkedId === 'string' ? linkedId.trim() : '';
  if (!typeStr || !idStr) return null;
  return { type: typeStr, id: idStr };
}

export async function parseMultipartDocumentRequest(
  formData: FormData,
  options: { requireFile: boolean },
): Promise<ParsedMultipartDocument> {
  const rawMeta: Record<string, unknown> = {};

  const title = formData.get('title');
  if (typeof title === 'string') rawMeta.title = title;

  const type = formData.get('type');
  if (typeof type === 'string' && type.trim().length > 0) rawMeta.type = type.trim();

  const tags = parseTagsField(formData.get('tags'));
  if (tags !== undefined) rawMeta.tags = tags;

  const linkedEntity = parseLinkedEntityField(formData);
  if (linkedEntity !== undefined) rawMeta.linkedEntity = linkedEntity;

  const expiryDate = formData.get('expiryDate');
  if (typeof expiryDate === 'string') {
    rawMeta.expiryDate = expiryDate.trim().length > 0 ? expiryDate.trim() : null;
  }

  const notes = formData.get('notes');
  if (typeof notes === 'string') rawMeta.notes = notes;

  const fileEntry = formData.get('file');
  let file: ParsedMultipartDocument['file'] = null;

  if (fileEntry && typeof fileEntry === 'object' && 'arrayBuffer' in fileEntry) {
    const blobFile = fileEntry as File;
    if (blobFile.size > DOCUMENT_LIMITS.MAX_FILE_BYTES) {
      const maxMb = Math.round(DOCUMENT_LIMITS.MAX_FILE_BYTES / (1024 * 1024));
      throw new ValidationError(`Document exceeds maximum allowed size of ${maxMb} MB`);
    }
    const buffer = new Uint8Array(await blobFile.arrayBuffer());
    if (buffer.byteLength > 0) {
      file = {
        fileName: blobFile.name || 'document',
        mimeType: blobFile.type || 'application/octet-stream',
        bytes: buffer,
      };
    }
  }

  if (options.requireFile && !file) {
    throw new ValidationError('A document file (PDF, JPG, PNG, XLSX, or DOCX) is required');
  }

  return { rawMeta, file };
}
