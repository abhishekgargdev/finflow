import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { PageTransition } from '@/components/loaders';
import { CookieBanner, Footer, PublicNavbar } from '@/components/public';
import { APP_CONFIG } from '@/constants/app';
import { isPricingEnabled } from '@/content/site';
import { verifySessionToken } from '@/lib/auth';
import {
  buildOrganizationJsonLd,
  buildWebApplicationJsonLd,
  buildWebSiteJsonLd,
  serializeJsonLd,
} from '@/lib/seo';

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(APP_CONFIG.SESSION_COOKIE_NAME)?.value;
  const sessionUser = sessionCookie ? await verifySessionToken(sessionCookie) : null;
  const showPricing = isPricingEnabled();

  const orgJsonLd = serializeJsonLd(buildOrganizationJsonLd());
  const webSiteJsonLd = serializeJsonLd(buildWebSiteJsonLd());
  const appJsonLd = serializeJsonLd(buildWebApplicationJsonLd());

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-fg">
      <a
        href="#public-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-accent-fg focus:shadow-float"
      >
        Skip to main content
      </a>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: orgJsonLd }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: webSiteJsonLd }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: appJsonLd }} />

      <PublicNavbar isAuthenticated={Boolean(sessionUser)} showPricing={showPricing} />

      <main id="public-main" tabIndex={-1} className="flex-1 focus:outline-none">
        <PageTransition>{children}</PageTransition>
      </main>

      <Footer showPricing={showPricing} />
      <CookieBanner isAuthenticated={Boolean(sessionUser)} />
    </div>
  );
}
