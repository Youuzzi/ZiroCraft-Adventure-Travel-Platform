import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { MediaPublicReadDatabase } from './media-public-read.database.js';
import { MediaPublicDeliveryGateway } from './media-public-delivery.gateway.js';
import type { PublicMediaVariantProfile } from './media-public-delivery.gateway.js';

interface EligibleMediaVariantRow {
  media_asset_id: string;
  usage_role: string;
  alt_text: string | null;
  caption: string | null;
  storage_key: string;
  storage_object_version: string;
}
export interface PublicMediaRef {
  url: string;
  usageRole: string;
  altText: string | null;
  caption: string | null;
}

@Injectable()
export class MediaDeliveryService implements OnModuleDestroy {
  constructor(
    private readonly database: MediaPublicReadDatabase,
    private readonly gateway: MediaPublicDeliveryGateway,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.database.disconnect();
  }

  async resolveCmsPageMedia(input: {
    pageRevisionId: string;
    mediaAssetId: string;
    usageRole: string;
    profile?: PublicMediaVariantProfile;
  }): Promise<PublicMediaRef> {
    await this.ensureDatabase();
    const profile = input.profile ?? 'PUBLIC_DISPLAY';
    const rows = await this.database.client.$queryRaw<EligibleMediaVariantRow[]>`
      SELECT asset.id AS media_asset_id, association.usage_role, association.alt_text, association.caption,
             variant.storage_key, variant.storage_object_version
      FROM page_revision_media association
      INNER JOIN page_revisions revision ON revision.id = association.page_revision_id
      INNER JOIN pages owner ON owner.published_revision_id = revision.id
        AND owner.id = revision.page_id AND owner.status = 'PUBLISHED'
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      INNER JOIN media_asset_variants variant ON variant.media_asset_id = asset.id
        AND variant.profile = ${profile}
        AND variant.source_object_version = asset.storage_object_version
        AND variant.source_checksum = asset.checksum
      WHERE association.page_revision_id = ${input.pageRevisionId}::uuid
        AND association.media_asset_id = ${input.mediaAssetId}::uuid
        AND association.usage_role = ${input.usageRole}
        AND revision.publication_state = 'PUBLISHED'
        AND asset.purpose = 'CMS_CONTENT' AND asset.visibility = 'PUBLIC'
        AND asset.scan_status = 'CLEAN' AND asset.public_delivery_blocked_at IS NULL
        AND asset.storage_delete_reserved_at IS NULL
        AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
        AND asset.storage_object_version IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM media_asset_variants required_thumbnail
          WHERE required_thumbnail.media_asset_id = asset.id
            AND required_thumbnail.profile = 'PUBLIC_THUMBNAIL'
            AND required_thumbnail.source_object_version = asset.storage_object_version
            AND required_thumbnail.source_checksum = asset.checksum
        )
        AND EXISTS (
          SELECT 1 FROM media_asset_variants required_display
          WHERE required_display.media_asset_id = asset.id
            AND required_display.profile = 'PUBLIC_DISPLAY'
            AND required_display.source_object_version = asset.storage_object_version
            AND required_display.source_checksum = asset.checksum
        )
      LIMIT 1
    `;
    return this.toPublicReference(rows[0], profile);
  }

