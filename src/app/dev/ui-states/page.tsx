import { notFound } from 'next/navigation';
import { UiStatesGallery } from '@/components/dev/ui-states-gallery';

export const metadata = {
  title: 'UI States Gallery (Dev)',
  robots: { index: false, follow: false },
};

/**
 * Dev-only gallery rendering every loader, skeleton, overlay, dialog, toast,
 * and empty/error state in one interactive page for visual verification.
 */
export default function DevUiStatesPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  return <UiStatesGallery />;
}
