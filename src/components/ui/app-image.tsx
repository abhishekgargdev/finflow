'use client';

import Image from 'next/image';
import { useState, type ReactNode } from 'react';
import { Illustration, type IllustrationKey } from '@/components/illustrations';
import { IMAGE_MANIFEST, type ImageAssetKey } from '@/constants/images';
import { buildCloudinaryPublicUrl } from '@/lib/cloudinary-url';
import { cn } from '@/lib/utils';

export interface AppImageProps {
  /** Key from IMAGE_MANIFEST; auto-populates src, dark/light variants, blurDataURL, aspect ratio, and fallback. */
  imageKey?: ImageAssetKey;
  /** Optional Cloudinary public_id (automatically builds f_auto, q_auto responsive URL). */
  cloudinaryPublicId?: string;
  /** Optional Cloudinary cloud name override (defaults to NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME). */
  cloudinaryCloudName?: string;
  /** Optional Cloudinary resize crop mode. */
  cloudinaryCrop?: 'fill' | 'fit' | 'limit' | 'thumb' | 'scale';
  /** Optional Cloudinary gravity mode (e.g., "face" for avatars, "auto" for covers). */
  cloudinaryGravity?: 'auto' | 'face' | 'center';
  /** Optional PDF page number (renders page N as image thumbnail). */
  cloudinaryPage?: number;
  /** Explicit image source path when not using imageKey. */
  src?: string;
  /** Optional dark-theme asset path. */
  darkSrc?: string;
  /** Optional light-theme asset path. */
  lightSrc?: string;
  /** Required accessibility description (use "" together with decorative={true} for decorative visuals). */
  alt: string;
  /** Marks image purely decorative with alt="" and aria-hidden="true". */
  decorative?: boolean;
  /** Intrinsic width in pixels (defaults from manifest when imageKey is supplied). */
  width?: number;
  /** Intrinsic height in pixels (defaults from manifest when imageKey is supplied). */
  height?: number;
  /** CSS aspect-ratio value preventing layout shift (e.g. "16 / 9", "4 / 3"). */
  aspectRatio?: string;
  /** SVG illustration shown automatically if the image fails to load. */
  fallbackIllustration?: IllustrationKey;
  /** Responsive sizes hint for next/image srcset selection. */
  sizes?: string;
  /** Preload only for above-the-fold hero images; defaults to lazy loading below the fold. */
  priority?: boolean;
  /** Base64 blur placeholder data URL. */
  blurDataURL?: string;
  /** Object fit mode inside the fixed aspect-ratio frame. */
  fit?: 'cover' | 'contain';
  /** Optional overlay children rendered inside the frame (e.g., gradient caption). */
  children?: ReactNode;
  className?: string;
  imageClassName?: string;
}

/**
 * Production image wrapper built over next/image:
 * - Fixed aspect-ratio container preventing CLS
 * - Required alt text (or explicit decorative flag)
 * - Lazy loading by default (priority reserved for hero)
 * - Automatic SVG illustration fallback on load error
 * - Supports Cloudinary public IDs with f_auto, q_auto optimization
 * - Seamless dark/light theme image switching without SSR hydration mismatch
 */
export function AppImage({
  imageKey,
  cloudinaryPublicId,
  cloudinaryCloudName,
  cloudinaryCrop,
  cloudinaryGravity,
  cloudinaryPage,
  src,
  darkSrc,
  lightSrc,
  alt,
  decorative = false,
  width,
  height,
  aspectRatio,
  fallbackIllustration,
  sizes = '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 600px',
  priority = false,
  blurDataURL,
  fit = 'cover',
  children,
  className,
  imageClassName,
}: AppImageProps) {
  const [failed, setFailed] = useState(false);

  const entry = imageKey ? IMAGE_MANIFEST[imageKey] : undefined;
  const resolvedWidth = width ?? entry?.width ?? 1200;
  const resolvedHeight = height ?? entry?.height ?? 675;
  const cloudinarySrc = cloudinaryPublicId
    ? buildCloudinaryPublicUrl(cloudinaryPublicId, {
        cloudName: cloudinaryCloudName,
        width: resolvedWidth,
        height: cloudinaryCrop === 'fill' ? resolvedHeight : undefined,
        crop: cloudinaryCrop ?? 'limit',
        gravity: cloudinaryGravity,
        page: cloudinaryPage,
        format: cloudinaryPage ? 'jpg' : 'auto',
        quality: 'auto',
      })
    : '';
  const resolvedSrc = src || cloudinarySrc || entry?.src || '';
  const resolvedDarkSrc = darkSrc ?? entry?.darkSrc;
  const resolvedLightSrc = lightSrc ?? entry?.lightSrc;
  const resolvedBlur = blurDataURL ?? entry?.blurDataURL;
  const resolvedAspect =
    aspectRatio ?? entry?.aspectRatio ?? `${resolvedWidth} / ${resolvedHeight}`;
  const resolvedFallback: IllustrationKey =
    fallbackIllustration ?? entry?.fallbackIllustration ?? 'emptyBox';
  const resolvedAlt = decorative ? '' : alt || entry?.alt || 'FinFlow illustration';

  const hasDualVariants = Boolean(
    resolvedDarkSrc && resolvedLightSrc && resolvedDarkSrc !== resolvedLightSrc,
  );
  const objectClass = fit === 'contain' ? 'object-contain' : 'object-cover';

  return (
    <div
      style={{ aspectRatio: resolvedAspect }}
      className={cn(
        'relative w-full overflow-hidden rounded-2xl border border-line bg-surface-subtle/60',
        className,
      )}
    >
      {failed || !resolvedSrc ? (
        <div
          className="absolute inset-0 flex items-center justify-center p-6 bg-surface"
          aria-hidden={decorative ? true : undefined}
        >
          <Illustration
            name={resolvedFallback}
            alt={decorative ? '' : resolvedAlt}
            decorative={decorative}
            size="lg"
          />
        </div>
      ) : hasDualVariants && resolvedDarkSrc && resolvedLightSrc ? (
        <>
          <Image
            src={resolvedLightSrc}
            alt={resolvedAlt}
            aria-hidden={decorative ? true : undefined}
            fill
            sizes={sizes}
            priority={priority}
            loading={priority ? undefined : 'lazy'}
            placeholder={resolvedBlur ? 'blur' : 'empty'}
            blurDataURL={resolvedBlur}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className={cn(objectClass, 'dark:hidden', imageClassName)}
          />
          <Image
            src={resolvedDarkSrc}
            alt={resolvedAlt}
            aria-hidden={decorative ? true : undefined}
            fill
            sizes={sizes}
            priority={priority}
            loading={priority ? undefined : 'lazy'}
            placeholder={resolvedBlur ? 'blur' : 'empty'}
            blurDataURL={resolvedBlur}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className={cn(objectClass, 'hidden dark:block', imageClassName)}
          />
        </>
      ) : (
        <Image
          src={resolvedSrc}
          alt={resolvedAlt}
          aria-hidden={decorative ? true : undefined}
          fill
          sizes={sizes}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          placeholder={resolvedBlur ? 'blur' : 'empty'}
          blurDataURL={resolvedBlur}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={cn(objectClass, imageClassName)}
        />
      )}
      {children}
    </div>
  );
}