  async resolveCmsSiteConfigurationMedia(input: {
    revisionId: string;
    mediaAssetId: string;
    usageRole: string;
    profile?: PublicMediaVariantProfile;
  }): Promise<PublicMediaRef> {
    await this.ensureDatabase();
    const profile = input.profile ?? 'PUBLIC_DISPLAY';
    const rows = await this.database.client.$queryRaw<EligibleMediaVariantRow[]>`
      SELECT asset.id AS media_asset_id, association.usage_role, association.alt_text, association.caption,
             variant.storage_key, variant.storage_object_version
      FROM site_configuration_revision_media association
      INNER JOIN site_configuration_revisions revision ON revision.id = association.site_configuration_revision_id
      INNER JOIN site_configurations owner ON owner.published_revision_id = revision.id
        AND owner.id = revision.site_configuration_id AND owner.status IN ('PUBLISHED', 'ACTIVE')
        AND owner.code = 'PRIMARY'
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      INNER JOIN media_asset_variants variant ON variant.media_asset_id = asset.id
        AND variant.profile = ${profile}
        AND variant.source_object_version = asset.storage_object_version
        AND variant.source_checksum = asset.checksum
      WHERE association.site_configuration_revision_id = ${input.revisionId}::uuid
        AND association.media_asset_id = ${input.mediaAssetId}::uuid
        AND association.usage_role = ${input.usageRole}
        AND revision.publication_state = 'PUBLISHED'
        AND asset.purpose = 'CMS_CONTENT' AND asset.visibility = 'PUBLIC'
        AND asset.scan_status = 'CLEAN' AND asset.public_delivery_blocked_at IS NULL
        AND asset.storage_delete_reserved_at IS NULL
        AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
        AND asset.storage_object_version IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM media_asset_variants required_thumbnail
          WHERE required_thumbnail.media_asset_id = asset.id
            AND required_thumbnail.profile = 'PUBLIC_THUMBNAIL'
            AND required_thumbnail.source_object_version = asset.storage_object_version
            AND required_thumbnail.source_checksum = asset.checksum
        )
        AND EXISTS (
          SELECT 1 FROM media_asset_variants required_display
          WHERE required_display.media_asset_id = asset.id
            AND required_display.profile = 'PUBLIC_DISPLAY'
            AND required_display.source_object_version = asset.storage_object_version
            AND required_display.source_checksum = asset.checksum
        )
      LIMIT 1
    `;
    return this.toPublicReference(rows[0], profile);
  }

  async resolveCatalogTravelProductMedia(input: {
    travelProductRevisionId: string;
    mediaAssetId: string;
    usageRole: string;
    profile?: PublicMediaVariantProfile;
  }): Promise<PublicMediaRef> {
    await this.ensureDatabase();
    const profile = input.profile ?? 'PUBLIC_DISPLAY';
    const rows = await this.database.client.$queryRaw<EligibleMediaVariantRow[]>`
      SELECT asset.id AS media_asset_id, association.usage_role, association.alt_text, association.caption,
             variant.storage_key, variant.storage_object_version
      FROM travel_product_revision_media association
      INNER JOIN travel_product_revisions revision ON revision.id = association.travel_product_revision_id
      INNER JOIN travel_products owner ON owner.published_revision_id = revision.id
        AND owner.id = revision.travel_product_id AND owner.status IN ('PUBLISHED', 'ACTIVE')
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      INNER JOIN media_asset_variants variant ON variant.media_asset_id = asset.id
        AND variant.profile = ${profile}
        AND variant.source_object_version = asset.storage_object_version
        AND variant.source_checksum = asset.checksum
      WHERE association.travel_product_revision_id = ${input.travelProductRevisionId}::uuid
        AND association.media_asset_id = ${input.mediaAssetId}::uuid
        AND association.usage_role = ${input.usageRole}
        AND revision.publication_state = 'PUBLISHED'
        AND asset.purpose = 'CATALOG_CONTENT' AND asset.visibility = 'PUBLIC'
        AND asset.scan_status = 'CLEAN' AND asset.public_delivery_blocked_at IS NULL
        AND asset.storage_delete_reserved_at IS NULL
        AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
        AND asset.storage_object_version IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM media_asset_variants required_thumbnail
          WHERE required_thumbnail.media_asset_id = asset.id
            AND required_thumbnail.profile = 'PUBLIC_THUMBNAIL'
            AND required_thumbnail.source_object_version = asset.storage_object_version
            AND required_thumbnail.source_checksum = asset.checksum
        )
        AND EXISTS (
          SELECT 1 FROM media_asset_variants required_display
          WHERE required_display.media_asset_id = asset.id
            AND required_display.profile = 'PUBLIC_DISPLAY'
            AND required_display.source_object_version = asset.storage_object_version
            AND required_display.source_checksum = asset.checksum
        )
      LIMIT 1
    `;
    return this.toPublicReference(rows[0], profile);
  }

