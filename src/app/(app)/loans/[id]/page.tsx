import { Suspense } from 'react';
import LoanDetailLoading from '@/app/loans/[id]/loading';
import { LoanDetailWorkspace } from '@/modules/loans/components';

export default async function LoanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<LoanDetailLoading />}>
      <LoanDetailWorkspace loanId={id} />
    </Suspense>
  );
}
