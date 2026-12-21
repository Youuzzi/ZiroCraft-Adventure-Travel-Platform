import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { CatalogPricingService } from './catalog-pricing.service.js';
import { TravelProductAdminService } from './travel-product-admin.service.js';
import { TravelProductRevisionCoordinator } from './travel-product-revision.coordinator.js';
import { TravelProductSnapshotBuilder } from './travel-product-snapshot.builder.js';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';

const enabled = Boolean(process.env.DATABASE_URL);
const userId = randomUUID();
const email = 'travel-product-revision-' + userId + '@example.test';
const productIds = [randomUUID(), randomUUID()].sort();
const productA = productIds[0]!;
const productB = productIds[1]!;
const revisionIds = new Map<string, string>(productIds.map(id => [id, randomUUID()]));
const pricingKey = 'revision-integration-package-' + userId;
const pricingScope = 'pricing.package.create:' + productA + ':' + userId;
const lifecycleProductIds: string[] = [];
const lifecycleMediaAssetIds: string[] = [];
const context = () => ({
  requestId: randomUUID(),
  sourceIp: '127.0.0.1',
  userAgent: 'travel-product-revision-postgres-integration',
});
const editorial = (title: string) => ({
  schemaVersion: 1,
  templateVersion: 1,
  content: { title, description: 'Deskripsi perjalanan untuk pengujian integrasi.' },
});

