import { describe, expect, test } from 'bun:test';
import { DOCUMENT_LIMITS } from '@/constants/documents';
import {
  findDocEntryBySlug,
  resolveDocSlugFromRelativeHref,
} from '@/modules/docs/catalog';
import {
  extractMarkdownHeadings,
  resolveSafeDocFilePath,
} from '@/modules/docs/reader';
import {
  createDocumentMetaSchema,
  listDocumentsQuerySchema,
} from '@/modules/documents/schema';
import {
  classifyDocumentExpiry,
  createS3PresignedGetUrl,
  detectDocumentMimeFromBytes,
  resolveSafeDisposition,
  sanitizeDocumentFileName,
  scanDocumentForViruses,
  signDocumentDownloadToken,
  validateAndScanDocumentUpload,
  verifyDocumentDownloadToken,
} from '@/modules/documents/storage';

describe('Documents magic-byte detection & validation', () => {
  test('detects valid PDF, JPEG, PNG, XLSX, and DOCX binary signatures', () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]);
    expect(detectDocumentMimeFromBytes(pdfBytes, 'application/pdf', 'statement.pdf')).toBe(
      'application/pdf',
    );

    const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    expect(detectDocumentMimeFromBytes(jpgBytes, 'image/jpeg', 'receipt.jpg')).toBe('image/jpeg');

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    expect(detectDocumentMimeFromBytes(pngBytes, 'image/png', 'id.png')).toBe('image/png');

    const xlsxBytes = new Uint8Array([
      0x50,
      0x4b,
      0x03,
      0x04,
      ...Buffer.from('xxxl/workbook.xmlxx', 'latin1'),
    ]);
    expect(
      detectDocumentMimeFromBytes(
        xlsxBytes,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'ledger.xlsx',
      ),
    ).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

    const docxBytes = new Uint8Array([
      0x50,
      0x4b,
      0x03,
      0x04,
      ...Buffer.from('xxword/document.xmlxx', 'latin1'),
    ]);
    expect(
      detectDocumentMimeFromBytes(
        docxBytes,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'agreement.docx',
      ),
    ).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  });

  test('rejects spoofed SVG, HTML, executables, and oversized files', async () => {
    const svgBytes = new Uint8Array(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'));
    expect(detectDocumentMimeFromBytes(svgBytes, 'image/png', 'evil.png')).toBeNull();

    const htmlBytes = new Uint8Array(Buffer.from('<!doctype html><script>alert(1)</script>'));
    await expect(
      validateAndScanDocumentUpload({
        userId: 'user1',
        fileName: 'fake.pdf',
        mimeType: 'application/pdf',
        bytes: htmlBytes,
      }),
    ).rejects.toThrow(/Unsupported file format/);

    const oversized = new Uint8Array(DOCUMENT_LIMITS.MAX_FILE_BYTES + 1);
    oversized.set([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    await expect(
      validateAndScanDocumentUpload({
        userId: 'user1',
        fileName: 'huge.pdf',
        mimeType: 'application/pdf',
        bytes: oversized,
      }),
    ).rejects.toThrow(/10 MB/);
  });

  test('virus-scan hook blocks EICAR standard antivirus test signature', async () => {
    const eicarPdf = new Uint8Array(
      Buffer.from(
        '%PDF-1.7\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*\n',
        'latin1',
      ),
    );
    const result = await scanDocumentForViruses({
      fileName: 'test.pdf',
      mimeType: 'application/pdf',
      bytes: eicarPdf,
    });
    expect(result.clean).toBe(false);
    expect(result.threatName).toBe('EICAR-Test-Signature');

    await expect(
      validateAndScanDocumentUpload({
        userId: 'user1',
        fileName: 'eicar.pdf',
        mimeType: 'application/pdf',
        bytes: eicarPdf,
      }),
    ).rejects.toThrow(/malware scan/i);
  });

  test('sanitizes unsafe filenames and enforces attachment for Office files', () => {
    expect(sanitizeDocumentFileName('../../etc/passwd', 'application/pdf')).toBe('passwd.pdf');
    expect(sanitizeDocumentFileName('my tax 2026?.PDF', 'application/pdf')).toBe('my_tax_2026_.PDF');

    expect(resolveSafeDisposition('application/pdf', 'inline')).toBe('inline');
    expect(resolveSafeDisposition('image/png', 'inline')).toBe('inline');
    expect(
      resolveSafeDisposition(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'inline',
      ),
    ).toBe('attachment');
  });
});

describe('Signed download URLs & AWS SigV4 presigning', () => {
  test('issues and verifies HMAC signed tokens and rejects tampering or expiry', () => {
    const signed = signDocumentDownloadToken({
      documentId: '675c8a91e4b012a4f0001101',
      userId: 'user_abc',
      disposition: 'inline',
      ttlSeconds: 300,
    });

    expect(
      verifyDocumentDownloadToken({
        documentId: '675c8a91e4b012a4f0001101',
        userId: 'user_abc',
        disposition: 'inline',
        exp: signed.exp,
        sig: signed.sig,
      }),
    ).toBe(true);

    expect(
      verifyDocumentDownloadToken({
        documentId: '675c8a91e4b012a4f0001101',
        userId: 'user_abc',
        disposition: 'attachment',
        exp: signed.exp,
        sig: signed.sig,
      }),
    ).toBe(false);

    expect(
      verifyDocumentDownloadToken({
        documentId: '675c8a91e4b012a4f0001101',
        userId: 'user_abc',
        disposition: 'inline',
        exp: signed.exp,
        sig: signed.sig,
        nowUnix: Number(signed.exp) + 10,
      }),
    ).toBe(false);
  });

  test('generates well-formed AWS SigV4 presigned GET URL', () => {
    const url = createS3PresignedGetUrl({
      config: {
        endpoint: 'https://s3.ap-south-1.amazonaws.com',
        bucket: 'finflow-vault',
        region: 'ap-south-1',
        accessKeyId: 'AKIAEXAMPLE123456',
        secretAccessKey: 'super-secret-key-for-unit-test',
      },
      storageKey: 'documents/u1/1700000000-abc-policy.pdf',
      expiresInSeconds: 600,
      fileName: 'policy.pdf',
      disposition: 'inline',
      now: new Date('2026-12-13T10:00:00.000Z'),
    });

    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://s3.ap-south-1.amazonaws.com');
    expect(parsed.pathname).toBe('/finflow-vault/documents/u1/1700000000-abc-policy.pdf');
    expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(parsed.searchParams.get('X-Amz-Signature')).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('Document expiry classification, Zod schemas, and Docs catalog safety', () => {
  test('classifies none, valid, expiring_soon, and expired documents accurately', () => {
    const refNow = new Date('2026-12-13T12:00:00.000Z');
    expect(classifyDocumentExpiry(null, refNow)).toEqual({ status: 'none', daysUntilExpiry: null });
    expect(classifyDocumentExpiry(new Date('2026-12-10T00:00:00.000Z'), refNow)).toEqual({
      status: 'expired',
      daysUntilExpiry: -3,
    });
    expect(classifyDocumentExpiry(new Date('2026-12-23T00:00:00.000Z'), refNow)).toEqual({
      status: 'expiring_soon',
      daysUntilExpiry: 10,
    });
    expect(classifyDocumentExpiry(new Date('2027-06-01T00:00:00.000Z'), refNow)).toEqual({
      status: 'valid',
      daysUntilExpiry: 170,
    });
  });

  test('validates metadata and query schemas with deduplicated lowercase tags', () => {
    const meta = createDocumentMetaSchema.parse({
      title: 'Term Life Policy',
      type: 'policy',
      tags: ['Insurance', 'TERM', 'insurance'],
      linkedEntity: { type: 'account', id: 'acc_1' },
      expiryDate: '2027-05-01',
    });
    expect(meta.tags).toEqual(['insurance', 'term']);
    expect(meta.expiryDate).toBeInstanceOf(Date);

    const query = listDocumentsQuerySchema.parse({
      page: '2',
      limit: '12',
      expiryFilter: 'expiring_soon',
    });
    expect(query.page).toBe(2);
    expect(query.limit).toBe(12);
    expect(query.expiryFilter).toBe('expiring_soon');
  });

  test('docs allowlist blocks unknown slugs and extracts headings outside code blocks', () => {
    expect(findDocEntryBySlug('../../etc/passwd').slug).toBe('readme');
    expect(findDocEntryBySlug('security').relativePath).toBe('docs/SECURITY.md');
    expect(resolveDocSlugFromRelativeHref('docs/API.md')).toBe('api');

    const resolved = resolveSafeDocFilePath(findDocEntryBySlug('architecture'), '/workspace');
    expect(resolved).toBe('/workspace/docs/ARCHITECTURE.md');

    const headings = extractMarkdownHeadings(
      '# Title\n\n## 1. Overview\n```md\n## Ignored Inside Fence\n```\n### Sub-topic\n',
    );
    expect(headings).toEqual([
      { id: '1-overview', text: '1. Overview', level: 2 },
      { id: 'sub-topic', text: 'Sub-topic', level: 3 },
    ]);
  });
});
