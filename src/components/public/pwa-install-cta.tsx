'use client';

import { CheckCircle2, Download, Share, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { usePWAInstall } from '@/hooks/use-pwa-install';

export function PwaInstallCta() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return (
      <div className="inline-flex items-center gap-2 text-sm font-medium text-gain">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        <span>FinFlow is installed on this device</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <Button
        variant="primary"
        size="lg"
        onClick={() => void install()}
        leftIcon={<Download className="h-4 w-4" />}
      >
        Install FinFlow App
      </Button>
    );
  }

  return (
    <>
      <Button
        variant="primary"
        size="lg"
        onClick={() => setGuideOpen(true)}
        leftIcon={isIOS ? <Share className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
      >
        {isIOS ? 'Install on iPhone / iPad' : 'Install on your phone'}
      </Button>

      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Install FinFlow as an App"
        description="Launch FinFlow directly from your home screen with offline capture and quick shortcuts."
        size="sm"
        footer={
          <Button variant="primary" size="sm" onClick={() => setGuideOpen(false)}>
            Got it
          </Button>
        }
      >
        <div className="space-y-4 text-sm text-fg-secondary">
          <div className="space-y-1.5">
            <p className="font-medium text-fg">On iPhone &amp; iPad (Safari)</p>
            <ol className="list-decimal list-inside space-y-1 text-xs leading-relaxed">
              <li>Tap the Share button in Safari&apos;s toolbar.</li>
              <li>Scroll and select Add to Home Screen.</li>
              <li>Tap Add to open FinFlow in full-screen mode.</li>
            </ol>
          </div>
          <div className="space-y-1.5 pt-3 border-t border-line">
            <p className="font-medium text-fg">On Android &amp; Desktop (Chrome / Edge)</p>
            <ol className="list-decimal list-inside space-y-1 text-xs leading-relaxed">
              <li>Open the browser menu or look for the Install icon in the address bar.</li>
              <li>Choose Install app to pin FinFlow with offline shortcuts.</li>
            </ol>
          </div>
        </div>
      </Modal>
    </>
  );
}
