'use client';

import { useEffect, useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';

export interface CountdownButtonProps extends ButtonProps {
  cooldownSeconds?: number;
  startImmediately?: boolean;
  onAction: () => Promise<void> | void;
  cooldownLabel?: (remainingSeconds: number) => string;
}

/**
 * Action button enforcing a client cooldown timer to prevent resend spam.
 */
export function CountdownButton({
  cooldownSeconds = 60,
  startImmediately = false,
  onAction,
  cooldownLabel,
  children,
  disabled,
  loading,
  ...props
}: CountdownButtonProps) {
  const [remaining, setRemaining] = useState(startImmediately ? cooldownSeconds : 0);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setInterval(() => {
      setRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remaining]);

  const handleClick = async () => {
    if (remaining > 0 || disabled || loading) return;
    await onAction();
    setRemaining(cooldownSeconds);
  };

  const label =
    remaining > 0
      ? cooldownLabel
        ? cooldownLabel(remaining)
        : `Resend in ${remaining}s`
      : children;

  return (
    <Button
      type="button"
      onClick={handleClick}
      disabled={disabled || remaining > 0}
      loading={loading}
      {...props}
    >
      {label}
    </Button>
  );
}
