import { Suspense } from 'react';
import HoldingDetailLoading from './loading';
import { HoldingDetailWorkspace } from '@/modules/investments/components';

interface HoldingDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function HoldingDetailPage({ params }: HoldingDetailPageProps) {
  const { id } = await params;
  return (
    <Suspense fallback={<HoldingDetailLoading />}>
      <HoldingDetailWorkspace holdingId={id} />
    </Suspense>
  );
}
