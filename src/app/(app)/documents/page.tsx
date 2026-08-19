import { Suspense } from 'react';
import {
  DocumentsWorkspace,
  DocumentsWorkspaceSkeleton,
} from '@/modules/documents/components';

export const metadata = {
  title: 'Documents',
  description:
    'Store, preview, and organize financial documents including bank statements, tax filings, insurance policies, and receipts with expiry alerts.',
};

export default function DocumentsPage() {
  return (
    <Suspense fallback={<DocumentsWorkspaceSkeleton />}>
      <DocumentsWorkspace />
    </Suspense>
  );
}
