export interface CloudinaryUrlBuildOptions {
  cloudName?: string;
  resourceType?: 'image' | 'raw' | 'video';
  deliveryType?: 'upload' | 'authenticated';
  width?: number;
  height?: number;
  crop?: 'fill' | 'fit' | 'limit' | 'thumb' | 'scale';
  gravity?: 'auto' | 'face' | 'center';
  format?: 'auto' | 'jpg' | 'png' | 'webp' | 'avif';
  quality?: 'auto' | number;
  page?: number;
  stripMetadata?: boolean;
  version?: number | string;
}

const DEFAULT_PUBLIC_CLOUD_NAME =
  typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME : undefined;

/**
 * Builds an optimized public Cloudinary delivery URL without importing the Node SDK,
 * keeping client components bundle-safe and preserving f_auto / q_auto defaults.
 */
export function buildCloudinaryPublicUrl(
  publicId: string,
  options: CloudinaryUrlBuildOptions = {},
): string {
  const trimmed = publicId.trim().replace(/^\/+/, '');
  if (!trimmed) {
    return '';
  }

  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }

  const cloudName = (options.cloudName || DEFAULT_PUBLIC_CLOUD_NAME || '').trim();
  if (!cloudName) {
    return '';
  }

  const resourceType = options.resourceType ?? 'image';
  const deliveryType = options.deliveryType ?? 'upload';

  if (resourceType === 'raw') {
    const versionPart = options.version ? `v${String(options.version).replace(/^v/, '')}/` : '';
    return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/raw/${deliveryType}/${versionPart}${trimmed}`;
  }

  const transforms: string[] = [];

  if (options.page && options.page > 0) {
    transforms.push(`pg_${Math.floor(options.page)}`);
  }

  if (options.width && options.width > 0) {
    transforms.push(`w_${Math.floor(options.width)}`);
  }

  if (options.height && options.height > 0) {
    transforms.push(`h_${Math.floor(options.height)}`);
  }

  if (options.crop) {
    transforms.push(`c_${options.crop}`);
  } else if (options.width || options.height) {
    transforms.push('c_limit');
  }

  if (options.gravity) {
    transforms.push(`g_${options.gravity}`);
  }

  if (options.stripMetadata !== false) {
    transforms.push('fl_strip_profile');
  }

  transforms.push(`f_${options.format ?? 'auto'}`);
  transforms.push(`q_${options.quality ?? 'auto'}`);

  const transformSegment = transforms.length > 0 ? `${transforms.join(',')}/` : '';
  const versionPart = options.version ? `v${String(options.version).replace(/^v/, '')}/` : '';
  const encodedPath = trimmed
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/${resourceType}/${deliveryType}/${transformSegment}${versionPart}${encodedPath}`;
}

/**
 * Generates an HTML srcset attribute string for responsive Cloudinary images.
 */
export function buildCloudinarySrcSet(
  publicId: string,
  widths: readonly number[],
  options: Omit<CloudinaryUrlBuildOptions, 'width'> = {},
): string {
  return widths
    .map((width) => {
      const url = buildCloudinaryPublicUrl(publicId, { ...options, width, crop: options.crop ?? 'limit' });
      return url ? `${url} ${width}w` : '';
    })
    .filter(Boolean)
    .join(', ');
}
