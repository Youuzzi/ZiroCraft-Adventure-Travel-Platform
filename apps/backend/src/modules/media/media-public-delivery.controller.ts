import { Controller, Get, Header, NotFoundException, Param, StreamableFile } from '@nestjs/common';
import { MediaDeliveryService } from './media-delivery.service.js';
import { MediaStorageGateway } from './media-storage.gateway.js';
import type { PublicMediaVariantProfile } from './media-public-delivery.gateway.js';

@Controller('public/media')
export class MediaPublicDeliveryController {
  constructor(
    private readonly delivery: MediaDeliveryService,
    private readonly storage: MediaStorageGateway,
  ) {}

  @Get(':mediaAssetId/:profile/:objectVersion')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @Header('Pragma', 'no-cache')
  @Header('Expires', '0')
  @Header('X-Accel-Expires', '0')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Referrer-Policy', 'no-referrer')
  async read(
    @Param('mediaAssetId') mediaAssetId: string,
    @Param('profile') profile: string,
    @Param('objectVersion') objectVersion: string,
  ): Promise<StreamableFile> {
    if (
      process.env.MEDIA_STORAGE_ADAPTER?.trim().toLowerCase() !== 'local' ||
      (profile !== 'PUBLIC_THUMBNAIL' && profile !== 'PUBLIC_DISPLAY')
    ) {
      throw new NotFoundException({ code: 'PUBLIC_MEDIA_NOT_AVAILABLE' });
    }
    const object = await this.delivery.resolvePublishedMediaObject({
      mediaAssetId,
      profile: profile as PublicMediaVariantProfile,
      objectVersion,
    });
    const result = await this.storage.streamVersionedObject({
      storageKey: object.storageKey,
      objectVersion: object.objectVersion,
      maxSizeBytes: 10 * 1024 * 1024,
    });
    return new StreamableFile(result.body, {
      type: result.mimeType,
      disposition: 'inline',
      ...(result.sizeBytes === null ? {} : { length: result.sizeBytes }),
    });
  }
}
