import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { MediaDeliveryService } from '../media/media-delivery.service.js';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';

type DestinationRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  region: string | null;
  media_asset_id: string;
  alt_text: string | null;
  caption: string | null;
};
type ProductRow = {
  id: string;
  slug: string;
  participation_type: string;
  revision_id: string;
  revision_number: number;
  content_snapshot: unknown;
};

@Injectable()
export class DestinationPublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaDeliveryService,
    private readonly snapshots: TravelProductSnapshotRegistry,
  ) {}

  async list(query: { search?: string; page?: string; pageSize?: string }) {
    const page = this.integer(query.page, 1, 1, 100000);
    const pageSize = this.integer(query.pageSize, 20, 1, 100);
    const search = query.search?.trim() || null;
    if (search && (search.length > 180 || /[\u0000-\u001f\u007f]/.test(search)))
      throw new BadRequestException({ code: 'CATALOG_SEARCH_INVALID' });
    const total = await this.prisma.$queryRaw<Array<{ total: bigint }>>`
      SELECT count(*)::bigint AS total
      FROM destinations d
      WHERE d.status='ACTIVE'
        AND (${search}::text IS NULL OR d.slug ILIKE '%' || ${search} || '%'
          OR d.name ILIKE '%' || ${search} || '%' OR COALESCE(d.region,'') ILIKE '%' || ${search} || '%')
        AND EXISTS (
          SELECT 1 FROM travel_products p
          JOIN travel_product_revisions r ON r.id=p.published_revision_id
            AND r.travel_product_id=p.id AND r.publication_state='PUBLISHED'
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(r.content_snapshot->'destinations')='array'
              THEN r.content_snapshot->'destinations' ELSE '[]'::jsonb END
          ) AS published_destination(value)
          WHERE p.status='PUBLISHED' AND p.availability_status='ON'
            AND published_destination.value->>'id'=d.id::text
        )
        AND EXISTS (SELECT 1 FROM destination_media dm
          JOIN media_assets a ON a.id=dm.media_asset_id AND a.purpose='CATALOG_CONTENT'
          WHERE dm.destination_id=d.id AND dm.usage_role='COVER'
            AND a.visibility='PUBLIC' AND a.scan_status='CLEAN' AND a.public_delivery_blocked_at IS NULL
            AND a.storage_delete_reserved_at IS NULL AND a.storage_delete_started_at IS NULL AND a.storage_deleted_at IS NULL
            AND a.storage_object_version IS NOT NULL
            AND EXISTS (SELECT 1 FROM media_asset_variants v WHERE v.media_asset_id=a.id AND v.profile='PUBLIC_THUMBNAIL'
              AND v.source_object_version=a.storage_object_version AND v.source_checksum=a.checksum)
            AND EXISTS (SELECT 1 FROM media_asset_variants v WHERE v.media_asset_id=a.id AND v.profile='PUBLIC_DISPLAY'
              AND v.source_object_version=a.storage_object_version AND v.source_checksum=a.checksum))
    `;
    const rows = await this.prisma.$queryRaw<DestinationRow[]>`
      SELECT d.id,d.slug,d.name,d.description,d.region,dm.media_asset_id,dm.alt_text,dm.caption
      FROM destinations d
      JOIN destination_media dm ON dm.destination_id=d.id AND dm.usage_role='COVER'
      JOIN media_assets a ON a.id=dm.media_asset_id AND a.purpose='CATALOG_CONTENT'
        AND a.visibility='PUBLIC' AND a.scan_status='CLEAN' AND a.public_delivery_blocked_at IS NULL
        AND a.storage_delete_reserved_at IS NULL AND a.storage_delete_started_at IS NULL AND a.storage_deleted_at IS NULL
        AND a.storage_object_version IS NOT NULL
      WHERE d.status='ACTIVE'
        AND (${search}::text IS NULL OR d.slug ILIKE '%' || ${search} || '%'
          OR d.name ILIKE '%' || ${search} || '%' OR COALESCE(d.region,'') ILIKE '%' || ${search} || '%')
        AND EXISTS (SELECT 1 FROM media_asset_variants v WHERE v.media_asset_id=a.id AND v.profile='PUBLIC_THUMBNAIL'
          AND v.source_object_version=a.storage_object_version AND v.source_checksum=a.checksum)
        AND EXISTS (SELECT 1 FROM media_asset_variants v WHERE v.media_asset_id=a.id AND v.profile='PUBLIC_DISPLAY'
          AND v.source_object_version=a.storage_object_version AND v.source_checksum=a.checksum)
        AND EXISTS (
          SELECT 1 FROM travel_products p
          JOIN travel_product_revisions r ON r.id=p.published_revision_id
            AND r.travel_product_id=p.id AND r.publication_state='PUBLISHED'
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(r.content_snapshot->'destinations')='array'
              THEN r.content_snapshot->'destinations' ELSE '[]'::jsonb END
          ) AS published_destination(value)
          WHERE p.status='PUBLISHED' AND p.availability_status='ON'
            AND published_destination.value->>'id'=d.id::text
        )
      ORDER BY d.name,d.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
    `;
    const items = await Promise.all(rows.map((row) => this.project(row)));
    const available = items.filter((item): item is NonNullable<typeof item> => item !== null);
    return { items: available, page, pageSize, total: Number(total[0]?.total ?? 0n) };
  }

  async getBySlug(slug: string) {
    this.validateSlug(slug);
    const rows = await this.prisma.$queryRaw<DestinationRow[]>`
      SELECT d.id,d.slug,d.name,d.description,d.region,dm.media_asset_id,dm.alt_text,dm.caption
      FROM destinations d
      JOIN destination_media dm ON dm.destination_id=d.id AND dm.usage_role='COVER'
      JOIN media_assets a ON a.id=dm.media_asset_id AND a.purpose='CATALOG_CONTENT'
        AND a.visibility='PUBLIC' AND a.scan_status='CLEAN' AND a.public_delivery_blocked_at IS NULL
        AND a.storage_delete_reserved_at IS NULL AND a.storage_delete_started_at IS NULL AND a.storage_deleted_at IS NULL
        AND a.storage_object_version IS NOT NULL
      WHERE d.slug=${slug} AND d.status='ACTIVE'
        AND EXISTS (SELECT 1 FROM media_asset_variants v WHERE v.media_asset_id=a.id AND v.profile='PUBLIC_THUMBNAIL'
          AND v.source_object_version=a.storage_object_version AND v.source_checksum=a.checksum)
        AND EXISTS (SELECT 1 FROM media_asset_variants v WHERE v.media_asset_id=a.id AND v.profile='PUBLIC_DISPLAY'
          AND v.source_object_version=a.storage_object_version AND v.source_checksum=a.checksum)
        AND EXISTS (
          SELECT 1 FROM travel_products p
          JOIN travel_product_revisions r ON r.id=p.published_revision_id
            AND r.travel_product_id=p.id AND r.publication_state='PUBLISHED'
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(r.content_snapshot->'destinations')='array'
              THEN r.content_snapshot->'destinations' ELSE '[]'::jsonb END
          ) AS published_destination(value)
          WHERE p.status='PUBLISHED' AND p.availability_status='ON'
            AND published_destination.value->>'id'=d.id::text
        )
      LIMIT 1
    `;
    if (!rows[0]) throw new NotFoundException({ code: 'DESTINATION_NOT_FOUND' });
    const result = await this.project(rows[0]);
    if (!result) throw new NotFoundException({ code: 'DESTINATION_NOT_FOUND' });
    return result;
  }

  private async project(row: DestinationRow) {
    let cover;
    try {
      cover = await this.media.resolveCatalogDestinationMedia({
        destinationId: row.id,
        mediaAssetId: row.media_asset_id,
        usageRole: 'COVER',
      });
    } catch (error) {
      if (error instanceof NotFoundException) return null;
      throw error;
    }
    const products = await this.prisma.$queryRaw<ProductRow[]>`
      SELECT p.id,p.slug,p.participation_type,r.id AS revision_id,r.revision_number,r.content_snapshot
      FROM travel_products p
      JOIN travel_product_revisions r ON r.id=p.published_revision_id
        AND r.travel_product_id=p.id AND r.publication_state='PUBLISHED'
      WHERE p.status='PUBLISHED' AND p.availability_status='ON'
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(r.content_snapshot->'destinations')='array'
            THEN r.content_snapshot->'destinations' ELSE '[]'::jsonb END
        ) AS published_destination(value) WHERE published_destination.value->>'id'=${row.id}::text)
      ORDER BY p.slug,p.id
    `;
    const relatedProducts = products.map((product) => {
      const snapshot = this.snapshots.validatePublished(product.content_snapshot);
      const content = snapshot.content as Record<string, unknown>;
      const packages = Array.isArray(snapshot.packages)
        ? (snapshot.packages as Array<Record<string, unknown>>)
        : [];
      const experienceCategories = Array.isArray(snapshot.experienceCategories)
        ? snapshot.experienceCategories
        : [];
      const amounts = packages.flatMap((pkg) =>
        Array.isArray(pkg.tiers)
          ? (pkg.tiers as Array<Record<string, unknown>>).map((tier) => tier.unitAmount)
          : [],
      );
      return {
        id: product.id,
        slug: product.slug,
        title: typeof content.title === 'string' ? content.title : product.slug,
        shortDescription:
          typeof content.shortDescription === 'string' ? content.shortDescription : null,
        participationType: product.participation_type,
        experienceCategories,
        startingPrice: this.minimumAmount(amounts),
        currency: packages.length > 0 ? 'IDR' : null,
      };
    });
    if (!relatedProducts.length) return null;
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      region: row.region,
      cover: {
        ...cover,
        altText: cover.altText ?? row.alt_text,
        caption: cover.caption ?? row.caption,
      },
      products: relatedProducts,
    };
  }

  private minimumAmount(values: unknown[]): string | null {
    const valid = values.filter(
      (value): value is string =>
        typeof value === 'string' && /^(0|[1-9][0-9]{0,11})(?:\.00)?$/.test(value),
    );
    if (!valid.length) return null;
    return valid
      .map((value) => BigInt(value.replace(/\.00$/, '')))
      .reduce((minimum, amount) => (amount < minimum ? amount : minimum))
      .toString();
  }
  private validateSlug(value: string) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 180)
      throw new BadRequestException({ code: 'DESTINATION_SLUG_INVALID' });
  }
  private integer(raw: string | undefined, fallback: number, min: number, max: number) {
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < min || value > max)
      throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    return value;
  }
}
