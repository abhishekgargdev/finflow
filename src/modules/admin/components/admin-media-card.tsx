'use client';

import { Check, Copy, Image as ImageIcon } from 'lucide-react';
import { useState } from 'react';
import { MediaUploader } from '@/components/media';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import type { MediaAssetDTO } from '@/modules/media/schema';

export function AdminPublicMediaCard() {
  const { toast } = useToast();
  const [kind, setKind] = useState<'blog_cover' | 'og_image'>('blog_cover');
  const [uploadedAsset, setUploadedAsset] = useState<MediaAssetDTO | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast({ title: 'Public ID copied to clipboard', variant: 'success' });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ title: 'Copy failed', variant: 'error' });
    }
  };

  return (
    <Card variant="glass" padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-accent" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-fg">Editorial &amp; OG Media Publisher</h3>
            <p className="text-xs text-fg-muted">
              Admin-only public Cloudinary assets for blog covers and OpenGraph cards.
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-1 text-xs">
          <button
            type="button"
            onClick={() => setKind('blog_cover')}
            className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
              kind === 'blog_cover' ? 'bg-accent text-accent-fg font-medium' : 'text-fg-muted hover:text-fg'
            }`}
          >
            Blog Cover
          </button>
          <button
            type="button"
            onClick={() => setKind('og_image')}
            className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
              kind === 'og_image' ? 'bg-accent text-accent-fg font-medium' : 'text-fg-muted hover:text-fg'
            }`}
          >
            OG Image
          </button>
        </div>
      </div>

      <MediaUploader
        kind={kind}
        onUploaded={(asset) => {
          setUploadedAsset(asset);
          toast({ title: 'Public media uploaded', variant: 'success' });
        }}
      />

      {uploadedAsset ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle/60 px-3 py-2 text-xs">
          <div className="min-w-0">
            <p className="font-medium text-fg truncate">Public ID: {uploadedAsset.publicId}</p>
            <p className="text-fg-muted truncate">{uploadedAsset.deliveryUrl}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void handleCopy(uploadedAsset.publicId)}
            leftIcon={copied ? <Check className="h-3.5 w-3.5 text-gain" /> : <Copy className="h-3.5 w-3.5" />}
          >
            {copied ? 'Copied' : 'Copy ID'}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
