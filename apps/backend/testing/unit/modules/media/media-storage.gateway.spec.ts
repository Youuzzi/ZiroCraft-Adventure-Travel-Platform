import { afterEach, describe, expect, it, vi } from 'vitest';
import { MediaStorageGateway } from '../../../../src/modules/media/media-storage.gateway.js';

const version = 'provider-version-0007';
const expiresAt = new Date(Date.now() + 60_000).toISOString();

function mockGatewayResponse(body: unknown) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void input;
    void init;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  process.env.NODE_ENV = 'test';
  process.env.MEDIA_STORAGE_GATEWAY_URL = 'http://127.0.0.1:9090';
  process.env.MEDIA_STORAGE_GATEWAY_API_KEY = 'test-only-gateway-key';
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.MEDIA_STORAGE_GATEWAY_URL;
  delete process.env.MEDIA_STORAGE_GATEWAY_API_KEY;
});

describe('MediaStorageGateway immutable object operations', () => {
  it('pins only an object version whose server-verified metadata matches the intent', async () => {
    const fetchMock = mockGatewayResponse({
      objectVersion: version,
      sizeBytes: 128,
      mimeType: 'image/png',
      checksumSha256: 'a'.repeat(64),
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.verifyUploadedObject({
        storageKey: 'private/quarantine/asset-1',
        expectedSizeBytes: 128,
        expectedMimeType: 'image/png',
        expectedChecksumSha256: 'a'.repeat(64),
      }),
    ).resolves.toEqual({
      objectVersion: version,
      sizeBytes: 128,
      mimeType: 'image/png',
      checksumSha256: 'a'.repeat(64),
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/objects/verify-upload');
  });

  it('requests a create-only upload capability to prevent overwriting the quarantine object', async () => {
    const fetchMock = mockGatewayResponse({
      method: 'PUT',
      url: 'https://storage.example.invalid/upload/one',
      headers: { 'content-type': 'image/png' },
      expiresAt,
      providerInternalToken: 'must-not-leak',
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.createUploadTarget({
        storageKey: 'private/quarantine/asset-1',
        mimeType: 'image/png',
        sizeBytes: 128,
        checksumSha256: 'a'.repeat(64),
        expiresAt,
      }),
    ).resolves.toEqual({
      method: 'PUT',
      url: 'https://storage.example.invalid/upload/one',
      headers: { 'content-type': 'image/png' },
      expiresAt,
    });
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.createOnly).toBe(true);
  });

  it('accepts provider-issued POST upload capabilities and preserves the method', async () => {
    mockGatewayResponse({
      method: 'POST',
      url: 'https://storage.example.invalid/upload/one',
      headers: { 'content-type': 'image/png' },
      expiresAt,
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.createUploadTarget({
        storageKey: 'private/quarantine/asset-1',
        mimeType: 'image/png',
        sizeBytes: 128,
        checksumSha256: 'a'.repeat(64),
        expiresAt,
      }),
    ).resolves.toMatchObject({ method: 'POST' });
  });

  it.each([undefined, 'PATCH', 'GET', 'DELETE'])(
    'rejects unsupported or missing upload methods: %s',
    async (method) => {
      mockGatewayResponse({
        ...(method === undefined ? {} : { method }),
        url: 'https://storage.example.invalid/upload/one',
        headers: { 'content-type': 'image/png' },
        expiresAt,
      });
      const gateway = new MediaStorageGateway();

      await expect(
        gateway.createUploadTarget({
          storageKey: 'private/quarantine/asset-1',
          mimeType: 'image/png',
          sizeBytes: 128,
          checksumSha256: 'a'.repeat(64),
          expiresAt,
        }),
      ).rejects.toMatchObject({ response: { code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' } });
    },
  );

  it('rejects upload capability URLs containing credentials or fragments', async () => {
    mockGatewayResponse({
      method: 'PUT',
      url: 'https://user:secret@storage.example.invalid/upload#fragment',
      headers: { 'content-type': 'image/png' },
      expiresAt,
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.createUploadTarget({
        storageKey: 'private/quarantine/asset-1',
        mimeType: 'image/png',
        sizeBytes: 128,
        checksumSha256: 'a'.repeat(64),
        expiresAt,
      }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' } });
  });

  it('rejects control characters in provider capability headers', async () => {
    mockGatewayResponse({
      method: 'PUT',
      url: 'https://storage.example.invalid/upload/one',
      headers: { 'x-storage-capability': 'token\r\nInjected: true' },
      expiresAt,
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.createUploadTarget({
        storageKey: 'private/quarantine/asset-1',
        mimeType: 'image/png',
        sizeBytes: 128,
        checksumSha256: 'a'.repeat(64),
        expiresAt,
      }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_STORAGE_GATEWAY_INVALID_RESPONSE' } });
  });

  it('rejects malformed expected MIME types before contacting storage', async () => {
    const fetchMock = mockGatewayResponse({});
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.verifyUploadedObject({
        storageKey: 'private/quarantine/asset-1',
        expectedSizeBytes: 128,
        expectedMimeType: 'image/png\r\ncontent-type:text/html',
        expectedChecksumSha256: 'a'.repeat(64),
      }),
    ).rejects.toMatchObject({
      response: { code: 'MEDIA_STORAGE_GATEWAY_INVALID_VERIFICATION_REQUEST' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails closed when verified object metadata differs from the authorized upload', async () => {
    mockGatewayResponse({
      objectVersion: version,
      sizeBytes: 127,
      mimeType: 'image/png',
      checksumSha256: 'a'.repeat(64),
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.verifyUploadedObject({
        storageKey: 'private/quarantine/asset-1',
        expectedSizeBytes: 128,
        expectedMimeType: 'image/png',
        expectedChecksumSha256: 'a'.repeat(64),
      }),
    ).rejects.toMatchObject({
      response: { code: 'MEDIA_STORAGE_GATEWAY_OBJECT_VERIFICATION_FAILED' },
    });
  });

  it('creates a read capability for the exact pinned version only', async () => {
    const fetchMock = mockGatewayResponse({
      url: 'https://storage.example.invalid/read/one',
      expiresAt,
      objectVersion: version,
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.createVersionedReadTarget({
        storageKey: 'private/quarantine/asset-1',
        objectVersion: version,
        expiresAt,
      }),
    ).resolves.toEqual({
      url: 'https://storage.example.invalid/read/one',
      expiresAt,
      objectVersion: version,
    });
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(requestBody.objectVersion).toBe(version);
  });

  it('does not treat an unconfirmed exact-version deletion as success', async () => {
    mockGatewayResponse({ objectVersion: version, deleted: false, alreadyAbsent: false });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.deleteObjectVersion({
        storageKey: 'private/quarantine/asset-1',
        objectVersion: version,
      }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_STORAGE_GATEWAY_DELETE_UNCONFIRMED' } });
  });

  it('accepts an idempotent confirmation that the exact version is already absent', async () => {
    const fetchMock = mockGatewayResponse({
      objectVersion: version,
      deleted: false,
      alreadyAbsent: true,
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.deleteObjectVersion({
        storageKey: 'private/quarantine/asset-1',
        objectVersion: version,
      }),
    ).resolves.toBeUndefined();
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/object-versions/delete');
  });
  it('confirms an unpinned quarantine key is absent only when the provider reports zero versions', async () => {
    const fetchMock = mockGatewayResponse({
      storageKey: 'private/quarantine/asset-1',
      objectVersions: [],
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.verifyObjectAbsent({ storageKey: 'private/quarantine/asset-1' }),
    ).resolves.toBeUndefined();
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/objects/inspect');
  });

  it('fails closed when an unpinned quarantine key has any provider version', async () => {
    mockGatewayResponse({
      storageKey: 'private/quarantine/asset-1',
      objectVersions: ['unknown-provider-version'],
    });
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.verifyObjectAbsent({ storageKey: 'private/quarantine/asset-1' }),
    ).rejects.toMatchObject({
      response: { code: 'MEDIA_STORAGE_GATEWAY_OBJECT_ABSENCE_UNCONFIRMED' },
    });
  });

  it('streams only the exact pinned safe image version through the authenticated gateway', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'content-type': 'image/jpeg', 'content-length': '3' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    process.env.NODE_ENV = 'test';
    process.env.MEDIA_STORAGE_GATEWAY_URL = 'http://127.0.0.1:9090';
    process.env.MEDIA_STORAGE_GATEWAY_API_KEY = 'test-only-gateway-key';
    const gateway = new MediaStorageGateway();

    const result = await gateway.streamVersionedObject({
      storageKey: 'private/derived/asset-1/display',
      objectVersion: version,
      maxSizeBytes: 1024,
    });
    const chunks: Buffer[] = [];
    for await (const chunk of result.body) chunks.push(Buffer.from(chunk));

    expect(result.mimeType).toBe('image/jpeg');
    expect(result.sizeBytes).toBe(3);
    expect(Buffer.concat(chunks)).toEqual(Buffer.from([1, 2, 3]));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/object-versions/read');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      storageKey: 'private/derived/asset-1/display',
      objectVersion: version,
    });
    expect((fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>).authorization).toBe(
      'Bearer test-only-gateway-key',
    );
  });

  it('rejects unsafe media types from the private object read gateway', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('<script/>', {
            status: 200,
            headers: { 'content-type': 'text/html', 'content-length': '9' },
          }),
      ),
    );
    process.env.NODE_ENV = 'test';
    process.env.MEDIA_STORAGE_GATEWAY_URL = 'http://127.0.0.1:9090';
    process.env.MEDIA_STORAGE_GATEWAY_API_KEY = 'test-only-gateway-key';
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.streamVersionedObject({
        storageKey: 'private/derived/asset-1/display',
        objectVersion: version,
        maxSizeBytes: 1024,
      }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_STORAGE_GATEWAY_UNSAFE_READ_TYPE' } });
  });

  it('rejects private preview streams larger than the configured maximum', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(new Uint8Array([1, 2, 3]), {
            status: 200,
            headers: { 'content-type': 'image/png', 'content-length': '3' },
          }),
      ),
    );
    process.env.NODE_ENV = 'test';
    process.env.MEDIA_STORAGE_GATEWAY_URL = 'http://127.0.0.1:9090';
    process.env.MEDIA_STORAGE_GATEWAY_API_KEY = 'test-only-gateway-key';
    const gateway = new MediaStorageGateway();

    await expect(
      gateway.streamVersionedObject({
        storageKey: 'private/derived/asset-1/display',
        objectVersion: version,
        maxSizeBytes: 2,
      }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_STORAGE_GATEWAY_READ_SIZE_INVALID' } });
  });
});
