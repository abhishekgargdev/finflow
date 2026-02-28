import Link from 'next/link';
import type { ReactNode } from 'react';
import { AUTH_LEGAL_LINKS } from '@/content/auth';

export interface AuthFooterLinksProps {
  primary?: ReactNode;
}

/**
 * Renders the primary contextual auth navigation link and legal/support links below the card.
 */
export function AuthFooterLinks({ primary }: AuthFooterLinksProps) {
  return (
    <footer className="w-full min-w-0 space-y-3 text-center">
      {primary ? <div className="text-sm text-fg-muted">{primary}</div> : null}

      <nav
        aria-label="Legal and support"
        className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-fg-muted"
      >
        {AUTH_LEGAL_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="inline-flex items-center min-h-[36px] px-1 hover:text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
