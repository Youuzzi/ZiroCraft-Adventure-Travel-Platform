import { afterEach, describe, expect, it, vi } from 'vitest';
import { MediaPublicDeliveryGateway } from '../../../../src/modules/media/media-public-delivery.gateway.js';
import { LocalFilesystemStorageAdapter } from '../../../../src/modules/media/local-filesystem-storage.adapter.js';

const input = {
  mediaAssetId: '11111111-1111-4111-8111-111111111111',
  profile: 'PUBLIC_DISPLAY' as const,
  storageKey: 'private/derived/asset-1/display',
  objectVersion: 'display-generation-001',
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function configure() {
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_URL', 'https://delivery.example.invalid/');
  vi.stubEnv('MEDIA_PUBLIC_DELIVERY_GATEWAY_API_KEY', 'ci-delivery-key');
}

describe('MediaPublicDeliveryGateway', () => {
  it('uses local delivery without requiring an external cache service', async () => {
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    const local = {
      createPublicReference: vi.fn(async () => ({
        url: 'https://nun.example.com/public/media',
        objectVersion: input.objectVersion,
      })),
    } as unknown as LocalFilesystemStorageAdapter;
    const gateway = new MediaPublicDeliveryGateway(local);
    await expect(gateway.createPublicReference(input)).resolves.toMatchObject({
      objectVersion: input.objectVersion,
    });
    await expect(
      gateway.invalidateMediaAsset({
        mediaAssetId: input.mediaAssetId,
        objectVersions: [input.objectVersion],
        idempotencyKey: 'local-invalidate-1',
      }),
    ).resolves.toBeUndefined();
    expect(local.createPublicReference).toHaveBeenCalledOnce();
  });
  it('returns only a URL bound to the exact derivative version', async () => {
    configure();
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            url: 'https://cdn.example.invalid/media/opaque-image',
            objectVersion: input.objectVersion,
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(new MediaPublicDeliveryGateway().createPublicReference(input)).resolves.toEqual({
      url: 'https://cdn.example.invalid/media/opaque-image',
      objectVersion: input.objectVersion,
    });
    const [url, request] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe('https://delivery.example.invalid/v1/public-references');
    expect((request.headers as Record<string, string>).authorization).toBe(
      'Bearer ci-delivery-key',
    );
    expect(JSON.parse(String(request.body))).toMatchObject({
      mediaAssetId: input.mediaAssetId,
      storageKey: input.storageKey,
      objectVersion: input.objectVersion,
    });
  });

  it('rejects a public reference bound to another object version', async () => {
    configure();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              url: 'https://cdn.example.invalid/media/wrong',
              objectVersion: 'different-version',
            }),
            { status: 200 },
          ),
      ),
    );
    await expect(
      new MediaPublicDeliveryGateway().createPublicReference(input),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_PUBLIC_DELIVERY_INVALID_RESPONSE' } });
  });

  it('rejects non-HTTPS public references', async () => {
    configure();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              url: 'http://cdn.example.invalid/media/insecure',
              objectVersion: input.objectVersion,
            }),
            { status: 200 },
          ),
      ),
    );
    await expect(
      new MediaPublicDeliveryGateway().createPublicReference(input),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_PUBLIC_DELIVERY_INVALID_RESPONSE' } });
  });

  it('accepts cache invalidation only after explicit adapter acknowledgement', async () => {
    configure();
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ accepted: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      new MediaPublicDeliveryGateway().invalidateMediaAsset({
        mediaAssetId: input.mediaAssetId,
        objectVersions: [input.objectVersion],
        idempotencyKey: 'media-invalidate-001',
      }),
    ).resolves.toBeUndefined();
    expect(
      JSON.parse(String((fetchMock.mock.calls[0] as unknown as [URL, RequestInit])[1].body)),
    ).toMatchObject({ mediaAssetId: input.mediaAssetId, objectVersions: [input.objectVersion] });
  });
});
