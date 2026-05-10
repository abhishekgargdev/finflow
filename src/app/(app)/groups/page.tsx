import { Suspense } from 'react';
import GroupsLoading from '@/app/groups/loading';
import { GroupsWorkspace } from '@/modules/groups/components';

export default function GroupsPage() {
  return (
    <Suspense fallback={<GroupsLoading />}>
      <GroupsWorkspace />
    </Suspense>
  );
}
