'use client';

import { ChevronLeft, ChevronRight, Download, Eye, FileText, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';
import { useMediaDeliveryUrlMutation } from '@/modules/media/hooks';

export interface ImageGalleryItem {
  id: string;
  title: string;
  url?: string;
  thumbnailUrl?: string;
  mediaId?: string;
  mimeType?: string;
  bytes?: number;
}

export interface ImageGalleryProps {
  items: readonly ImageGalleryItem[];
  onRemove?: (id: string) => void;
  emptyText?: string;
  compact?: boolean;
  className?: string;
}

export function ImageGallery({
  items,
  onRemove,
  emptyText = 'No attachments uploaded yet.',
  compact = false,
  className,
}: ImageGalleryProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const deliveryMutation = useMediaDeliveryUrlMutation();

  const activeItem = activeIndex !== null ? items[activeIndex] ?? null : null;
  const activeUrl = activeItem
    ? resolvedUrls[activeItem.id] || activeItem.url || activeItem.thumbnailUrl || ''
    : '';

  const handleOpen = async (index: number) => {
    setActiveIndex(index);
    const target = items[index];
    if (!target) return;

    if (target.mediaId && !resolvedUrls[target.id]) {
      try {
        const res = await deliveryMutation.mutateAsync({ mediaId: target.mediaId });
        setResolvedUrls((prev) => ({ ...prev, [target.id]: res.url }));
      } catch {
        // Error toast handled in mutation hook
      }
    }
  };

  if (items.length === 0) {
    return <p className="text-xs text-fg-muted">{emptyText}</p>;
  }

  return (
    <div className={cn('space-y-2', className)}>
      <div className={cn('grid gap-2.5', compact ? 'grid-cols-4 sm:grid-cols-6' : 'grid-cols-2 sm:grid-cols-4')}>
        {items.map((item, idx) => {
          const isPdf = item.mimeType === 'application/pdf' || item.title.toLowerCase().endsWith('.pdf');
          const thumb = item.thumbnailUrl || (!isPdf ? item.url : undefined);

          return (
            <div
              key={item.id}
              className="group relative rounded-xl border border-line bg-surface-subtle/50 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => void handleOpen(idx)}
                className="w-full aspect-square flex flex-col items-center justify-center p-1.5 hover:bg-surface-subtle transition-colors cursor-pointer"
                aria-label={`View ${item.title}`}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={item.title}
                    className="h-full w-full rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-fg-muted px-2">
                    <FileText className="h-6 w-6 text-accent" aria-hidden="true" />
                    <span className="text-[11px] font-medium truncate max-w-full">
                      {isPdf ? 'PDF' : 'File'}
                    </span>
                  </div>
                )}

                <span className="absolute bottom-1.5 right-1.5 h-7 w-7 rounded-lg bg-canvas/80 backdrop-blur-sm text-fg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>

              {onRemove ? (
                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  aria-label={`Remove ${item.title}`}
                  className="absolute top-1.5 right-1.5 h-7 w-7 rounded-lg bg-canvas/85 text-loss hover:bg-loss hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      <Modal
        open={activeItem !== null}
        onClose={() => setActiveIndex(null)}
        title={activeItem?.title ?? 'Attachment Preview'}
        size="lg"
        footer={
          activeItem ? (
            <div className="flex items-center justify-between w-full gap-2">
              <div className="flex items-center gap-1.5">
                {items.length > 1 && activeIndex !== null ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void handleOpen((activeIndex - 1 + items.length) % items.length)
                      }
                      aria-label="Previous attachment"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleOpen((activeIndex + 1) % items.length)}
                      aria-label="Next attachment"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                {activeUrl ? (
                  <a
                    href={activeUrl}
                    download={activeItem.title}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-accent text-accent-fg text-xs font-medium hover:bg-accent-hover transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download
                  </a>
                ) : null}
                <Button variant="secondary" size="sm" onClick={() => setActiveIndex(null)}>
                  Close
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {activeItem ? (
          <div className="flex items-center justify-center min-h-[260px] rounded-xl bg-surface-subtle/50 p-3">
            {deliveryMutation.isPending && !activeUrl ? (
              <p className="text-sm text-fg-muted">Generating secure delivery URL...</p>
            ) : activeItem.mimeType === 'application/pdf' ||
              activeItem.title.toLowerCase().endsWith('.pdf') ? (
              activeUrl ? (
                <iframe
                  src={activeUrl}
                  title={activeItem.title}
                  className="w-full h-[60dvh] rounded-lg border border-line bg-white"
                />
              ) : (
                <p className="text-sm text-fg-muted">PDF preview unavailable.</p>
              )
            ) : activeUrl ? (
              <img
                src={activeUrl}
                alt={activeItem.title}
                className="max-h-[65dvh] w-auto rounded-lg object-contain"
              />
            ) : (
              <p className="text-sm text-fg-muted">Preview unavailable.</p>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