  async resolveCatalogDestinationMedia(input: {
    destinationId: string;
    mediaAssetId: string;
    usageRole: string;
    profile?: PublicMediaVariantProfile;
  }): Promise<PublicMediaRef> {
    await this.ensureDatabase();
    const profile = input.profile ?? 'PUBLIC_DISPLAY';
    const rows = await this.database.client.$queryRaw<EligibleMediaVariantRow[]>`
      SELECT asset.id AS media_asset_id, association.usage_role, association.alt_text, association.caption,
             variant.storage_key, variant.storage_object_version
      FROM destination_media association
      INNER JOIN destinations owner ON owner.id = association.destination_id AND owner.status = 'ACTIVE'
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      INNER JOIN media_asset_variants variant ON variant.media_asset_id = asset.id
        AND variant.profile = ${profile}
        AND variant.source_object_version = asset.storage_object_version
        AND variant.source_checksum = asset.checksum
      WHERE association.destination_id = ${input.destinationId}::uuid
        AND association.media_asset_id = ${input.mediaAssetId}::uuid
        AND association.usage_role = ${input.usageRole}
        AND association.media_purpose = 'CATALOG_CONTENT'
        AND asset.purpose = 'CATALOG_CONTENT' AND asset.visibility = 'PUBLIC'
        AND asset.scan_status = 'CLEAN' AND asset.public_delivery_blocked_at IS NULL
        AND asset.storage_delete_reserved_at IS NULL
        AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
        AND asset.storage_object_version IS NOT NULL
        AND EXISTS (SELECT 1 FROM media_asset_variants thumb WHERE thumb.media_asset_id=asset.id
          AND thumb.profile='PUBLIC_THUMBNAIL' AND thumb.source_object_version=asset.storage_object_version
          AND thumb.source_checksum=asset.checksum)
        AND EXISTS (SELECT 1 FROM media_asset_variants display WHERE display.media_asset_id=asset.id
          AND display.profile='PUBLIC_DISPLAY' AND display.source_object_version=asset.storage_object_version
          AND display.source_checksum=asset.checksum)
        AND EXISTS (
          SELECT 1 FROM travel_products product
          JOIN travel_product_revisions revision ON revision.id=product.published_revision_id
            AND revision.travel_product_id=product.id AND revision.publication_state='PUBLISHED'
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(revision.content_snapshot->'destinations')='array'
              THEN revision.content_snapshot->'destinations' ELSE '[]'::jsonb END
          ) AS published_destination(value)
          WHERE product.status='PUBLISHED' AND product.availability_status='ON'
            AND published_destination.value->>'id'=owner.id::text
        )
      LIMIT 1
    `;
    return this.toPublicReference(rows[0], profile);
  }

