import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { MediaDeliveryService } from '../media/media-delivery.service.js';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';

type PublishedProductRow = {
  id: string;
  slug: string;
  participation_type: string;
  revision_id: string;
  revision_number: number;
  content_snapshot: unknown;
  published_at: Date | null;
};

@Injectable()
export class TravelProductPublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshots: TravelProductSnapshotRegistry,
    private readonly mediaDelivery: MediaDeliveryService,
  ) {}

  async list(query: {
    search?: string;
    participationType?: string;
    page?: string;
    pageSize?: string;
  }) {
    const page = this.integer(query.page, 1, 1, 100000);
    const pageSize = this.integer(query.pageSize, 20, 1, 100);
    const search = query.search?.trim() || null;
    if (search && (search.length > 180 || /[\u0000-\u001f\u007f]/.test(search)))
      throw new BadRequestException({ code: 'CATALOG_SEARCH_INVALID' });
    const participationType = query.participationType ?? null;
    if (participationType !== null && !['OPEN_TRIP', 'PRIVATE_TRIP'].includes(participationType))
      throw new BadRequestException({ code: 'CATALOG_PARTICIPATION_TYPE_INVALID' });
    const totalRows = await this.prisma.$queryRaw<Array<{ total: bigint }>>`
      SELECT count(*)::bigint AS total
      FROM travel_products product
      INNER JOIN travel_product_revisions revision ON revision.id = product.published_revision_id
        AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'
      WHERE product.status = 'PUBLISHED' AND product.availability_status = 'ON'
        AND (${search}::text IS NULL OR product.slug ILIKE '%' || ${search} || '%'
          OR COALESCE(revision.content_snapshot->'content'->>'title','') ILIKE '%' || ${search} || '%')
        AND (${participationType}::text IS NULL OR product.participation_type = ${participationType})
    `;
    const rows = await this.prisma.$queryRaw<PublishedProductRow[]>`
      SELECT product.id, product.slug, product.participation_type, revision.id AS revision_id,
             revision.revision_number, revision.content_snapshot, revision.published_at
      FROM travel_products product
      INNER JOIN travel_product_revisions revision ON revision.id = product.published_revision_id
        AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'
      WHERE product.status = 'PUBLISHED' AND product.availability_status = 'ON'
        AND (${search}::text IS NULL OR product.slug ILIKE '%' || ${search} || '%'
          OR COALESCE(revision.content_snapshot->'content'->>'title','') ILIKE '%' || ${search} || '%')
        AND (${participationType}::text IS NULL OR product.participation_type = ${participationType})
      ORDER BY product.updated_at DESC, product.id
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
    `;
    const items = rows.map((row) => {
      const snapshot = this.validatePublished(row.content_snapshot);
      const content = snapshot.content as Record<string, unknown>;
      const packages = Array.isArray(snapshot.packages)
        ? (snapshot.packages as Array<Record<string, unknown>>)
        : [];
      const destinations = Array.isArray(snapshot.destinations) ? snapshot.destinations : [];
      const experienceCategories = Array.isArray(snapshot.experienceCategories)
        ? snapshot.experienceCategories
        : [];
      const startingPrice = this.minimumAmount(
        packages.flatMap((pkg) =>
          Array.isArray(pkg.tiers)
            ? (pkg.tiers as Array<Record<string, unknown>>).map((t) => t.unitAmount)
            : [],
        ),
      );
      return {
        id: row.id,
        slug: row.slug,
        participationType: row.participation_type,
        revisionId: row.revision_id,
        revisionNumber: row.revision_number,
        title: content.title,
        shortDescription: content.shortDescription ?? null,
        destinations,
        experienceCategories,
        startingPrice,
        currency: packages.length > 0 ? 'IDR' : null,
      };
    });
    return { items, page, pageSize, total: Number(totalRows[0]?.total ?? 0n) };
  }

  async getBySlug(slug: string) {
    this.validateSlug(slug);
    const rows = await this.prisma.$queryRaw<PublishedProductRow[]>`
      SELECT product.id, product.slug, product.participation_type, revision.id AS revision_id,
             revision.revision_number, revision.content_snapshot, revision.published_at
      FROM travel_products product
      INNER JOIN travel_product_revisions revision ON revision.id = product.published_revision_id
        AND revision.travel_product_id = product.id AND revision.publication_state = 'PUBLISHED'
      WHERE product.slug = ${slug} AND product.status = 'PUBLISHED' AND product.availability_status = 'ON' LIMIT 1
    `;
    const product = rows[0];
    if (!product) throw new NotFoundException({ code: 'TRAVEL_PRODUCT_NOT_FOUND' });
    const snapshot = this.validatePublished(product.content_snapshot);
    const associations = await this.prisma.$queryRaw<
      Array<{
        media_asset_id: string;
        usage_role: string;
        sort_order: number;
        alt_text: string | null;
        caption: string | null;
      }>
    >`
      SELECT media_asset_id, usage_role, sort_order, alt_text, caption
      FROM travel_product_revision_media WHERE travel_product_revision_id = ${product.revision_id}::uuid
      ORDER BY usage_role, sort_order, media_asset_id
    `;
    const media = await Promise.all(
      associations.map(async (item) => {
        try {
          const resolved = await this.mediaDelivery.resolveCatalogTravelProductMedia({
            travelProductRevisionId: product.revision_id,
            mediaAssetId: item.media_asset_id,
            usageRole: item.usage_role,
          });
          return { ...resolved, sortOrder: item.sort_order };
        } catch (error) {
          if (error instanceof NotFoundException) return null;
          throw error;
        }
      }),
    );
    return {
      id: product.id,
      slug: product.slug,
      participationType: product.participation_type,
      revisionId: product.revision_id,
      revisionNumber: product.revision_number,
      publishedAt: product.published_at,
      ...snapshot,
      media: media.filter((item): item is NonNullable<typeof item> => item !== null),
    };
  }

  private minimumAmount(values: unknown[]): string | null {
    const parsed = values
      .filter(
        (value): value is string =>
          typeof value === 'string' && /^(0|[1-9][0-9]{0,11})(?:\.00)?$/.test(value),
      )
      .map((value) => BigInt(value.replace(/\.00$/, '')));
    if (!parsed.length) return null;
    return parsed.reduce((best, amount) => (amount < best ? amount : best)).toString();
  }

  private validatePublished(value: unknown): Record<string, unknown> {
    try {
      return this.snapshots.validatePublished(value);
    } catch {
      throw new InternalServerErrorException({ code: 'TRAVEL_PRODUCT_PUBLISHED_SNAPSHOT_INVALID' });
    }
  }
  private validateSlug(value: string) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 180)
      throw new BadRequestException({ code: 'TRAVEL_PRODUCT_SLUG_INVALID' });
  }
  private integer(raw: string | undefined, fallback: number, min: number, max: number) {
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < min || value > max)
      throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    return value;
  }
}
