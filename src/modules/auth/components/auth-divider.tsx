export interface AuthDividerProps {
  label?: string;
}

/**
 * Accessible horizontal divider separating primary credentials from social sign-in.
 */
export function AuthDivider({ label = 'or continue with email' }: AuthDividerProps) {
  return (
    <div className="relative py-2" role="separator" aria-label={label}>
      <div className="absolute inset-0 flex items-center" aria-hidden="true">
        <div className="w-full border-t border-line" />
      </div>
      <div className="relative flex justify-center text-xs">
        <span className="bg-surface px-3 text-fg-muted">{label}</span>
      </div>
    </div>
  );
}
