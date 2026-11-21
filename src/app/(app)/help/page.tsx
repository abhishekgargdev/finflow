import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { APP_CONFIG } from '@/constants/app';
import { verifySessionToken } from '@/lib/auth';
import { getDocsCatalog, loadCuratedDoc } from '@/modules/docs/reader';
import {
  HelpCenterSkeleton,
  HelpCenterWorkspace,
} from '@/modules/support/components';
import { supportService } from '@/modules/support/service';

export const metadata = {
  title: 'Help Center',
  description:
    'Searchable FinFlow Help Center covering Getting started, Accounts, Imports, AI, Investments, Security, plus technical system docs.',
};

interface HelpPageProps {
  searchParams: Promise<{ article?: string; doc?: string; tab?: string }>;
}

export default async function HelpPage({ searchParams }: HelpPageProps) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const token = cookieStore.get(APP_CONFIG.SESSION_COOKIE_NAME)?.value;
  const sessionUser = token ? await verifySessionToken(token) : null;

  const [initialHelpData, loadedDoc] = await Promise.all([
    supportService.listArticles(sessionUser?.id ?? 'anonymous', {
      slug: params.article,
    }),
    loadCuratedDoc(params.doc),
  ]);

  const docsCatalog = getDocsCatalog();
  const initialView: 'help' | 'docs' = params.doc || params.tab === 'docs' ? 'docs' : 'help';

  return (
    <Suspense fallback={<HelpCenterSkeleton />}>
      <HelpCenterWorkspace
        initialHelpData={initialHelpData}
        initialSlug={params.article}
        initialView={initialView}
        docsCatalog={docsCatalog}
        activeDocEntry={loadedDoc.entry}
        activeDocContent={loadedDoc.content}
        activeDocHeadings={loadedDoc.headings}
      />
    </Suspense>
  );
}