  async resolveTeamMemberProfileMedia(input: {
    teamMemberProfileRevisionId: string;
    mediaAssetId: string;
    usageRole: string;
    profile?: PublicMediaVariantProfile;
  }): Promise<PublicMediaRef> {
    await this.ensureDatabase();
    const profile = input.profile ?? 'PUBLIC_DISPLAY';
    const rows = await this.database.client.$queryRaw<EligibleMediaVariantRow[]>`
      SELECT asset.id AS media_asset_id, association.usage_role, association.alt_text, association.caption,
             variant.storage_key, variant.storage_object_version
      FROM team_member_profile_revision_media association
      INNER JOIN team_member_profile_revisions revision
        ON revision.id = association.team_member_profile_revision_id
      INNER JOIN team_member_profiles owner
        ON owner.published_revision_id = revision.id
        AND owner.id = revision.team_member_profile_id AND owner.status = 'ACTIVE'
      INNER JOIN media_assets asset ON asset.id = association.media_asset_id
      INNER JOIN media_asset_variants variant ON variant.media_asset_id = asset.id
        AND variant.profile = ${profile}
        AND variant.source_object_version = asset.storage_object_version
        AND variant.source_checksum = asset.checksum
      WHERE association.team_member_profile_revision_id = ${input.teamMemberProfileRevisionId}::uuid
        AND association.media_asset_id = ${input.mediaAssetId}::uuid
        AND association.usage_role = ${input.usageRole}
        AND revision.status = 'PUBLISHED'
        AND asset.purpose = 'CMS_CONTENT' AND asset.visibility = 'PUBLIC'
        AND asset.scan_status = 'CLEAN' AND asset.public_delivery_blocked_at IS NULL
        AND asset.storage_delete_reserved_at IS NULL
        AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
        AND asset.storage_object_version IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM media_asset_variants required_thumbnail
          WHERE required_thumbnail.media_asset_id = asset.id
            AND required_thumbnail.profile = 'PUBLIC_THUMBNAIL'
            AND required_thumbnail.source_object_version = asset.storage_object_version
            AND required_thumbnail.source_checksum = asset.checksum
        )
        AND EXISTS (
          SELECT 1 FROM media_asset_variants required_display
          WHERE required_display.media_asset_id = asset.id
            AND required_display.profile = 'PUBLIC_DISPLAY'
            AND required_display.source_object_version = asset.storage_object_version
            AND required_display.source_checksum = asset.checksum
        )
      LIMIT 1
    `;
    return this.toPublicReference(rows[0], profile);
  }

