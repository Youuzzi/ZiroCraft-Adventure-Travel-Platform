import { NotFoundException } from '@nestjs/common';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { TravelProductPreviewMediaService } from '../../../../src/modules/catalog/travel-product-preview-media.service.js';

const productId = '11111111-1111-4111-8111-111111111111';
const revisionId = '22222222-2222-4222-8222-222222222222';
const mediaAssetId = '77777777-7777-4777-8777-777777777777';

describe('TravelProductPreviewMediaService', () => {
  it('streams only the safe display variant associated with the current private draft', async () => {
    const stream = {
      body: Readable.from(Buffer.from('image')),
      mimeType: 'image/jpeg',
      sizeBytes: 5,
      checksumSha256: 'a'.repeat(64),
    };
    const prisma = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValue([{ storage_key: 'private/catalog/display.jpg', object_version: 'v1' }]),
    };
    const storage = { streamVersionedObject: vi.fn().mockResolvedValue(stream) };
    const service = new TravelProductPreviewMediaService(prisma as never, storage as never);

    await expect(service.streamPreviewMedia(productId, revisionId, mediaAssetId)).resolves.toBe(
      stream,
    );
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain(
      'product.current_draft_revision_id = revision.id',
    );
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain(
      "asset.purpose = 'CATALOG_CONTENT'",
    );
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain(
      "variant.profile = 'PUBLIC_DISPLAY'",
    );
    expect(storage.streamVersionedObject).toHaveBeenCalledWith({
      storageKey: 'private/catalog/display.jpg',
      objectVersion: 'v1',
      maxSizeBytes: 10 * 1024 * 1024,
    });
  });

  it('does not stream a missing, unsafe, or stale preview association', async () => {
    const prisma = { $queryRawUnsafe: vi.fn().mockResolvedValue([]) };
    const storage = { streamVersionedObject: vi.fn() };
    const service = new TravelProductPreviewMediaService(prisma as never, storage as never);
    await expect(
      service.streamPreviewMedia(productId, revisionId, mediaAssetId),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.streamVersionedObject).not.toHaveBeenCalled();
  });
});
