import { notFound } from 'next/navigation';
import { IllustrationsGallery } from '@/components/dev/illustrations-gallery';

export const metadata = {
  title: 'Illustrations & Image System (Dev)',
  robots: { index: false, follow: false },
};

/**
 * Dev-only visual catalog displaying every FinFlow SVG illustration,
 * IllustrationFrame variant, domain glyph, and WebP AppImage manifest asset.
 */
export default function DevIllustrationsPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  return <IllustrationsGallery />;
}
