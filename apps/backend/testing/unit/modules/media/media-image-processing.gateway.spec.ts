import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { MediaImageProcessingGateway } from '../../../../src/modules/media/media-image-processing.gateway.js';
import { MediaStorageGateway } from '../../../../src/modules/media/media-storage.gateway.js';

function fixture(mime: 'image/jpeg' | 'image/png') {
  const pixels = { width: 2, height: 1, data: Buffer.from([255, 0, 0, 255, 0, 255, 0, 255]) };
  return mime === 'image/jpeg'
    ? Buffer.from(jpeg.encode(pixels, 90).data)
    : PNG.sync.write({ ...pixels, data: pixels.data }, { colorType: 6 });
}
afterEach(() => vi.unstubAllEnvs());

describe('MediaImageProcessingGateway local decoder', () => {
  it.each(['image/jpeg', 'image/png'] as const)(
    'decodes %s and writes two verified PNG variants',
    async (mime) => {
      vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
      const bytes = fixture(mime);
      const checksum = createHash('sha256').update(bytes).digest('hex');
      const storage = {
        streamQuarantinedObject: vi.fn(async () => ({
          body: (await import('node:stream')).Readable.from([bytes]),
          mimeType: mime,
          sizeBytes: bytes.length,
          checksumSha256: checksum,
        })),
        writeDerivedObject: vi.fn(
          async ({ storageKey, body }: { storageKey: string; body: Buffer }) => ({
            objectVersion: createHash('sha256').update(body).digest('hex'),
            checksumSha256: createHash('sha256').update(body).digest('hex'),
            sizeBytes: body.length,
            mimeType: 'image/png',
            storageKey,
          }),
        ),
      } as unknown as MediaStorageGateway;
      const gateway = new MediaImageProcessingGateway(storage);
      const result = await gateway.inspectAndCreateSafeVariants({
        storageKey: 'private/quarantine/cms_content/asset-1',
        objectVersion: 'source-v1',
        expectedMimeType: mime,
        expectedSizeBytes: bytes.length,
        expectedChecksumSha256: checksum,
      });
      expect(result).toMatchObject({
        sourceObjectVersion: 'source-v1',
        exifStripped: true,
        orientationNormalized: true,
        width: 2,
        height: 1,
        totalPixels: 2,
      });
      expect(result.variants).toHaveLength(2);
      expect(result.variants.every((item) => item.mimeType === 'image/png')).toBe(true);
      expect(storage.writeDerivedObject).toHaveBeenCalledTimes(2);
      for (const call of vi.mocked(storage.writeDerivedObject).mock.calls) {
        expect((call[0] as { body: Buffer }).body.subarray(0, 8)).toEqual(
          Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        );
      }
    },
  );

  it('rejects a decompression bomb from declared dimensions before decoding', async () => {
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    const bytes = Buffer.alloc(24);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
    bytes.write('IHDR', 12, 'ascii');
    bytes.writeUInt32BE(12000, 16);
    bytes.writeUInt32BE(12000, 20);
    const checksum = createHash('sha256').update(bytes).digest('hex');
    const storage = {
      streamQuarantinedObject: vi.fn(async () => ({
        body: (await import('node:stream')).Readable.from([bytes]),
        mimeType: 'image/png',
        sizeBytes: bytes.length,
        checksumSha256: checksum,
      })),
      writeDerivedObject: vi.fn(),
    } as unknown as MediaStorageGateway;
    await expect(
      new MediaImageProcessingGateway(storage).inspectAndCreateSafeVariants({
        storageKey: 'private/quarantine/cms_content/asset-2',
        objectVersion: 'source-v1',
        expectedMimeType: 'image/png',
        expectedSizeBytes: bytes.length,
        expectedChecksumSha256: checksum,
      }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_IMAGE_PROCESSING_PIXEL_LIMIT_EXCEEDED' } });
    expect(storage.writeDerivedObject).not.toHaveBeenCalled();
  });

  it('rejects a stream whose pinned checksum does not match', async () => {
    const storage = {
      streamQuarantinedObject: vi.fn(async () => ({
        body: (await import('node:stream')).Readable.from([Buffer.from('wrong')]),
        mimeType: 'image/png',
        sizeBytes: 5,
        checksumSha256: 'a'.repeat(64),
      })),
      writeDerivedObject: vi.fn(),
    } as unknown as MediaStorageGateway;
    await expect(
      new MediaImageProcessingGateway(storage).inspectAndCreateSafeVariants({
        storageKey: 'private/quarantine/cms_content/asset-3',
        objectVersion: 'source-v1',
        expectedMimeType: 'image/png',
        expectedSizeBytes: 5,
        expectedChecksumSha256: 'a'.repeat(64),
      }),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_IMAGE_PROCESSING_SOURCE_MISMATCH' } });
    expect(storage.writeDerivedObject).not.toHaveBeenCalled();
  });
});
