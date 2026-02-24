'use client';

import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { cn } from '@/lib/utils';

export interface FileDropzoneProps {
  accept?: string;
  maxSizeMb?: number;
  multiple?: boolean;
  onFilesSelected: (files: File[]) => void;
  helperText?: string;
  disabled?: boolean;
  className?: string;
}

export function FileDropzone({
  accept = '.csv,.xlsx,.xls',
  maxSizeMb = 10,
  multiple = false,
  onFilesSelected,
  helperText = 'CSV or Excel files up to 10 MB',
  disabled = false,
  className,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const acceptList = accept
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  const validateAndApply = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    const valid: File[] = [];
    const maxBytes = maxSizeMb * 1024 * 1024;

    for (const file of Array.from(incoming)) {
      const lower = file.name.toLowerCase();
      const extensionAllowed =
        acceptList.length === 0 ||
        acceptList.some((ext) => lower.endsWith(ext) || file.type === ext);

      if (!extensionAllowed) {
        setError(`Unsupported file type: ${file.name}`);
        return;
      }
      if (file.size > maxBytes) {
        setError(`${file.name} exceeds the ${maxSizeMb} MB limit.`);
        return;
      }
      valid.push(file);
    }

    setError(null);
    const next = multiple ? valid : valid.slice(0, 1);
    setFiles(next);
    onFilesSelected(next);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    validateAndApply(event.dataTransfer.files);
  };

  const removeFile = (index: number) => {
    const next = files.filter((_, idx) => idx !== index);
    setFiles(next);
    onFilesSelected(next);
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(event) => {
          if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'flex flex-col items-center justify-center rounded-2xl border border-dashed p-7 text-center transition-colors cursor-pointer',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          dragging
            ? 'border-accent bg-accent-soft'
            : 'border-line-strong bg-surface-subtle/50 hover:border-accent/60',
          disabled && 'opacity-50 cursor-not-allowed',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(event) => validateAndApply(event.target.files)}
          className="sr-only"
        />
        <div className="h-11 w-11 rounded-xl bg-accent-soft text-accent flex items-center justify-center mb-3">
          <Upload className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-fg">Drop files here or click to browse</p>
        <p className="text-xs text-fg-muted mt-1">{helperText}</p>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-loss">
          {error}
        </p>
      ) : null}

      {files.length > 0 ? (
        <ul className="space-y-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${file.size}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-surface border border-line px-3.5 py-2.5 text-sm"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="h-4 w-4 text-accent shrink-0" />
                <span className="truncate text-fg font-medium">{file.name}</span>
                <span className="text-xs text-fg-muted shrink-0 tabular-nums">
                  {(file.size / 1024).toFixed(1)} KB
                </span>
              </span>
              <button
                type="button"
                onClick={() => removeFile(index)}
                aria-label={`Remove ${file.name}`}
                className="h-7 w-7 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
