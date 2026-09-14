import { LegalPageView } from '@/components/public/legal-page-view';
import { ROUTES } from '@/constants/routes';
import { LEGAL_DOCUMENTS } from '@/content/legal';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Cookie Policy',
    description: LEGAL_DOCUMENTS.cookies.subtitle,
    path: ROUTES.COOKIES,
    ogSection: 'Legal',
  });
}

export default function CookiesPage() {
  return <LegalPageView doc={LEGAL_DOCUMENTS.cookies} />;
}
