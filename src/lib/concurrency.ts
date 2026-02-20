import { ConflictError } from '@/lib/errors';

/**
 * Throws a canonical 409 CONFLICT error carrying the current persisted document so
 * clients can reconcile stale edits cleanly after optimistic concurrency mismatches.
 */
export function throwVersionConflict<TDocument>(
  currentDocument: TDocument,
  expectedVersion: number,
  resourceName = 'Record',
): never {
  throw new ConflictError(
    `${resourceName} was modified by another request. Expected version ${expectedVersion}.`,
    {
      reason: 'VERSION_CONFLICT',
      expectedVersion,
      currentDocument,
    },
  );
}

/**
 * Verifies a document's current version equals the caller-provided expectedVersion.
 */
export function assertExpectedVersion<TDocument extends { version?: number | null }>(
  currentDocument: TDocument,
  expectedVersion: number,
  resourceName = 'Record',
): void {
  const actualVersion = typeof currentDocument.version === 'number' ? currentDocument.version : 1;
  if (actualVersion !== expectedVersion) {
    throwVersionConflict(currentDocument, expectedVersion, resourceName);
  }
}
