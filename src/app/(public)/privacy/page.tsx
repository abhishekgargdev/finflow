import { LegalPageView } from '@/components/public/legal-page-view';
import { ROUTES } from '@/constants/routes';
import { LEGAL_DOCUMENTS } from '@/content/legal';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata() {
  return buildPageMetadata({
    title: 'Privacy Policy',
    description: LEGAL_DOCUMENTS.privacy.subtitle,
    path: ROUTES.PRIVACY,
    ogSection: 'Legal',
  });
}

export default function PrivacyPage() {
  return <LegalPageView doc={LEGAL_DOCUMENTS.privacy} />;
}
