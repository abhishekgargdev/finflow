'use client';

import { Camera, Crop, Trash2, UploadCloud } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { MEDIA_RULES } from '@/constants/media';
import { uploadMediaAsset } from '@/modules/media/hooks';
import type { MediaAssetDTO } from '@/modules/media/schema';

export interface AvatarUploaderProps {
  currentAvatar?: string | null;
  displayName: string;
  onUploaded: (asset: MediaAssetDTO) => void | Promise<void>;
  onRemove?: () => void | Promise<void>;
  disabled?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0]?.slice(0, 2).toUpperCase() ?? 'U';
  return `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`.toUpperCase();
}

async function renderSquareCroppedFile(
  imageSrc: string,
  fileName: string,
  zoom: number,
  offsetX: number,
  offsetY: number,
): Promise<File> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode selected image'));
    el.src = imageSrc;
  });

  const targetSize = 512;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas cropping is unavailable in this browser');
  }

  const baseScale = Math.max(targetSize / img.width, targetSize / img.height);
  const drawWidth = img.width * baseScale * zoom;
  const drawHeight = img.height * baseScale * zoom;
  const maxShiftX = Math.max(0, (drawWidth - targetSize) / 2);
  const maxShiftY = Math.max(0, (drawHeight - targetSize) / 2);
  const dx = (targetSize - drawWidth) / 2 - (offsetX / 50) * maxShiftX;
  const dy = (targetSize - drawHeight) / 2 - (offsetY / 50) * maxShiftY;

  ctx.clearRect(0, 0, targetSize, targetSize);
  ctx.drawImage(img, dx, dy, drawWidth, drawHeight);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', 0.9),
  );
  if (!blob) {
    throw new Error('Failed to export cropped avatar image');
  }

  const cleanBase = fileName.replace(/\.[^/.]+$/, '') || 'avatar';
  return new File([blob], `${cleanBase}.webp`, { type: 'image/webp' });
}

export function AvatarUploader({
  currentAvatar,
  displayName,
  onUploaded,
  onRemove,
  disabled = false,
}: AvatarUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [zoom, setZoom] = useState(1.1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (cropSrc) URL.revokeObjectURL(cropSrc);
    };
  }, [cropSrc]);

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    if (file.size > MEDIA_RULES.avatar.maxBytes) {
      setErrorMessage('Avatar must be 5 MB or smaller');
      return;
    }
    if (!MEDIA_RULES.avatar.allowedMimeTypes.includes(file.type)) {
      setErrorMessage('Supported formats: JPG, PNG, WebP, or AVIF');
      return;
    }
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setSourceFile(file);
    setZoom(1.1);
    setOffsetX(0);
    setOffsetY(0);
    setCropSrc(URL.createObjectURL(file));
  };

  const handleCloseCropper = () => {
    if (uploading) return;
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
    setSourceFile(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleSaveCrop = async () => {
    if (!cropSrc || !sourceFile) return;
    setUploading(true);
    setProgress(10);
    setErrorMessage(null);

    try {
      const croppedFile = await renderSquareCroppedFile(
        cropSrc,
        sourceFile.name,
        zoom,
        offsetX,
        offsetY,
      );
      const asset = await uploadMediaAsset({
        kind: 'avatar',
        file: croppedFile,
        onProgress: setProgress,
      });
      await onUploaded(asset);
      handleCloseCropper();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to upload avatar');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative h-20 w-20 rounded-2xl overflow-hidden border border-line bg-accent-soft flex items-center justify-center text-accent font-semibold text-xl shrink-0">
          {currentAvatar ? (
            <img
              src={currentAvatar}
              alt={`${displayName} avatar`}
              className="h-full w-full object-cover"
            />
          ) : (
            <span>{getInitials(displayName)}</span>
          )}
        </div>

        <div className="space-y-2">
          <input
            ref={inputRef}
            type="file"
            accept={MEDIA_RULES.avatar.acceptAttribute}
            disabled={disabled || uploading}
            onChange={(e) => handleFileChange(e.target.files?.[0])}
            className="sr-only"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => inputRef.current?.click()}
              disabled={disabled || uploading}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              {currentAvatar ? 'Change Photo' : 'Upload Photo'}
            </Button>
            {currentAvatar && onRemove ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void onRemove()}
                disabled={disabled || uploading}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-fg-muted">
            JPG, PNG, WebP, or AVIF up to 5 MB. Cropped square with face-aware centering.
          </p>
          {errorMessage ? <p className="text-xs text-loss">{errorMessage}</p> : null}
        </div>
      </div>

      <Modal
        open={Boolean(cropSrc)}
        onClose={handleCloseCropper}
        title="Crop Profile Avatar"
        description="Adjust framing and zoom before uploading your square avatar."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={handleCloseCropper} disabled={uploading}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveCrop()} loading={uploading}>
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              Save Avatar
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="mx-auto relative h-52 w-52 overflow-hidden rounded-full border-2 border-accent bg-surface-subtle">
            {cropSrc ? (
              <img
                src={cropSrc}
                alt="Avatar crop preview"
                className="h-full w-full object-cover select-none"
                style={{
                  transform: `scale(${zoom}) translate(${-offsetX * 0.4}%, ${-offsetY * 0.4}%)`,
                }}
              />
            ) : null}
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="flex items-center justify-between text-fg-secondary">
                <span className="inline-flex items-center gap-1">
                  <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                  Zoom
                </span>
                <span>{zoom.toFixed(1)}x</span>
              </span>
              <input
                type="range"
                min={1}
                max={2.4}
                step={0.1}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>

            <label className="block space-y-1">
              <span className="flex items-center justify-between text-fg-secondary">
                <span>Horizontal</span>
                <span>{offsetX}</span>
              </span>
              <input
                type="range"
                min={-50}
                max={50}
                step={2}
                value={offsetX}
                onChange={(e) => setOffsetX(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>

            <label className="block space-y-1">
              <span className="flex items-center justify-between text-fg-secondary">
                <span>Vertical</span>
                <span>{offsetY}</span>
              </span>
              <input
                type="range"
                min={-50}
                max={50}
                step={2}
                value={offsetY}
                onChange={(e) => setOffsetY(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>

            {uploading ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            ) : null}
          </div>
        </div>
      </Modal>
    </div>
  );
}
