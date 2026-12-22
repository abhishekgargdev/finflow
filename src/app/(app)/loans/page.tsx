import { Suspense } from 'react';
import LoansLoading from './loading';
import { LoansWorkspace } from '@/modules/loans/components';

export default function LoansPage() {
  return (
    <Suspense fallback={<LoansLoading />}>
      <LoansWorkspace />
    </Suspense>
  );
}
