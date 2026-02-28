'use client';

import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { SocialButton } from '@/modules/auth/components/social-button';

export interface GoogleSignInButtonProps {
  onSuccess: () => void;
  label?: string;
  disabled?: boolean;
}

/**
 * Popup-based Google OAuth sign-in trigger compatible with cross-origin iframe previews.
 * Opens Google's authorize URL directly and validates exact same-origin postMessage completion.
 */
export function GoogleSignInButton({
  onSuccess,
  label = 'Continue with Google',
  disabled = false,
}: GoogleSignInButtonProps) {
  const { toast } = useToast();
  const [connecting, setConnecting] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      const data = event.data as { type?: string; error?: string } | null;
      if (data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        toast({
          variant: 'success',
          title: 'Signed in with Google',
          description: 'Redirecting to your workspace.',
        });
        onSuccess();
      } else if (data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        toast({
          variant: 'error',
          title: 'Google sign-in failed',
          description: data.error || 'Please try again.',
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onSuccess, toast]);

  const handleClick = async () => {
    setConnecting(true);
    try {
      const res = await http.get<{ configured: boolean; url: string | null }>(
        API_ROUTES.AUTH_GOOGLE_URL,
      );

      if (!res.data.configured || !res.data.url) {
        setConnecting(false);
        toast({
          variant: 'info',
          title: 'Google Sign-In not configured',
          description:
            'Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets to enable Google Sign-In.',
        });
        return;
      }

      const popup = window.open(
        res.data.url,
        'finflow_google_oauth',
        'width=560,height=680,noopener=no',
      );
      if (!popup) {
        setConnecting(false);
        toast({
          variant: 'warning',
          title: 'Popup blocked',
          description: 'Please allow popups for this site to continue with Google Sign-In.',
        });
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);

        // Fallback check in case provider COOP headers severed window.opener
        try {
          const sessionRes = await http.get<{ user: unknown }>(API_ROUTES.AUTH_SESSION, {
            retries: 0,
            skipAuthRedirect: true,
          });
          if (sessionRes.data?.user) {
            onSuccess();
          }
        } catch {
          // User closed popup without completing auth
        }
      }, 500);
    } catch {
      setConnecting(false);
      toast({
        variant: 'error',
        title: 'Unable to start Google Sign-In',
        description: 'Please try again or sign in with email and password.',
      });
    }
  };

  return (
    <SocialButton
      provider="google"
      loading={connecting}
      disabled={disabled}
      onClick={handleClick}
    >
      {label}
    </SocialButton>
  );
}
