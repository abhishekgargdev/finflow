'use client';

import { useEffect, useRef } from 'react';
import { useToast } from '@/components/ui/toast';

/**
 * Instructs the active service worker to purge cached API and runtime responses
 * (invoked on user sign-out to prevent cross-account cache exposure).
 */
export function clearServiceWorkerApiCache(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_API_CACHE' });
}

/**
 * Registers the FinFlow service worker for offline shell caching, API caching,
 * Background Sync, Web Push, and prompts users with a reload toast when a new version is ready.
 */
export function ServiceWorkerRegistrar() {
  const { toast } = useToast();
  const promptedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let reloading = false;
    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };

    const promptForUpdate = (waitingWorker: ServiceWorker) => {
      if (promptedRef.current) return;
      promptedRef.current = true;
      toast({
        variant: 'info',
        title: 'FinFlow update ready',
        description: 'A newer version of FinFlow is downloaded and ready to activate.',
        durationMs: 20_000,
        actionLabel: 'Reload to update',
        onAction: () => {
          waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        },
      });
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    let registration: ServiceWorkerRegistration | null = null;
    const onUpdateFound = () => {
      const installing = registration?.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          promptForUpdate(installing);
        }
      });
    };

    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        if (registration.waiting && navigator.serviceWorker.controller) {
          promptForUpdate(registration.waiting);
        }
        registration.addEventListener('updatefound', onUpdateFound);
      } catch {
        // Ignore registration failures in restricted browser sandboxes
      }
    };

    void register();

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      registration?.removeEventListener('updatefound', onUpdateFound);
    };
  }, [toast]);

  return null;
}
