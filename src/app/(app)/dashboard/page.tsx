import { Suspense } from 'react';
import RootLoading from '@/app/loading';
import { DashboardWorkspace } from '@/modules/dashboard/components';

export default function HomePage() {
  return (
    <Suspense fallback={<RootLoading />}>
      <DashboardWorkspace />
    </Suspense>
  );
}
