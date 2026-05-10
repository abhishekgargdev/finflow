import { Suspense } from 'react';
import GroupDetailLoading from '@/app/groups/[id]/loading';
import { GroupDetailWorkspace } from '@/modules/groups/components';

export default async function GroupDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<GroupDetailLoading />}>
      <GroupDetailWorkspace groupId={id} />
    </Suspense>
  );
}
