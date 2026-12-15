'use client';

import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  RotateCcw,
  UploadCloud,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { MEDIA_RULES, type MediaUploadKind } from '@/constants/media';
import { cn } from '@/lib/utils';
import { uploadMediaAsset } from '@/modules/media/hooks';
import type { MediaAssetDTO, MediaLinkedEntity } from '@/modules/media/schema';

export interface MediaUploaderProps {
  kind: MediaUploadKind;
  linkedEntity?: MediaLinkedEntity;
  onUploaded: (asset: MediaAssetDTO) => void | Promise<void>;
  onError?: (message: string) => void;
  allowCamera?: boolean;
  disabled?: boolean;
  label?: string;
  helperText?: string;
  className?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateFileClient(kind: MediaUploadKind, file: File): string | null {
  const rule = MEDIA_RULES[kind];
  if (file.size > rule.maxBytes) {
    const maxMb = (rule.maxBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '');
    return `${file.name} exceeds the ${maxMb} MB limit for ${rule.label}`;
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const normalizedExt = ext === 'jpeg' ? 'jpg' : ext;
  const allowedExts = rule.allowedFormats.map((f) => (f === 'jpeg' ? 'jpg' : f));
  const mimeAllowed = file.type ? rule.allowedMimeTypes.includes(file.type) : false;

  if (!mimeAllowed && (!normalizedExt || !allowedExts.includes(normalizedExt))) {
    return `Unsupported file format. Allowed: ${rule.allowedFormats.join(', ').toUpperCase()}`;
  }
  return null;
}

export function MediaUploader({
  kind,
  linkedEntity,
  onUploaded,
  onError,
  allowCamera = false,
  disabled = false,
  label,
  helperText,
  className,
}: MediaUploaderProps) {
  const inputId = useId();
  const cameraInputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [uploadedAsset, setUploadedAsset] = useState<MediaAssetDTO | null>(null);

  const rule = MEDIA_RULES[kind];
  const supportsCamera = allowCamera && rule.allowedMimeTypes.some((m) => m.startsWith('image/'));

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      abortRef.current?.abort();
    };
  }, [previewUrl]);

  const startUpload = useCallback(
    async (file: File) => {
      const validationError = validateFileClient(kind, file);
      if (validationError) {
        setErrorMessage(validationError);
        onError?.(validationError);
        return;
      }

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
      setSelectedFile(file);
      setUploadedAsset(null);
      setErrorMessage(null);
      setUploading(true);
      setProgress(5);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const asset = await uploadMediaAsset({
          kind,
          file,
          linkedEntity,
          onProgress: (pct) => setProgress(pct),
          signal: controller.signal,
        });
        setUploadedAsset(asset);
        setProgress(100);
        await onUploaded(asset);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setErrorMessage('Upload canceled');
        } else {
          const message = err instanceof Error ? err.message : 'Upload failed';
          setErrorMessage(message);
          onError?.(message);
        }
      } finally {
        setUploading(false);
        abortRef.current = null;
      }
    },
    [kind, linkedEntity, onError, onUploaded, previewUrl],
  );

  const handleCancel = () => {
    abortRef.current?.abort();
    setUploading(false);
  };

  const handleRetry = () => {
    if (selectedFile) {
      void startUpload(selectedFile);
    }
  };

  const handleReset = () => {
    abortRef.current?.abort();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setUploadedAsset(null);
    setErrorMessage(null);
    setProgress(0);
    if (inputRef.current) inputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  return (
    <div className={cn('space-y-2.5', className)}>
      {label ? <p className="text-xs font-medium text-fg-secondary">{label}</p> : null}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (disabled || uploading) return;
          const file = e.dataTransfer.files?.[0];
          if (file) void startUpload(file);
        }}
        className={cn(
          'rounded-2xl border border-dashed p-4 transition-colors',
          dragging
            ? 'border-accent bg-accent-soft/40'
            : 'border-line bg-surface-subtle/40 hover:border-line-strong',
          disabled && 'opacity-60 pointer-events-none',
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={rule.acceptAttribute}
          disabled={disabled || uploading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void startUpload(file);
          }}
          className="sr-only"
        />

        {supportsCamera ? (
          <input
            ref={cameraInputRef}
            id={cameraInputId}
            type="file"
            accept="image/*"
            capture="environment"
            disabled={disabled || uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void startUpload(file);
            }}
            className="sr-only"
          />
        ) : null}

        {!selectedFile ? (
          <div className="flex flex-col items-center justify-center gap-2 text-center py-2">
            <div className="h-10 w-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center">
              <UploadCloud className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-medium text-fg">
                Drop file here or choose from device
              </p>
              <p className="text-xs text-fg-muted mt-0.5">
                {helperText ?? rule.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => inputRef.current?.click()}
                disabled={disabled || uploading}
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Browse File
              </Button>
              {supportsCamera ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={disabled || uploading}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Take Photo
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={selectedFile.name}
                  className="h-12 w-12 rounded-xl object-cover border border-line shrink-0"
                />
              ) : (
                <div className="h-12 w-12 rounded-xl bg-surface border border-line flex items-center justify-center text-accent shrink-0">
                  {selectedFile.name.toLowerCase().endsWith('.xlsx') ||
                  selectedFile.name.toLowerCase().endsWith('.csv') ? (
                    <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-fg truncate">{selectedFile.name}</p>
                <p className="text-xs text-fg-muted">
                  {formatBytes(selectedFile.size)}
                  {uploading ? ` • Uploading ${progress}%` : uploadedAsset ? ' • Uploaded' : ''}
                </p>
              </div>

              {uploading ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleCancel}
                  aria-label="Cancel upload"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  Cancel
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleReset}
                  aria-label="Clear file"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </div>

            {uploading ? (
              <div
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1.5 w-full overflow-hidden rounded-full bg-surface"
              >
                <div
                  className="h-full rounded-full bg-accent transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            ) : null}

            {uploadedAsset ? (
              <div className="flex items-center gap-1.5 text-xs text-gain">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Verified and saved via FinFlow Media Vault</span>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-loss/40 bg-loss/10 px-3 py-2 text-xs text-loss"
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </span>
          {selectedFile && !uploading ? (
            <Button type="button" size="sm" variant="ghost" onClick={handleRetry}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
