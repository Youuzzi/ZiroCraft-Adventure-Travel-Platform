import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '@zirocraft/database';
import { DestinationPublicService } from '../../../../src/modules/catalog/destination-public.service.js';
import { TravelProductSnapshotRegistry } from '../../../../src/modules/catalog/travel-product-snapshot.registry.js';

const enabled = Boolean(process.env.DATABASE_URL);
const destinationIds = [randomUUID(), randomUUID(), randomUUID()];
const [eligibleDestinationId, draftOrOffDestinationId, inactiveDestinationId] = destinationIds;
const destinationSlugs = destinationIds.map(
  (_, index) => `destination-public-${index}-${randomUUID().slice(0, 8)}`,
);
const mediaAssetId = randomUUID();
const productIds = [randomUUID(), randomUUID(), randomUUID()];
const [liveProductId, draftProductId, offProductId] = productIds;
const revisionIds = productIds.map(() => randomUUID());
const productSlugs = productIds.map(
  (_, index) => `destination-product-${index}-${randomUUID().slice(0, 8)}`,
);
const objectVersion = 'destination-public-object-v1';
const checksum = 'a'.repeat(64);
const mediaStorageKey = `private/original/${mediaAssetId}`;
const snapshotFor = (ids: string[]) => ({
  schemaVersion: 1,
  templateVersion: 1,
  content: {
    title: 'Published Destination Integration Product',
    shortDescription: 'Published summary from immutable revision.',
    description: 'Published product description.',
  },
  destinations: ids.map((id) => {
    const index = destinationIds.findIndex((destinationId) => destinationId === id);
    return {
      id,
      slug: destinationSlugs[index]!,
      name: `Destination ${index + 1}`,
      region: 'West Java',
    };
  }),
  experienceCategories: [],
  packages: [],
});

