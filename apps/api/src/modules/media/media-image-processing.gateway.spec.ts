import { afterEach, describe, expect, it, vi } from 'vitest';
import { MediaImageProcessingGateway } from './media-image-processing.gateway.js';

const input = {
  storageKey: 'private/quarantine/cms_content/asset-1',
  objectVersion: 'source-generation-001',
  expectedMimeType: 'image/jpeg',
  expectedSizeBytes: 2048,
  expectedChecksumSha256: 'a'.repeat(64),
};
const validResult = {
  sourceObjectVersion: input.objectVersion,
  sourceChecksumSha256: input.expectedChecksumSha256,
  detectedMimeType: 'image/jpeg',
  width: 2400,
  height: 1600,
  totalPixels: 3_840_000,
  exifStripped: true,
  orientationNormalized: true,
  variants: [
    { profile: 'PUBLIC_THUMBNAIL', storageKey: 'private/derived/asset-1/thumb', objectVersion: 'thumb-v1',
      mimeType: 'image/jpeg', sizeBytes: 12000, checksumSha256: 'b'.repeat(64), width: 480, height: 320 },
    { profile: 'PUBLIC_DISPLAY', storageKey: 'private/derived/asset-1/display', objectVersion: 'display-v1',
      mimeType: 'image/jpeg', sizeBytes: 90000, checksumSha256: 'c'.repeat(64), width: 1600, height: 1067 },
  ],
};

function configure() {
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('MEDIA_IMAGE_PROCESSING_GATEWAY_URL', 'https://image-processor.example.invalid/');
  vi.stubEnv('MEDIA_IMAGE_PROCESSING_GATEWAY_API_KEY', 'ci-image-key');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('MediaImageProcessingGateway', () => {
  it('requests byte inspection and safe variants for the exact pinned source version', async () => {
    configure();
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(validResult), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const gateway = new MediaImageProcessingGateway();

    await expect(gateway.inspectAndCreateSafeVariants(input)).resolves.toMatchObject({
      sourceObjectVersion: input.objectVersion,
      exifStripped: true,
      orientationNormalized: true,
      variants: [{ profile: 'PUBLIC_THUMBNAIL' }, { profile: 'PUBLIC_DISPLAY' }],
    });
    const [url, request] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe('https://image-processor.example.invalid/v1/image-inspections');
    expect((request.headers as Record<string, string>).authorization).toBe('Bearer ci-image-key');
    expect(JSON.parse(String(request.body))).toMatchObject({
      storageKey: input.storageKey, objectVersion: input.objectVersion,
    });
    expect(request.redirect).toBe('manual');
  });

  it('rejects a processor response for a different source version', async () => {
    configure();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      ...validResult, sourceObjectVersion: 'different-generation',
    }), { status: 200 })));
    await expect(new MediaImageProcessingGateway().inspectAndCreateSafeVariants(input))
      .rejects.toMatchObject({ response: { code: 'MEDIA_IMAGE_PROCESSING_INVALID_RESPONSE' } });
  });

  it('rejects dimensions that exceed the documented 40 MP ceiling', async () => {
    configure();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      ...validResult, width: 12_000, height: 12_000, totalPixels: 144_000_000,
    }), { status: 200 })));
    await expect(new MediaImageProcessingGateway().inspectAndCreateSafeVariants(input))
      .rejects.toMatchObject({ response: { code: 'MEDIA_IMAGE_PROCESSING_INVALID_RESPONSE' } });
  });

  it('fails closed when metadata stripping is not confirmed', async () => {
    configure();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      ...validResult, exifStripped: false,
    }), { status: 200 })));
    await expect(new MediaImageProcessingGateway().inspectAndCreateSafeVariants(input))
      .rejects.toMatchObject({ response: { code: 'MEDIA_IMAGE_PROCESSING_INVALID_RESPONSE' } });
  });

  it('rejects unsafe variant keys and incomplete variant profiles', async () => {
    configure();
    const invalid = {
      ...validResult,
      variants: validResult.variants.map((variant, index) => index === 0
        ? { ...variant, storageKey: 'public/asset-1/thumb' } : variant),
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(invalid), { status: 200 })));
    await expect(new MediaImageProcessingGateway().inspectAndCreateSafeVariants(input))
      .rejects.toMatchObject({ response: { code: 'MEDIA_IMAGE_PROCESSING_INVALID_RESPONSE' } });
  });

  it('fails closed when the processor is unavailable', async () => {
    configure();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    await expect(new MediaImageProcessingGateway().inspectAndCreateSafeVariants(input))
      .rejects.toMatchObject({ response: { code: 'MEDIA_IMAGE_PROCESSING_UNAVAILABLE' } });
  });
});