  async resolvePublishedMediaObject(input: {
    mediaAssetId: string;
    profile: PublicMediaVariantProfile;
    objectVersion: string;
  }): Promise<{ storageKey: string; objectVersion: string }> {
    await this.ensureDatabase();
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        input.mediaAssetId,
      ) ||
      !['PUBLIC_THUMBNAIL', 'PUBLIC_DISPLAY'].includes(input.profile) ||
      !/^[a-f0-9]{64}$/.test(input.objectVersion)
    ) {
      throw new NotFoundException({ code: 'PUBLIC_MEDIA_NOT_AVAILABLE' });
    }
    const rows = await this.database.client.$queryRaw<
      Array<{ storage_key: string; storage_object_version: string }>
    >`
      SELECT variant.storage_key, variant.storage_object_version
      FROM media_assets asset
      INNER JOIN media_asset_variants variant ON variant.media_asset_id = asset.id
        AND variant.profile = ${input.profile}
        AND variant.source_object_version = asset.storage_object_version
        AND variant.source_checksum = asset.checksum
        AND variant.storage_object_version = ${input.objectVersion}
      WHERE asset.id = ${input.mediaAssetId}::uuid
        AND asset.visibility = 'PUBLIC' AND asset.scan_status = 'CLEAN'
        AND asset.public_delivery_blocked_at IS NULL
        AND asset.storage_delete_reserved_at IS NULL
        AND asset.storage_delete_started_at IS NULL AND asset.storage_deleted_at IS NULL
        AND asset.storage_object_version IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM media_asset_variants thumbnail
          WHERE thumbnail.media_asset_id = asset.id AND thumbnail.profile = 'PUBLIC_THUMBNAIL'
            AND thumbnail.source_object_version = asset.storage_object_version
            AND thumbnail.source_checksum = asset.checksum
        )
        AND EXISTS (
          SELECT 1 FROM media_asset_variants display
          WHERE display.media_asset_id = asset.id AND display.profile = 'PUBLIC_DISPLAY'
            AND display.source_object_version = asset.storage_object_version
            AND display.source_checksum = asset.checksum
        )
        AND (
          (asset.purpose = 'CMS_CONTENT' AND (
            EXISTS (
              SELECT 1 FROM page_revision_media association
              JOIN page_revisions revision ON revision.id = association.page_revision_id
              JOIN pages owner ON owner.id = revision.page_id AND owner.published_revision_id = revision.id
                AND owner.status = 'PUBLISHED'
              WHERE association.media_asset_id = asset.id AND revision.publication_state = 'PUBLISHED'
            ) OR EXISTS (
              SELECT 1 FROM site_configuration_revision_media association
              JOIN site_configuration_revisions revision ON revision.id = association.site_configuration_revision_id
              JOIN site_configurations owner ON owner.id = revision.site_configuration_id
                AND owner.published_revision_id = revision.id AND owner.status IN ('PUBLISHED', 'ACTIVE')
                AND owner.code = 'PRIMARY'
              WHERE association.media_asset_id = asset.id AND revision.publication_state = 'PUBLISHED'
            ) OR EXISTS (
              SELECT 1 FROM team_member_profile_revision_media association
              JOIN team_member_profile_revisions revision ON revision.id = association.team_member_profile_revision_id
              JOIN team_member_profiles owner ON owner.id = revision.team_member_profile_id
                AND owner.published_revision_id = revision.id AND owner.status = 'ACTIVE'
              WHERE association.media_asset_id = asset.id AND revision.status = 'PUBLISHED'
            )
          )) OR (asset.purpose = 'CATALOG_CONTENT' AND (
            EXISTS (
              SELECT 1 FROM travel_product_revision_media association
              JOIN travel_product_revisions revision ON revision.id = association.travel_product_revision_id
              JOIN travel_products owner ON owner.id = revision.travel_product_id
                AND owner.published_revision_id = revision.id AND owner.status IN ('PUBLISHED', 'ACTIVE')
              WHERE association.media_asset_id = asset.id AND revision.publication_state = 'PUBLISHED'
            ) OR EXISTS (
              SELECT 1 FROM destination_media association
              JOIN destinations owner ON owner.id = association.destination_id AND owner.status = 'ACTIVE'
              WHERE association.media_asset_id = asset.id AND association.media_purpose = 'CATALOG_CONTENT'
                AND EXISTS (
                  SELECT 1 FROM travel_products product
                  JOIN travel_product_revisions revision ON revision.id = product.published_revision_id
                    AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'
                  CROSS JOIN LATERAL jsonb_array_elements(
                    CASE WHEN jsonb_typeof(revision.content_snapshot->'destinations')='array'
                      THEN revision.content_snapshot->'destinations' ELSE '[]'::jsonb END
                  ) AS published_destination(value)
                  WHERE product.status = 'PUBLISHED' AND product.availability_status = 'ON'
                    AND published_destination.value->>'id' = owner.id::text
                )
            )
          ))
        )
      LIMIT 1
    `;
    const row = rows[0];
    if (!row || !row.storage_key.startsWith('private/derived/')) {
      throw new NotFoundException({ code: 'PUBLIC_MEDIA_NOT_AVAILABLE' });
    }
    return { storageKey: row.storage_key, objectVersion: row.storage_object_version };
  }
  private async ensureDatabase(): Promise<void> {
    const url = process.env.MEDIA_PUBLIC_READ_DATABASE_URL?.trim();
    if (!url)
      throw new ServiceUnavailableException({ code: 'MEDIA_PUBLIC_READ_DATABASE_NOT_CONFIGURED' });
    await this.database.connect(url);
  }

  private async toPublicReference(
    row: EligibleMediaVariantRow | undefined,
    profile: PublicMediaVariantProfile,
  ): Promise<PublicMediaRef> {
    if (!row) throw new NotFoundException({ code: 'PUBLIC_MEDIA_NOT_AVAILABLE' });
    const reference = await this.gateway.createPublicReference({
      mediaAssetId: row.media_asset_id,
      profile,
      storageKey: row.storage_key,
      objectVersion: row.storage_object_version,
    });
    return {
      url: reference.url,
      usageRole: row.usage_role,
      altText: row.alt_text,
      caption: row.caption,
    };
  }
}
