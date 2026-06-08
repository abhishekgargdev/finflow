import { Suspense } from 'react';
import InvestmentsLoading from '@/app/investments/loading';
import { PortfolioWorkspace } from '@/modules/investments/components';

export default function InvestmentsPage() {
  return (
    <Suspense fallback={<InvestmentsLoading />}>
      <PortfolioWorkspace />
    </Suspense>
  );
}
