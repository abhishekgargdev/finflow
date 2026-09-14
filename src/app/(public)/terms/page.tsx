import { LegalPageView } from '@/components/public/legal-page-view';
import { ROUTES } from '@/constants/routes';
import { LEGAL_DOCUMENTS } from '@/content/legal';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Terms of Service',
    description: LEGAL_DOCUMENTS.terms.subtitle,
    path: ROUTES.TERMS,
    ogSection: 'Legal',
  });
}

export default function TermsPage() {
  return <LegalPageView doc={LEGAL_DOCUMENTS.terms} />;
}
