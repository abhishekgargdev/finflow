import type { AuthIllustrationKind } from '@/content/auth';
import { AuthIllustration } from '@/modules/auth/components/auth-illustration';

export interface AuthHeaderProps {
  title: string;
  subtitle: string;
  illustration?: AuthIllustrationKind;
}

/**
 * Consistent heading, subheading, and optional animated icon emblem above auth forms.
 */
export function AuthHeader({ title, subtitle, illustration }: AuthHeaderProps) {
  return (
    <div className="w-full min-w-0 space-y-3">
      {illustration ? <AuthIllustration kind={illustration} size="sm" /> : null}
      <div className="space-y-1.5">
        <h2 className="text-2xl font-semibold tracking-tight text-fg [text-wrap:balance]">
          {title}
        </h2>
        <p className="text-sm text-fg-muted leading-relaxed">{subtitle}</p>
      </div>
    </div>
  );
}
