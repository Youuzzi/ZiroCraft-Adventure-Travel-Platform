import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { MediaStorageGateway } from '../media/media-storage.gateway.js';

@Injectable()
export class TravelProductPreviewMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorageGateway,
  ) {}

  async streamPreviewMedia(productId: string, revisionId: string, mediaAssetId: string) {
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{ storage_key: string; object_version: string }>
    >(
      `SELECT variant.storage_key, variant.storage_object_version AS object_version
       FROM travel_products product
       INNER JOIN travel_product_revisions revision ON revision.travel_product_id = product.id
       INNER JOIN travel_product_revision_media association
         ON association.travel_product_revision_id = revision.id
       INNER JOIN media_assets asset ON asset.id = association.media_asset_id
       INNER JOIN media_asset_variants variant ON variant.media_asset_id = asset.id
         AND variant.profile = 'PUBLIC_DISPLAY'
         AND variant.source_object_version = asset.storage_object_version
         AND variant.source_checksum = asset.checksum
       WHERE product.id = $1::uuid
         AND revision.id = $2::uuid AND revision.publication_state = 'DRAFT'
         AND product.current_draft_revision_id = revision.id AND product.status <> 'ARCHIVED'
         AND association.media_asset_id = $3::uuid
         AND asset.purpose = 'CATALOG_CONTENT' AND asset.scan_status = 'CLEAN'
         AND asset.storage_object_version IS NOT NULL AND asset.public_delivery_blocked_at IS NULL
         AND asset.storage_delete_reserved_at IS NULL
         AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
         AND variant.mime_type IN ('image/jpeg', 'image/png')
       LIMIT 1`,
      productId,
      revisionId,
      mediaAssetId,
    );
    const variant = rows[0];
    if (!variant)
      throw new NotFoundException({ code: 'TRAVEL_PRODUCT_PREVIEW_MEDIA_NOT_AVAILABLE' });
    return this.storage.streamVersionedObject({
      storageKey: variant.storage_key,
      objectVersion: variant.object_version,
      maxSizeBytes: 10 * 1024 * 1024,
    });
  }
}
