'use client';

import Link from 'next/link';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { FOOTER_COLUMNS, SITE_META, SOCIAL_LINKS } from '@/content/site';
import { openCookiePreferences } from './cookie-banner';
import { NewsletterForm } from './newsletter-form';

export interface FooterProps {
  showPricing: boolean;
}

export function Footer({ showPricing }: FooterProps) {
  return (
    <footer className="border-t border-line bg-surface/50 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          {/* Brand + Newsletter */}
          <div className="lg:col-span-5 space-y-5">
            <Link
              href={ROUTES.HOME}
              className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-fg"
            >
              <span className="h-8 w-8 rounded-lg bg-accent-soft text-accent font-bold text-sm flex items-center justify-center">
                F
              </span>
              <span>{APP_CONFIG.NAME}</span>
            </Link>
            <p className="text-sm text-fg-secondary leading-relaxed max-w-md">
              {SITE_META.tagline}
            </p>
            <div className="pt-1 max-w-md">
              <p className="text-xs font-medium text-fg mb-2.5">Stay updated with product releases</p>
              <NewsletterForm source="footer" compact />
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title} className="space-y-3">
                <h2 className="text-sm font-semibold text-fg">{column.title}</h2>
                <ul className="space-y-2.5">
                  {column.links
                    .filter((item) => !item.requiresPricingFlag || showPricing)
                    .map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className="text-sm text-fg-muted hover:text-fg transition-colors"
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Quiet Legal Row */}
        <div className="mt-12 pt-6 border-t border-line flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-fg-muted">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              © {new Date().getFullYear()} {SITE_META.copyrightOwner}. All rights reserved.
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={openCookiePreferences}
              className="hover:text-fg transition-colors cursor-pointer underline-offset-4 hover:underline"
            >
              Cookie settings
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {SOCIAL_LINKS.map((social) => (
              <a
                key={social.label}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                title={social.handle}
                className="hover:text-fg transition-colors"
              >
                {social.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