describe.skipIf(!enabled)('TravelProductRevisionCoordinator PostgreSQL integration', () => {
  const db = enabled ? new PrismaService() : (undefined as unknown as PrismaService);
  let buildCalls = 0;
  let failOnBuildCall: number | null = null;
  const builder = {
    build: vi.fn(async (
      _tx: unknown,
      _productId: string,
      _revisionId: string,
      source: Record<string, unknown>,
    ) => {
      buildCalls += 1;
      if (failOnBuildCall === buildCalls) throw new Error('integration builder failure');
      return {
        ...source,
        destinations: [],
        experienceCategories: [],
        packages: [],
      };
    }),
  };
  const coordinator = new TravelProductRevisionCoordinator(
    builder as never,
    new TravelProductSnapshotRegistry(),
    new AuditService(),
  );

  beforeAll(async () => {
    await db.$connect();
    await db.$executeRaw`
      INSERT INTO users (id,email,normalized_email,display_name,password_hash,status)
      VALUES (${userId}::uuid,${email},${email},'Travel Product Revision Integration','not-a-login-hash','ACTIVE')
    `;
    await db.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      for (const productId of productIds) {
        const revisionId = revisionIds.get(productId)!;
        await tx.$executeRaw`
          INSERT INTO travel_products (id,slug,participation_type,status)
          VALUES (
            ${productId}::uuid,
            ${'revision-integration-' + productId},
            'OPEN_TRIP',
            'DRAFT'
          )
        `;
        await tx.$executeRaw`
          INSERT INTO travel_product_revisions (
            id,travel_product_id,revision_number,content_snapshot,publication_state,edited_by_user_id
          ) VALUES (
            ${revisionId}::uuid,${productId}::uuid,1,${JSON.stringify(editorial('Trip ' + productId))}::jsonb,
            'DRAFT',${userId}::uuid
          )
        `;
        await tx.$executeRaw`
          UPDATE travel_products SET current_draft_revision_id=${revisionId}::uuid
          WHERE id=${productId}::uuid
        `;
      }
    });
  });

  afterAll(async () => {
    try {
      await db.$transaction(async tx => {
        await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
        await tx.$executeRaw`
          DELETE FROM audit_events
          WHERE entity_type='TRAVEL_PRODUCT_REVISION'
            AND entity_id IN (
              SELECT id FROM travel_product_revisions
              WHERE travel_product_id = ANY(${productIds}::uuid[])
            )
        `;
        await tx.$executeRaw`
          UPDATE travel_products
          SET current_draft_revision_id=NULL,published_revision_id=NULL
          WHERE id = ANY(${productIds}::uuid[])
        `;
        await tx.$executeRaw`
          DELETE FROM audit_events
          WHERE entity_type='PRICE_PACKAGE'
            AND entity_id IN (SELECT id FROM price_packages WHERE travel_product_id=ANY(${productIds}::uuid[]))
        `;
        await tx.$executeRaw`DELETE FROM idempotency_records WHERE scope=${pricingScope}`;
        await tx.$executeRaw`DELETE FROM price_packages WHERE travel_product_id=ANY(${productIds}::uuid[])`;
        await tx.$executeRaw`
          DELETE FROM travel_product_revisions
          WHERE travel_product_id = ANY(${productIds}::uuid[])
        `;
        await tx.$executeRaw`DELETE FROM travel_products WHERE id = ANY(${productIds}::uuid[])`;
        if (lifecycleProductIds.length) {
          await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type='TRAVEL_PRODUCT' AND entity_id = ANY(${lifecycleProductIds}::uuid[])`;
          await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type='TRAVEL_PRODUCT_REVISION' AND entity_id IN (SELECT id FROM travel_product_revisions WHERE travel_product_id = ANY(${lifecycleProductIds}::uuid[]))`;
          await tx.$executeRaw`DELETE FROM travel_product_revision_reviews WHERE travel_product_id = ANY(${lifecycleProductIds}::uuid[])`;
          if (lifecycleMediaAssetIds.length) {
            await tx.$executeRaw`DELETE FROM travel_product_revision_media
              WHERE media_asset_id = ANY(${lifecycleMediaAssetIds}::uuid[])
                 OR travel_product_revision_id IN (
                   SELECT id FROM travel_product_revisions
                   WHERE travel_product_id = ANY(${lifecycleProductIds}::uuid[])
                 )`;
            await tx.$executeRaw`DELETE FROM media_asset_variants WHERE media_asset_id = ANY(${lifecycleMediaAssetIds}::uuid[])`;
            await tx.$executeRaw`DELETE FROM media_assets WHERE id = ANY(${lifecycleMediaAssetIds}::uuid[])`;
          }
          await tx.$executeRaw`DELETE FROM idempotency_records WHERE scope LIKE 'catalog.travel_product.%' AND scope LIKE ${'%' + userId + '%'}`;
          await tx.$executeRaw`UPDATE travel_products SET status='DRAFT',current_draft_revision_id=NULL,published_revision_id=NULL WHERE id = ANY(${lifecycleProductIds}::uuid[])`;
          await tx.$executeRaw`DELETE FROM travel_product_revisions WHERE travel_product_id = ANY(${lifecycleProductIds}::uuid[])`;
          await tx.$executeRaw`DELETE FROM travel_products WHERE id = ANY(${lifecycleProductIds}::uuid[])`;
        }
        await tx.$executeRaw`DELETE FROM users WHERE id=${userId}::uuid`;
      });
    } finally {
      await db.$disconnect();
    }
  });

  it('rolls back all product revisions and audit rows when one product snapshot build fails', async () => {
    buildCalls = 0;
    failOnBuildCall = 2;
    const before = await db.$queryRaw<Array<{ id: string; current_draft_revision_id: string }>>`
      SELECT id,current_draft_revision_id FROM travel_products
      WHERE id = ANY(${productIds}::uuid[]) ORDER BY id
    `;

    await expect(db.$transaction(tx =>
      coordinator.refreshDrafts(tx as never, [productB, productA], userId, context()),
    )).rejects.toThrow('integration builder failure');

    const after = await db.$queryRaw<Array<{
      id: string; current_draft_revision_id: string; revision_count: number; draft_count: number;
    }>>`
      SELECT p.id,p.current_draft_revision_id,
             count(r.id)::int AS revision_count,
             count(r.id) FILTER (WHERE r.publication_state='DRAFT')::int AS draft_count
      FROM travel_products p
      LEFT JOIN travel_product_revisions r ON r.travel_product_id=p.id
      WHERE p.id = ANY(${productIds}::uuid[])
      GROUP BY p.id,p.current_draft_revision_id
      ORDER BY p.id
    `;
    expect(after.map(row => row.current_draft_revision_id))
      .toEqual(before.map(row => row.current_draft_revision_id));
    expect(after.every(row => row.revision_count === 1 && row.draft_count === 1)).toBe(true);
    const audit = await db.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM audit_events
      WHERE entity_type='TRAVEL_PRODUCT_REVISION'
        AND entity_id IN (SELECT id FROM travel_product_revisions WHERE travel_product_id=ANY(${productIds}::uuid[]))
    `;
    expect(audit[0]?.count).toBe(0);
  });

  it('serializes concurrent reverse-order refreshes and returns revision metadata for every product', async () => {
    buildCalls = 0;
    failOnBuildCall = null;
    const results = await Promise.all([
      db.$transaction(tx => coordinator.refreshDrafts(tx as never, [productB, productA], userId, context())),
      db.$transaction(tx => coordinator.refreshDrafts(tx as never, [productA, productB], userId, context())),
    ]);

    for (const result of results) {
      expect(result.map(item => item.productId)).toEqual(productIds);
      expect(result.every(item => item.revisionId && item.revisionNumber >= 2)).toBe(true);
    }

    const current = await db.$queryRaw<Array<{
      id: string; revision_number: number; revision_count: number; draft_count: number;
    }>>`
      SELECT p.id,r.revision_number,
             (SELECT count(*)::int FROM travel_product_revisions all_revisions
              WHERE all_revisions.travel_product_id=p.id) AS revision_count,
             (SELECT count(*)::int FROM travel_product_revisions drafts
              WHERE drafts.travel_product_id=p.id AND drafts.publication_state='DRAFT') AS draft_count
      FROM travel_products p
      JOIN travel_product_revisions r
        ON r.id=p.current_draft_revision_id AND r.travel_product_id=p.id
      WHERE p.id = ANY(${productIds}::uuid[])
      ORDER BY p.id
    `;
    expect(current).toHaveLength(2);
    expect(current.every(row => row.revision_number === 3 && row.revision_count === 3 && row.draft_count === 1)).toBe(true);

    const audit = await db.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM audit_events
      WHERE entity_type='TRAVEL_PRODUCT_REVISION'
        AND entity_id IN (SELECT id FROM travel_product_revisions WHERE travel_product_id=ANY(${productIds}::uuid[]))
    `;
    expect(audit[0]?.count).toBe(4);
  });

  it('enforces the PostgreSQL Preview, Review, Publish, Unpublish and republish lifecycle', async () => {
    const registry = new TravelProductSnapshotRegistry();
    const audit = new AuditService();
    const admin = new TravelProductAdminService(db, audit, registry, new TravelProductSnapshotBuilder(registry));
    const created = await admin.create({
      slug: 'revision-lifecycle-' + userId,
      participationType: 'OPEN_TRIP',
      contentSnapshot: editorial('Lifecycle integration trip'),
    }, userId, 'lifecycle-create-' + userId, context()) as {
      id: string; currentDraftRevision: { id: string };
    };
    lifecycleProductIds.push(created.id);
    const revisionId = created.currentDraftRevision.id;

    const preview = await admin.preview(created.id, { revisionId });
    expect(preview).toMatchObject({
      productId: created.id, revisionId, revisionNumber: 1, publicationState: 'DRAFT',
      contentSnapshot: { content: { title: 'Lifecycle integration trip' }, packages: [] },
      mediaAssociations: [],
    });

    await expect(admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()))
      .rejects.toMatchObject({ response: { code: 'REVISION_CONFLICT' } });

    const review = await admin.review(
      created.id, revisionId, userId, 'lifecycle-review-' + userId, context(),
    );
    expect(review).toMatchObject({ productId: created.id, revisionId, reviewStatus: 'REVIEWED' });

    const published = await admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context());
    expect(published).toMatchObject({ productId: created.id, revisionId, status: 'PUBLISHED', republished: false });

    const unpublished = await admin.unpublish(
      created.id, { reason: 'Konten perjalanan dihentikan sementara untuk pemeriksaan.' }, userId, context(),
    );
    expect(unpublished).toMatchObject({
      productId: created.id, status: 'UNPUBLISHED', publishedRevisionId: revisionId, alreadyUnpublished: false,
    });

    const republished = await admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context());
    expect(republished).toMatchObject({
      productId: created.id, revisionId, status: 'PUBLISHED', republished: true, alreadyPublished: false,
    });

    const state = await db.$queryRaw<Array<{
      status: string; current_draft_revision_id: string | null; published_revision_id: string | null;
      publication_state: string; review_count: number;
    }>>`
      SELECT p.status,p.current_draft_revision_id,p.published_revision_id,r.publication_state,
             (SELECT count(*)::int FROM travel_product_revision_reviews
              WHERE travel_product_revision_id=r.id) AS review_count
      FROM travel_products p
      JOIN travel_product_revisions r ON r.id=p.published_revision_id AND r.travel_product_id=p.id
      WHERE p.id=${created.id}::uuid
    `;
    expect(state).toEqual([{
      status: 'PUBLISHED', current_draft_revision_id: null, published_revision_id: revisionId,
      publication_state: 'PUBLISHED', review_count: 1,
    }]);
  });

  it('blocks publication until revision-pinned catalog media is clean, public, unblocked and fully version-matched', async () => {
    const registry = new TravelProductSnapshotRegistry();
    const audit = new AuditService();
    const admin = new TravelProductAdminService(db, audit, registry, new TravelProductSnapshotBuilder(registry));
    const created = await admin.create({
      slug: 'revision-media-gate-' + userId,
      participationType: 'OPEN_TRIP',
      contentSnapshot: editorial('Media publication gate'),
    }, userId, 'media-gate-create-' + userId, context()) as {
      id: string; currentDraftRevision: { id: string };
    };
    lifecycleProductIds.push(created.id);
    const revisionId = created.currentDraftRevision.id;
    const mediaAssetId = randomUUID();
    lifecycleMediaAssetIds.push(mediaAssetId);
    const sourceVersion = 'catalog-source-' + mediaAssetId;
    const sourceChecksum = 'a'.repeat(64);

    await db.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        INSERT INTO media_assets (
          id, storage_key, original_filename, mime_type, size_bytes, checksum,
          purpose, visibility, scan_status, storage_object_version
        ) VALUES (
          ${mediaAssetId}::uuid, ${'private/quarantine/catalog_content/' + mediaAssetId},
          'revision-media-gate.jpg', 'image/jpeg', 2048, ${sourceChecksum},
          'CATALOG_CONTENT', 'PUBLIC', 'PENDING_SCAN', ${sourceVersion}
        )
      `;
      await tx.$executeRaw`
        INSERT INTO travel_product_revision_media (
          travel_product_revision_id, media_asset_id, usage_role, sort_order
        ) VALUES (${revisionId}::uuid, ${mediaAssetId}::uuid, 'COVER', 0)
      `;
    });

    await admin.review(
      created.id, revisionId, userId, 'media-gate-review-' + userId, context(),
    );
    await expect(admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()))
      .rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        UPDATE media_assets
        SET scan_status='CLEAN', scanned_at=clock_timestamp(),
            scan_engine='catalog-media-gate-test', scan_engine_version='1.0.0',
            scan_result_code='NO_THREATS'
        WHERE id=${mediaAssetId}::uuid
      `;
      await tx.$executeRaw`
        INSERT INTO media_asset_variants (
          media_asset_id, profile, source_object_version, source_checksum,
          storage_key, storage_object_version, mime_type, size_bytes, checksum, width, height
        ) VALUES
          (${mediaAssetId}::uuid, 'PUBLIC_THUMBNAIL', ${sourceVersion}, ${sourceChecksum},
           ${'private/derived/' + mediaAssetId + '/thumbnail'}, 'thumbnail-version',
           'image/jpeg', 12000, ${'b'.repeat(64)}, 480, 320),
          (${mediaAssetId}::uuid, 'PUBLIC_DISPLAY', ${'stale-' + sourceVersion}, ${sourceChecksum},
           ${'private/derived/' + mediaAssetId + '/display'}, 'display-version',
           'image/jpeg', 48000, ${'c'.repeat(64)}, 1200, 800)
      `;
    });
    await expect(admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()))
      .rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        UPDATE media_asset_variants SET source_object_version=${sourceVersion}
        WHERE media_asset_id=${mediaAssetId}::uuid AND profile='PUBLIC_DISPLAY'
      `;
    });
    await db.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`UPDATE media_assets SET visibility='PRIVATE' WHERE id=${mediaAssetId}::uuid`;
    });
    await expect(admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()))
      .rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        UPDATE media_assets SET visibility='PUBLIC',
          public_delivery_blocked_at=clock_timestamp()
        WHERE id=${mediaAssetId}::uuid
      `;
    });
    await expect(admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()))
      .rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        UPDATE media_assets SET public_delivery_blocked_at=NULL,
          storage_delete_reserved_at=clock_timestamp()
        WHERE id=${mediaAssetId}::uuid
      `;
    });
    await expect(admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()))
      .rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        UPDATE media_assets SET storage_delete_reserved_at=NULL
        WHERE id=${mediaAssetId}::uuid
      `;
    });
    const published = await admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context());
    expect(published).toMatchObject({
      productId: created.id, revisionId, status: 'PUBLISHED', republished: false,
    });
  });

  it('invalidates prior Review evidence when a new draft revision is saved', async () => {
    const registry = new TravelProductSnapshotRegistry();
    const audit = new AuditService();
    const admin = new TravelProductAdminService(db, audit, registry, new TravelProductSnapshotBuilder(registry));
    const created = await admin.create({
      slug: 'revision-review-invalidation-' + userId,
      participationType: 'PRIVATE_TRIP',
      contentSnapshot: editorial('Review invalidation original'),
    }, userId, 'review-invalidation-create-' + userId, context()) as {
      id: string; currentDraftRevision: { id: string };
    };
    lifecycleProductIds.push(created.id);
    const originalRevisionId = created.currentDraftRevision.id;

    await admin.review(
      created.id, originalRevisionId, userId, 'review-invalidation-first-' + userId, context(),
    );
    const updated = await admin.updateDraft(created.id, {
      expectedRevisionId: originalRevisionId,
      contentSnapshot: editorial('Review invalidation updated'),
    }, userId, 'review-invalidation-update-' + userId, context()) as {
      currentDraftRevision: { id: string };
    };
    const nextRevisionId = updated.currentDraftRevision.id;

    expect(nextRevisionId).not.toBe(originalRevisionId);
    await expect(admin.publish(created.id, { expectedRevisionId: originalRevisionId }, userId, context()))
      .rejects.toMatchObject({ response: { code: 'REVISION_CONFLICT' } });
    await expect(admin.publish(created.id, { expectedRevisionId: nextRevisionId }, userId, context()))
      .rejects.toMatchObject({ response: { code: 'REVISION_CONFLICT' } });

    const reviews = await db.$queryRaw<Array<{ revision_id: string }>>`
      SELECT travel_product_revision_id AS revision_id
      FROM travel_product_revision_reviews WHERE travel_product_id=${created.id}::uuid
    `;
    expect(reviews.map(row => row.revision_id)).toEqual([originalRevisionId]);
  });

  it('replays a Pricing package creation response with its original revision metadata and no duplicate revision', async () => {
    const registry = new TravelProductSnapshotRegistry();
    const audit = new AuditService();
    const realBuilder = new TravelProductSnapshotBuilder(registry);
    const pricingCoordinator = new TravelProductRevisionCoordinator(realBuilder, registry, audit);
    const pricing = new CatalogPricingService(db, audit, pricingCoordinator);
    const input = {
      code: 'A' as const,
      name: 'Package A',
      minParticipants: 1,
      maxParticipants: 4,
      baseAmount: '250000.00',
      currency: 'IDR',
      isPublic: true,
      validFrom: new Date().toISOString(),
    };

    const results = await Promise.all([
      pricing.createPackage(productA, input, userId, pricingKey, context()),
      pricing.createPackage(productA, input, userId, pricingKey, context()),
    ]);
    expect(results[0]).toEqual(results[1]);
    const first = results[0] as {
      id: string;
      revisionUpdates: Array<{ productId: string; revisionId: string; revisionNumber: number }>;
    };
    expect(first.revisionUpdates).toHaveLength(1);
    expect(first.revisionUpdates[0]).toMatchObject({ productId: productA, revisionNumber: 4 });

    const snapshot = await db.$queryRaw<Array<{ response_snapshot: unknown }>>`
      SELECT response_snapshot FROM idempotency_records
      WHERE scope=${pricingScope} AND idempotency_key=${pricingKey}
    `;
    expect(snapshot[0]?.response_snapshot).toEqual(first);

    const state = await db.$queryRaw<Array<{
      package_count: number; revision_count: number; current_revision_number: number;
    }>>`
      SELECT
        (SELECT count(*)::int FROM price_packages WHERE travel_product_id=${productA}::uuid) AS package_count,
        (SELECT count(*)::int FROM travel_product_revisions WHERE travel_product_id=${productA}::uuid) AS revision_count,
        (SELECT r.revision_number FROM travel_products p
         JOIN travel_product_revisions r ON r.id=p.current_draft_revision_id AND r.travel_product_id=p.id
         WHERE p.id=${productA}::uuid) AS current_revision_number
    `;
    expect(state[0]).toEqual({ package_count: 1, revision_count: 4, current_revision_number: 4 });

    const auditRows = await db.$queryRaw<Array<{ action: string; count: number }>>`
      SELECT action,count(*)::int AS count FROM audit_events
      WHERE entity_type='PRICE_PACKAGE' AND entity_id=${first.id}::uuid
      GROUP BY action
    `;
    expect(auditRows).toEqual([{ action: 'PRICING_PACKAGE_CREATED', count: 1 }]);
  });
});
