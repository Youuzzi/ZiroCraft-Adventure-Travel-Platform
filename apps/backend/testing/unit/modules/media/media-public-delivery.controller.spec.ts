import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotFoundException, StreamableFile } from '@nestjs/common';
import { Readable } from 'node:stream';
import { MediaPublicDeliveryController } from '../../../../src/modules/media/media-public-delivery.controller.js';
import type { MediaDeliveryService } from '../../../../src/modules/media/media-delivery.service.js';
import type { MediaStorageGateway } from '../../../../src/modules/media/media-storage.gateway.js';

afterEach(() => vi.unstubAllEnvs());

describe('MediaPublicDeliveryController', () => {
  it('streams only the exact variant authorized by the current publication lookup', async () => {
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    const delivery = {
      resolvePublishedMediaObject: vi.fn(async () => ({
        storageKey: 'private/derived/asset-1/display.png',
        objectVersion: 'a'.repeat(64),
      })),
    } as unknown as MediaDeliveryService;
    const storage = {
      streamVersionedObject: vi.fn(async () => ({
        body: Readable.from([Buffer.from('png')]),
        mimeType: 'image/png' as const,
        sizeBytes: 3,
      })),
    } as unknown as MediaStorageGateway;
    const controller = new MediaPublicDeliveryController(delivery, storage);

    const result = await controller.read(
      '11111111-1111-4111-8111-111111111111',
      'PUBLIC_DISPLAY',
      'a'.repeat(64),
    );

    expect(result).toBeInstanceOf(StreamableFile);
    expect(delivery.resolvePublishedMediaObject).toHaveBeenCalledWith({
      mediaAssetId: '11111111-1111-4111-8111-111111111111',
      profile: 'PUBLIC_DISPLAY',
      objectVersion: 'a'.repeat(64),
    });
    expect(storage.streamVersionedObject).toHaveBeenCalledWith({
      storageKey: 'private/derived/asset-1/display.png',
      objectVersion: 'a'.repeat(64),
      maxSizeBytes: 10 * 1024 * 1024,
    });
  });

  it('does not expose local public media routes when provider storage is selected', async () => {
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'provider');
    const delivery = { resolvePublishedMediaObject: vi.fn() } as unknown as MediaDeliveryService;
    const storage = { streamVersionedObject: vi.fn() } as unknown as MediaStorageGateway;
    const controller = new MediaPublicDeliveryController(delivery, storage);

    await expect(
      controller.read('11111111-1111-4111-8111-111111111111', 'PUBLIC_DISPLAY', 'a'.repeat(64)),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(delivery.resolvePublishedMediaObject).not.toHaveBeenCalled();
    expect(storage.streamVersionedObject).not.toHaveBeenCalled();
  });

  it('rejects an unsupported variant profile before reading storage', async () => {
    vi.stubEnv('MEDIA_STORAGE_ADAPTER', 'local');
    const delivery = { resolvePublishedMediaObject: vi.fn() } as unknown as MediaDeliveryService;
    const storage = { streamVersionedObject: vi.fn() } as unknown as MediaStorageGateway;
    const controller = new MediaPublicDeliveryController(delivery, storage);

    await expect(
      controller.read('11111111-1111-4111-8111-111111111111', 'ORIGINAL', 'a'.repeat(64)),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(delivery.resolvePublishedMediaObject).not.toHaveBeenCalled();
  });
});
