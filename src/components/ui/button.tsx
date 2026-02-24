import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap shrink-0 transition-all duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-accent text-accent-fg shadow-glow hover:bg-accent-hover',
        secondary:
          'bg-surface-subtle text-fg border border-line hover:border-line-strong hover:bg-surface',
        ghost: 'text-fg-secondary hover:text-fg hover:bg-surface-subtle',
        outline:
          'border border-line bg-transparent text-fg hover:bg-surface-subtle hover:border-line-strong',
        danger: 'bg-loss text-white hover:opacity-90',
        glass: 'glass-panel text-fg hover:border-line-strong',
      },
      size: {
        sm: 'h-9 px-3.5 text-xs min-h-[36px]',
        md: 'h-11 px-4 text-sm min-h-[44px]',
        lg: 'h-12 px-6 text-sm min-h-[48px]',
        icon: 'h-11 w-11 min-h-[44px] min-w-[44px] p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      loading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading}
        className={cn('relative', buttonVariants({ variant, size }), className)}
        {...props}
      >
        {loading && !leftIcon ? (
          <>
            <span className="inline-flex items-center gap-2 opacity-0" aria-hidden="true">
              {children}
              {rightIcon ? <span className="shrink-0">{rightIcon}</span> : null}
            </span>
            <span className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            </span>
          </>
        ) : (
          <>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            ) : leftIcon ? (
              <span className="shrink-0" aria-hidden="true">
                {leftIcon}
              </span>
            ) : null}
            {children}
            {!loading && rightIcon ? (
              <span className="shrink-0" aria-hidden="true">
                {rightIcon}
              </span>
            ) : null}
          </>
        )}
      </button>
    );
  },
);

Button.displayName = 'Button';
