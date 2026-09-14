import Link from 'next/link';
import { ROUTES } from '@/constants/routes';
import type { LegalDocumentConfig } from '@/content/legal';

export function LegalPageView({ doc }: { doc: LegalDocumentConfig }) {
  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-10">
      <header className="space-y-3 border-b border-line pb-8">
        <p className="text-xs font-medium text-accent">
          Legal · Last updated {doc.lastUpdated}
        </p>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-fg">
          {doc.title}
        </h1>
        <p className="text-base text-fg-secondary leading-relaxed">{doc.subtitle}</p>
      </header>

      {doc.verificationNotice ? (
        <div className="rounded-xl border border-warning/35 bg-warning-soft/40 p-4 text-xs text-fg-secondary leading-relaxed">
          <strong className="text-fg font-medium">Review notice: </strong>
          {doc.verificationNotice}
        </div>
      ) : null}

      <div className="space-y-8">
        {doc.sections.map((section) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="text-xl font-semibold tracking-tight text-fg">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="text-sm sm:text-base text-fg-secondary leading-relaxed">
                {paragraph}
              </p>
            ))}
            {section.bullets ? (
              <ul className="list-disc pl-5 space-y-2 text-sm text-fg-secondary leading-relaxed">
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      <footer className="pt-8 border-t border-line flex flex-wrap items-center justify-between gap-4 text-xs text-fg-muted">
        <div className="flex flex-wrap items-center gap-4">
          <Link href={ROUTES.PRIVACY} className="hover:text-fg transition-colors">
            Privacy Policy
          </Link>
          <Link href={ROUTES.TERMS} className="hover:text-fg transition-colors">
            Terms of Service
          </Link>
          <Link href={ROUTES.COOKIES} className="hover:text-fg transition-colors">
            Cookie Policy
          </Link>
        </div>
        <Link href={ROUTES.CONTACT} className="text-accent hover:underline">
          Legal or privacy inquiry →
        </Link>
      </footer>
    </article>
  );
}
