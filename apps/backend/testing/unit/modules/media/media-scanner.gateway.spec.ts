import { afterEach, describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import { MediaScannerGateway } from '../../../../src/modules/media/media-scanner.gateway.js';
import type { MediaStorageGateway } from '../../../../src/modules/media/media-storage.gateway.js';
import type { ClamAvDaemonClient } from '../../../../src/modules/media/clamav-daemon.client.js';

const input = {
  storageKey: 'private/quarantine/cms_content/asset-1',
  objectVersion: 'provider-generation-001',
  mimeType: 'image/png',
  sizeBytes: 128,
  checksumSha256: 'a'.repeat(64),
};
const cleanResult = {
  objectVersion: input.objectVersion,
  status: 'CLEAN',
  engine: 'scanner-adapter',
  engineVersion: '1.2.3',
  resultCode: 'NO_THREATS',
};

function configureScanner() {
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('MEDIA_SCANNER_GATEWAY_URL', 'https://scanner.example.invalid/');
  vi.stubEnv('MEDIA_SCANNER_GATEWAY_API_KEY', 'ci-scanner-key');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('MediaScannerGateway', () => {
  it('submits the exact pinned object version to the authenticated scanner adapter', async () => {
    configureScanner();
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(cleanResult), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const gateway = new MediaScannerGateway();

    await expect(gateway.scanObject(input)).resolves.toEqual({
      status: 'CLEAN',
      engine: 'scanner-adapter',
      engineVersion: '1.2.3',
      resultCode: 'NO_THREATS',
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, request] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe('https://scanner.example.invalid/v1/scans');
    expect((request.headers as Record<string, string>).authorization).toBe('Bearer ci-scanner-key');
    expect(JSON.parse(String(request.body))).toMatchObject({
      storageKey: input.storageKey,
      objectVersion: input.objectVersion,
    });
    expect(request.redirect).toBe('error');
  });

  it('scans the pinned local quarantine stream with ClamAV and records its version', async () => {
    vi.stubEnv('MEDIA_SCANNER_ADAPTER', 'clamav');
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    const body = Readable.from([Buffer.from('image bytes')]);
    const storage = {
      streamQuarantinedObject: vi.fn(async () => ({
        body,
        mimeType: 'image/png',
        sizeBytes: input.sizeBytes,
        checksumSha256: input.checksumSha256,
      })),
    } as unknown as MediaStorageGateway;
    const clamav = {
      version: vi.fn(async () => '1.4.2'),
      scan: vi.fn(async () => 'CLEAN' as const),
    } as unknown as ClamAvDaemonClient;
    const gateway = new MediaScannerGateway(storage, clamav);
    await expect(gateway.scanObject(input)).resolves.toEqual({
      status: 'CLEAN',
      engine: 'ClamAV',
      engineVersion: '1.4.2',
      resultCode: 'NO_THREATS',
    });
    expect(storage.streamQuarantinedObject).toHaveBeenCalledWith({
      storageKey: input.storageKey,
      objectVersion: input.objectVersion,
      maxSizeBytes: input.sizeBytes,
    });
    expect(clamav.scan).toHaveBeenCalledWith(body, input.sizeBytes);
  });

  it('fails closed when local object metadata differs from the pinned asset metadata', async () => {
    vi.stubEnv('MEDIA_SCANNER_ADAPTER', 'clamav');
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    const storage = {
      streamQuarantinedObject: vi.fn(async () => ({
        body: Readable.from([Buffer.from('wrong')]),
        mimeType: 'image/png',
        sizeBytes: input.sizeBytes,
        checksumSha256: 'b'.repeat(64),
      })),
    } as unknown as MediaStorageGateway;
    const clamav = { version: vi.fn(), scan: vi.fn() } as unknown as ClamAvDaemonClient;
    const gateway = new MediaScannerGateway(storage, clamav);
    await expect(gateway.scanObject(input)).rejects.toMatchObject({
      response: { code: 'MEDIA_SCANNER_RESULT_MISMATCH' },
    });
    expect(clamav.scan).not.toHaveBeenCalled();
  });

  it('fails closed when scanner reports a different object version', async () => {
    configureScanner();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              ...cleanResult,
              objectVersion: 'different-version',
            }),
            { status: 200 },
          ),
      ),
    );
    const gateway = new MediaScannerGateway();

    await expect(gateway.scanObject(input)).rejects.toMatchObject({
      response: { code: 'MEDIA_SCANNER_RESULT_MISMATCH' },
    });
  });

  it('rejects invalid metadata before contacting the scanner', async () => {
    configureScanner();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const gateway = new MediaScannerGateway();

    await expect(
      gateway.scanObject({ ...input, checksumSha256: 'not-a-sha256' }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_SCANNER_INVALID_REQUEST' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails closed when scanner transport is unavailable', async () => {
    configureScanner();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    const gateway = new MediaScannerGateway();

    await expect(gateway.scanObject(input)).rejects.toMatchObject({
      response: { code: 'MEDIA_SCANNER_UNAVAILABLE' },
    });
  });
});
