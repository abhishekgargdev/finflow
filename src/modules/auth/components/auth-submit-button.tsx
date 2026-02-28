'use client';

import { Check } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface AuthSubmitButtonProps extends ButtonProps {
  succeeded?: boolean;
  shakeKey?: number;
}

/**
 * Full-width primary auth submit button supporting spinner, brief success checkmark,
 * and subtle error shake feedback.
 */
export function AuthSubmitButton({
  succeeded = false,
  shakeKey = 0,
  loading = false,
  disabled,
  className,
  children,
  variant = 'primary',
  size = 'md',
  type = 'submit',
  ...props
}: AuthSubmitButtonProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      key={shakeKey}
      animate={!prefersReduced && shakeKey > 0 ? { x: [0, -7, 7, -4, 4, 0] } : undefined}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="w-full min-w-0"
    >
      <Button
        type={type}
        variant={variant}
        size={size}
        loading={loading && !succeeded}
        disabled={disabled || succeeded}
        className={cn(
          'w-full h-11 min-h-[44px]',
          variant === 'primary' &&
            !succeeded &&
            'bg-gradient-to-r from-accent to-accent-hover shadow-glow',
          succeeded && 'bg-gain text-white hover:bg-gain',
          className,
        )}
        leftIcon={succeeded ? <Check className="h-4 w-4" aria-hidden="true" /> : undefined}
        {...props}
      >
        {succeeded ? 'Done' : children}
      </Button>
    </motion.div>
  );
}
