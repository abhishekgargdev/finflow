import { Suspense } from 'react';
import LoansLoading from '@/app/loans/loading';
import { LoansWorkspace } from '@/modules/loans/components';

export default function LoansPage() {
  return (
    <Suspense fallback={<LoansLoading />}>
      <LoansWorkspace />
    </Suspense>
  );
}
