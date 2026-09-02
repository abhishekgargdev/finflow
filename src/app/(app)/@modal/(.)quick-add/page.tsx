'use client';

import { useRouter } from 'next/navigation';
import { QuickAddForm } from '@/components/common/quick-add-form';
import { Modal } from '@/components/ui/modal';

/**
 * Intercepted parallel modal route for /quick-add.
 * Opens over the active page on client navigation; direct URL visits render the standalone page.
 */
export default function QuickAddModalRoute() {
  const router = useRouter();

  return (
    <Modal
      open
      onClose={() => router.back()}
      title="Quick Add Transaction"
      description="Record an expense or income entry without leaving your current view."
      size="md"
    >
      <QuickAddForm onSuccess={() => router.back()} onCancel={() => router.back()} />
    </Modal>
  );
}