describe.skipIf(!enabled)('DestinationPublicService PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  const media = {
    resolveCatalogDestinationMedia: vi.fn(async () => ({
      url: 'https://media.example.test/public/destination-cover',
      usageRole: 'COVER',
      altText: 'Destination cover',
      caption: 'Destination cover caption',
    })),
  };
  let service: DestinationPublicService;

  beforeAll(async () => {
    await db.$connect();
    service = new DestinationPublicService(db, media as never, new TravelProductSnapshotRegistry());

    await db.$transaction(async (tx) => {
      // Fixture setup bypasses unrelated audit/lifecycle triggers; constraints and
      // the public read queries remain active.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      for (let index = 0; index < destinationIds.length; index += 1) {
        await tx.$executeRaw`
          INSERT INTO destinations (id, slug, name, description, region, status)
          VALUES (
            ${destinationIds[index]}::uuid, ${destinationSlugs[index]},
            ${'Destination ' + (index + 1)}, ${'Destination description ' + (index + 1)},
            'West Java', ${index === 2 ? 'INACTIVE' : 'ACTIVE'}
          )
        `;
      }

      await tx.$executeRaw`
        INSERT INTO media_assets (
          id, storage_key, original_filename, mime_type, size_bytes, checksum,
          purpose, visibility, scan_status, storage_object_version
        ) VALUES (
          ${mediaAssetId}::uuid, ${mediaStorageKey}, 'destination-cover.jpg', 'image/jpeg', 1024,
          ${checksum}, 'CATALOG_CONTENT', 'PUBLIC', 'CLEAN', ${objectVersion}
        )
      `;
      for (let index = 0; index < destinationIds.length; index += 1) {
        await tx.$executeRaw`
          INSERT INTO destination_media (destination_id, media_asset_id, media_purpose, usage_role, alt_text, caption)
          VALUES (${destinationIds[index]}::uuid, ${mediaAssetId}::uuid, 'CATALOG_CONTENT', 'COVER',
            'Destination cover', 'Destination cover caption')
        `;
      }
      for (const profile of ['PUBLIC_THUMBNAIL', 'PUBLIC_DISPLAY']) {
        await tx.$executeRaw`
          INSERT INTO media_asset_variants (
            media_asset_id, profile, source_object_version, source_checksum,
            storage_key, storage_object_version, mime_type, size_bytes, checksum, width, height
          ) VALUES (
            ${mediaAssetId}::uuid, ${profile}, ${objectVersion}, ${checksum},
            ${'private/derived/' + mediaAssetId + '/' + profile}, ${objectVersion + '-' + profile},
            'image/jpeg', 512, ${profile === 'PUBLIC_THUMBNAIL' ? 'b'.repeat(64) : 'c'.repeat(64)}, 640, 480
          )
        `;
      }

      const fixtures = [
        {
          id: liveProductId!,
          revisionId: revisionIds[0]!,
          slug: productSlugs[0]!,
          status: 'PUBLISHED',
          availability: 'ON',
          publication: 'PUBLISHED',
          destinations: [eligibleDestinationId!, inactiveDestinationId!],
        },
        {
          id: draftProductId!,
          revisionId: revisionIds[1]!,
          slug: productSlugs[1]!,
          status: 'DRAFT',
          availability: 'ON',
          publication: 'DRAFT',
          destinations: [draftOrOffDestinationId!],
        },
        {
          id: offProductId!,
          revisionId: revisionIds[2]!,
          slug: productSlugs[2]!,
          status: 'PUBLISHED',
          availability: 'OFF',
          publication: 'PUBLISHED',
          destinations: [eligibleDestinationId!, draftOrOffDestinationId!],
        },
      ];
      for (const fixture of fixtures) {
        await tx.$executeRaw`
          INSERT INTO travel_products (
            id, slug, participation_type, status, availability_status, availability_reason,
            current_draft_revision_id, published_revision_id
          ) VALUES (
            ${fixture.id}::uuid, ${fixture.slug}, 'OPEN_TRIP',
            ${fixture.status}, ${fixture.availability},
            CASE WHEN ${fixture.availability} = 'OFF' THEN 'Temporarily unavailable for integration coverage' ELSE NULL END,
            CASE WHEN ${fixture.publication} = 'DRAFT' THEN ${fixture.revisionId}::uuid ELSE NULL END,
            CASE WHEN ${fixture.publication} = 'PUBLISHED' THEN ${fixture.revisionId}::uuid ELSE NULL END
          )
        `;
        await tx.$executeRaw`
          INSERT INTO travel_product_revisions (
            id, travel_product_id, revision_number, content_snapshot, publication_state, published_at
          ) VALUES (
            ${fixture.revisionId}::uuid, ${fixture.id}::uuid, 1,
            ${JSON.stringify(snapshotFor(fixture.destinations))}::jsonb,
            ${fixture.publication}, CASE WHEN ${fixture.publication} = 'PUBLISHED' THEN clock_timestamp() ELSE NULL END
          )
        `;
      }
    });
  });

  afterAll(async () => {
    try {
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
        await tx.$executeRaw`DELETE FROM destination_media WHERE destination_id = ANY(${destinationIds}::uuid[])`;
        await tx.$executeRaw`DELETE FROM media_asset_variants WHERE media_asset_id = ${mediaAssetId}::uuid`;
        await tx.$executeRaw`DELETE FROM travel_product_revisions WHERE travel_product_id = ANY(${productIds}::uuid[])`;
        await tx.$executeRaw`DELETE FROM travel_products WHERE id = ANY(${productIds}::uuid[])`;
        await tx.$executeRaw`DELETE FROM media_assets WHERE id = ${mediaAssetId}::uuid`;
        await tx.$executeRaw`DELETE FROM destinations WHERE id = ANY(${destinationIds}::uuid[])`;
      });
    } finally {
      await db.$disconnect();
    }
  });

  it('lists only active destinations backed by a published and ON product, projecting only eligible products', async () => {
    const result = await service.list({});
    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: eligibleDestinationId,
      slug: destinationSlugs[0],
      name: 'Destination 1',
      products: [
        {
          id: liveProductId,
          slug: productSlugs[0],
          title: 'Published Destination Integration Product',
          shortDescription: 'Published summary from immutable revision.',
          participationType: 'OPEN_TRIP',
          startingPrice: null,
          currency: null,
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain(productSlugs[1]);
    expect(JSON.stringify(result)).not.toContain(productSlugs[2]);
  });

  it('returns not-found for destinations with only Draft/OFF products or an inactive destination', async () => {
    await expect(service.getBySlug(destinationSlugs[1]!)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.getBySlug(destinationSlugs[2]!)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rechecks public cover media eligibility before exposing a destination', async () => {
    await db.$executeRaw`UPDATE media_assets SET visibility = 'PRIVATE' WHERE id = ${mediaAssetId}::uuid`;
    const privateResult = await service.list({});
    expect(privateResult.total).toBe(0);
    await expect(service.getBySlug(destinationSlugs[0]!)).rejects.toBeInstanceOf(NotFoundException);

    await db.$transaction(async (tx) => {
      // Model an externally produced scanner state without violating the
      // production-only scanner identity and transition guard.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`UPDATE media_assets SET visibility = 'PUBLIC', scan_status = 'PENDING_SCAN' WHERE id = ${mediaAssetId}::uuid`;
    });
    const pendingResult = await service.list({});
    expect(pendingResult.total).toBe(0);

    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`UPDATE media_assets SET scan_status = 'CLEAN' WHERE id = ${mediaAssetId}::uuid`;
    });
  });
});
