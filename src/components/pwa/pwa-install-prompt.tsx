'use client';

import { Download, Share } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { cn } from '@/lib/utils';

export interface PWAInstallPromptProps {
  compact?: boolean;
  className?: string;
}

/**
 * In-app PWA install prompt that triggers Chromium install flow or displays
 * guided Add to Home Screen instructions on iOS Safari.
 */
export function PWAInstallPrompt({ compact = false, className }: PWAInstallPromptProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [iosModalOpen, setIosModalOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button
        variant="secondary"
        size="sm"
        onClick={install}
        leftIcon={<Download className="h-3.5 w-3.5" />}
        className={cn(compact ? 'px-2.5' : 'w-full justify-center', className)}
      >
        {compact ? 'Install' : 'Install FinFlow'}
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setIosModalOpen(true)}
          leftIcon={<Share className="h-3.5 w-3.5" />}
          className={cn(compact ? 'px-2.5' : 'w-full justify-center', className)}
        >
          {compact ? 'Install' : 'Install on iOS'}
        </Button>

        <Modal
          open={iosModalOpen}
          onClose={() => setIosModalOpen(false)}
          title="Install FinFlow on iOS"
          description="Add FinFlow to your Home Screen for full-screen standalone access."
          size="sm"
          footer={
            <Button variant="primary" size="sm" onClick={() => setIosModalOpen(false)}>
              Got it
            </Button>
          }
        >
          <ol className="space-y-3 text-sm text-fg-secondary list-decimal list-inside">
            <li>
              Tap the <strong className="text-fg">Share</strong> button in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and choose <strong className="text-fg">Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong className="text-fg">Add</strong> to launch FinFlow as a native app.
            </li>
          </ol>
        </Modal>
      </>
    );
  }

  return null;
}
