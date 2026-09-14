'use client';

import { Cookie, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CONSENT_POLICY_VERSIONS } from '@/constants/privacy';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';

const CONSENT_COOKIE_NAME = 'finflow_cookie_consent';
const CONSENT_EVENT = 'finflow:open-cookie-settings';
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export type CookieConsentLevel = 'essential' | 'analytics';

function readConsentCookie(): CookieConsentLevel | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${CONSENT_COOKIE_NAME}=`));
  const value = match?.split('=')[1];
  if (value === 'essential' || value === 'analytics') return value;
  return null;
}

function writeConsentCookie(level: CookieConsentLevel): void {
  const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE_NAME}=${level}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${secureAttr}`;
}

/**
 * Triggers the CookieBanner from anywhere in the app (such as the Footer "Cookie settings" link).
 */
export function openCookiePreferences(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT));
  }
}

/**
 * GDPR/DPDP-friendly cookie consent banner.
 * Analytics scripts are only initialized after explicit 'analytics' consent.
 */
export function CookieBanner() {
  const [consent, setConsent] = useState<CookieConsentLevel | null>(() => readConsentCookie());
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const existing = readConsentCookie();
    let timerId: number | null = null;
    if (!existing) {
      // Delay initial banner appearance subtly so first paint stays clean and uncluttered
      timerId = window.setTimeout(() => setVisible(true), 1200);
    }

    const onReopen = () => setVisible(true);
    window.addEventListener(CONSENT_EVENT, onReopen);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener(CONSENT_EVENT, onReopen);
    };
  }, []);

  useEffect(() => {
    const analyticsId = process.env.NEXT_PUBLIC_ANALYTICS_ID;
    if (consent !== 'analytics' || !analyticsId) return;
    // Mark analytics consent enabled cleanly for configured first-party analytics adapters
    document.documentElement.dataset.analyticsConsent = 'granted';
  }, [consent]);

  const handleChoice = (choice: CookieConsentLevel) => {
    writeConsentCookie(choice);
    setConsent(choice);
    setVisible(false);

    // Best-effort server audit record for signed-in users; silently ignored for unauthenticated visitors
    void http
      .post(
        API_ROUTES.PRIVACY_CONSENTS,
        {
          documentType: 'cookies',
          version: CONSENT_POLICY_VERSIONS.cookies,
          accepted: choice === 'analytics',
          preferences: {
            essential: true,
            analytics: choice === 'analytics',
          },
        },
        { skipAuthRedirect: true, timeoutMs: 6000 },
      )
      .catch(() => undefined);
  };

  if (!visible) return null;

  return (
    <aside
      aria-label="Cookie preferences"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-50 rounded-2xl glass-elevated p-5 shadow-float"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-fg">
          <Cookie className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
          <span>Cookie preferences</span>
        </div>
        {consent ? (
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Close cookie preferences"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <p className="text-xs text-fg-secondary leading-relaxed mt-2">
        FinFlow uses essential cookies for secure sessions and theme preferences. Optional
        analytics load only if you opt in.{' '}
        <Link href={ROUTES.COOKIES} className="text-accent hover:underline">
          Read Cookie Policy
        </Link>
        .
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          onClick={() => handleChoice('analytics')}
          className="flex-1"
        >
          Accept analytics
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => handleChoice('essential')}
          className="flex-1"
        >
          Essential only
        </Button>
      </div>
    </aside>
  );
}
