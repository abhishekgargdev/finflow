// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MediaUploader, StorageUsageCard } from '@/components/media';
import { AppImage } from '@/components/ui/app-image';
import { http } from '@/lib/http';
import * as mediaHooks from '@/modules/media/hooks';
import type { MediaAssetDTO, MediaUsageDTO } from '@/modules/media/schema';

vi.mock('next/image', () => ({
  default: function MockNextImage(props: {
    src: string;
    alt: string;
    className?: string;
    referrerPolicy?: string;
  }) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={props.src} alt={props.alt} className={props.className} data-referrer={props.referrerPolicy} />;
  },
}));

describe('Media UI Components', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates file size client-side and renders mobile camera capture for receipt uploads', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/mock-receipt');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const onUploaded = vi.fn();
    const onError = vi.fn();
    const mockAsset: MediaAssetDTO = {
      id: 'media-1',
      workspaceId: 'ws-1',
      userId: 'u-1',
      kind: 'receipt',
      publicId: 'finflow/test/ws-1/receipt/r1',
      folder: 'finflow/test/ws-1/receipt',
      resourceType: 'image',
      deliveryType: 'authenticated',
      format: 'png',
      mimeType: 'image/png',
      bytes: 1024,
      width: 400,
      height: 600,
      originalName: 'receipt.png',
      deliveryUrl: '/api/media/media-1/url',
      thumbnailUrl: '/api/media/media-1/url',
      linkedEntity: null,
      status: 'active',
      temporary: false,
      expiresAt: null,
      createdAt: new Date().toISOString(),
    };

    const uploadSpy = vi.spyOn(mediaHooks, 'uploadMediaAsset').mockResolvedValue(mockAsset);

    const { container } = render(
      <MediaUploader kind="receipt" allowCamera onUploaded={onUploaded} onError={onError} />,
    );

    const cameraInput = container.querySelector('input[capture="environment"]');
    expect(cameraInput).not.toBeNull();

    const fileInputs = container.querySelectorAll('input[type="file"]');
    const primaryInput = fileInputs[0] as HTMLInputElement;

    // Oversized file rejected immediately before upload call
    const bigFile = new File([new Uint8Array(100)], 'huge.png', { type: 'image/png' });
    Object.defineProperty(bigFile, 'size', { value: 12 * 1024 * 1024 });
    fireEvent.change(primaryInput, { target: { files: [bigFile] } });

    expect(await screen.findByRole('alert')).toHaveTextContent(/exceeds the 10 MB limit/i);
    expect(uploadSpy).not.toHaveBeenCalled();

    // Valid receipt triggers uploadMediaAsset and onUploaded
    const validFile = new File(['png-bytes'], 'receipt.png', { type: 'image/png' });
    fireEvent.change(primaryInput, { target: { files: [validFile] } });

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalledWith(mockAsset);
    });
  });

  it('displays StorageUsageCard progress bar, breakdown, and 80% warning alert', () => {
    const nearLimitUsage: MediaUsageDTO = {
      workspaceUsedBytes: 850 * 1024 * 1024,
      workspaceAssetsCount: 18,
      breakdown: [
        { kind: 'receipt', count: 12, bytes: 350 * 1024 * 1024 },
        { kind: 'document', count: 6, bytes: 500 * 1024 * 1024 },
      ],
      cloudinaryConfigured: true,
      planName: 'Free',
      planUsedBytes: 850 * 1024 * 1024,
      planLimitBytes: 1024 * 1024 * 1024,
      usagePct: 83,
      warningThresholdPct: 80,
      isNearLimit: true,
      resourcesCount: 18,
    };

    render(<StorageUsageCard usage={nearLimitUsage} />);

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '83');
    expect(screen.getByRole('alert')).toHaveTextContent(/reached 83.0%/i);
    expect(screen.getByText(/12 files/i)).toBeInTheDocument();
  });

  it('renders AppImage with Cloudinary f_auto,q_auto optimization when cloudinaryPublicId is provided', () => {
    render(
      <AppImage
        cloudinaryPublicId="finflow/production/ws1/blog_cover/ledger"
        cloudinaryCloudName="demo-cloud"
        cloudinaryCrop="fill"
        cloudinaryGravity="auto"
        alt="Ledger architecture"
        width={960}
        height={540}
      />,
    );

    const img = screen.getByAltText('Ledger architecture');
    expect(img).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo-cloud/image/upload/w_960,h_540,c_fill,g_auto,fl_strip_profile,f_auto,q_auto/finflow/production/ws1/blog_cover/ledger',
    );
  });

  it('unwraps standard { data, meta } API envelopes in uploadMediaAsset', async () => {
    const signedPayload = {
      mode: 'local' as const,
      intentId: 'intent-1',
      kind: 'receipt' as const,
      folder: 'finflow/test/ws1/receipt',
      publicId: 'finflow/test/ws1/receipt/uuid-1',
      resourceType: 'auto' as const,
      deliveryType: 'authenticated' as const,
      allowedFormats: ['jpg', 'png', 'pdf'],
      maxFileSizeBytes: 10 * 1024 * 1024,
      uploadUrl: null,
      cloudName: null,
      apiKey: null,
      signature: null,
      timestamp: 1700000000,
      signedParams: {},
    };
    const registeredAsset: MediaAssetDTO = {
      id: 'media-99',
      workspaceId: 'ws1',
      userId: 'u1',
      kind: 'receipt',
      publicId: 'finflow/test/ws1/receipt/uuid-1',
      folder: 'finflow/test/ws1/receipt',
      resourceType: 'image',
      deliveryType: 'authenticated',
      format: 'png',
      mimeType: 'image/png',
      bytes: 12,
      width: 100,
      height: 100,
      originalName: 'bill.png',
      deliveryUrl: '/api/media/media-99/url',
      thumbnailUrl: '/api/media/media-99/url',
      linkedEntity: null,
      status: 'active',
      temporary: false,
      expiresAt: null,
      createdAt: new Date().toISOString(),
    };

    const postSpy = vi
      .spyOn(http, 'post')
      .mockResolvedValueOnce({ data: signedPayload, meta: { requestId: 'r1' } as never })
      .mockResolvedValueOnce({ data: registeredAsset, meta: { requestId: 'r2' } as never });

    const file = new File(['png-content'], 'bill.png', { type: 'image/png' });
    const result = await mediaHooks.uploadMediaAsset({
      kind: 'receipt',
      file,
    });

    expect(postSpy).toHaveBeenCalledTimes(2);
    expect(result.id).toBe('media-99');
    expect(result.deliveryUrl).toBe('/api/media/media-99/url');
  });
});
