import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '@zirocraft/database';
import { AuditService } from '../../../../src/modules/identity-access/audit/audit.service.js';
import { MeetingPointPricingService } from '../../../../src/modules/catalog/meeting-point.service.js';
import { AddOnPricingService } from '../../../../src/modules/catalog/add-on.service.js';
import { PricePackageService } from '../../../../src/modules/catalog/package.service.js';
import { TravelProductAdminService } from '../../../../src/modules/catalog/travel-product-admin.service.js';
import { TravelProductRevisionCoordinator } from '../../../../src/modules/catalog/travel-product-revision.coordinator.js';
import { TravelProductSnapshotBuilder } from '../../../../src/modules/catalog/travel-product-snapshot.builder.js';
import { TravelProductSnapshotRegistry } from '../../../../src/modules/catalog/travel-product-snapshot.registry.js';

const enabled = Boolean(process.env.DATABASE_URL);
const userId = randomUUID();
const email = 'travel-product-revision-' + userId + '@example.test';
const productIds = [randomUUID(), randomUUID()].sort();
const productA = productIds[0]!;
const productB = productIds[1]!;
const revisionIds = new Map<string, string>(productIds.map((id) => [id, randomUUID()]));
const pricingKey = 'revision-integration-package-' + userId;
const pricingScope = 'pricing.package.create:' + productA + ':' + userId;
const lifecycleProductIds: string[] = [];
const lifecycleMediaAssetIds: string[] = [];
const masterMeetingPointId = randomUUID();
const masterAddOnId = randomUUID();
const masterPackageIds = productIds.map(() => randomUUID());
const masterDepartureIds = productIds.map(() => randomUUID());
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
    build: vi.fn(
      async (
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
      },
    ),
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
    await db.$transaction(async (tx) => {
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
    await db.$executeRaw`
      INSERT INTO meeting_points (id,code,name,address,is_active)
      VALUES (${masterMeetingPointId}::uuid,${'REV-' + userId.slice(0, 8)},'Shared Meeting Point','Alamat fixture',TRUE)
    `;
    await db.$executeRaw`
      INSERT INTO add_ons (id,code,name,pricing_unit,base_amount,currency,is_active)
      VALUES (${masterAddOnId}::uuid,${'REV-ADD-' + userId.slice(0, 8)},'Shared Add-on','PER_UNIT',10000,'IDR',TRUE)
    `;
    for (let index = 0; index < productIds.length; index += 1) {
      await db.$executeRaw`
        INSERT INTO price_packages (
          id,travel_product_id,code,name,pricing_mode,pricing_unit,min_participants,
          max_participants,base_amount,currency,valid_from,is_public,is_active
        ) VALUES (
          ${masterPackageIds[index]}::uuid,${productIds[index]}::uuid,${index === 0 ? 'B' : 'A'},'Shared Master Fixture',
          'TIERED','PER_PARTICIPANT',1,5,100000,'IDR',clock_timestamp(),TRUE,TRUE
        )
      `;
      await db.$executeRaw`
        INSERT INTO package_meeting_point_prices (price_package_id,meeting_point_id,amount,currency)
        VALUES (${masterPackageIds[index]}::uuid,${masterMeetingPointId}::uuid,0,'IDR')
      `;
      const productAddOnRows = await db.$queryRaw<Array<{ id: string }>>`
        INSERT INTO product_add_ons (travel_product_id,add_on_id,is_available,min_quantity)
        VALUES (${productIds[index]}::uuid,${masterAddOnId}::uuid,TRUE,0)
        RETURNING id
      `;
      await db.$executeRaw`
        INSERT INTO departures (
          id,departure_reference,travel_product_id,starts_at,ends_at,
          booking_opens_at,booking_closes_at,status,capacity_unit,capacity_total,capacity_allocated
        ) VALUES (
          ${masterDepartureIds[index]}::uuid,${'REV-DEP-' + userId.slice(0, 8) + '-' + index},
          ${productIds[index]}::uuid,NOW()+INTERVAL '2 days',NOW()+INTERVAL '3 days',
          NOW(),NOW()+INTERVAL '1 day','DRAFT','PARTICIPANT',10,0
        )
      `;
      await db.$executeRaw`
        INSERT INTO product_add_on_eligibilities (
          product_add_on_id,travel_product_id,price_package_id,departure_id,is_available
        ) VALUES (
          ${productAddOnRows[0]!.id}::uuid,${productIds[index]}::uuid,
          ${masterPackageIds[index]}::uuid,${masterDepartureIds[index]}::uuid,TRUE
        )
      `;
    }
  });

  afterAll(async () => {
    try {
      await db.$transaction(async (tx) => {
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
        await tx.$executeRaw`DELETE FROM audit_events WHERE entity_type IN ('MEETING_POINT','ADD_ON') AND entity_id IN (${masterMeetingPointId}::uuid,${masterAddOnId}::uuid)`;
        await tx.$executeRaw`DELETE FROM package_meeting_point_prices WHERE price_package_id=ANY(${masterPackageIds}::uuid[])`;
        await tx.$executeRaw`DELETE FROM product_add_on_eligibilities WHERE departure_id=ANY(${masterDepartureIds}::uuid[])`;
        await tx.$executeRaw`DELETE FROM product_add_ons WHERE add_on_id=${masterAddOnId}::uuid`;
        await tx.$executeRaw`DELETE FROM departures WHERE id=ANY(${masterDepartureIds}::uuid[])`;
        await tx.$executeRaw`DELETE FROM price_package_tiers WHERE price_package_id=ANY(${masterPackageIds}::uuid[])`;
        await tx.$executeRaw`DELETE FROM price_packages WHERE id=ANY(${masterPackageIds}::uuid[])`;
        await tx.$executeRaw`DELETE FROM meeting_points WHERE id=${masterMeetingPointId}::uuid`;
        await tx.$executeRaw`DELETE FROM add_ons WHERE id=${masterAddOnId}::uuid`;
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

    await expect(
      db.$transaction((tx) =>
        coordinator.refreshDrafts(tx as never, [productB, productA], userId, context()),
      ),
    ).rejects.toThrow('integration builder failure');

    const after = await db.$queryRaw<
      Array<{
        id: string;
        current_draft_revision_id: string;
        revision_count: number;
        draft_count: number;
      }>
    >`
      SELECT p.id,p.current_draft_revision_id,
             count(r.id)::int AS revision_count,
             count(r.id) FILTER (WHERE r.publication_state='DRAFT')::int AS draft_count
      FROM travel_products p
      LEFT JOIN travel_product_revisions r ON r.travel_product_id=p.id
      WHERE p.id = ANY(${productIds}::uuid[])
      GROUP BY p.id,p.current_draft_revision_id
      ORDER BY p.id
    `;
    expect(after.map((row) => row.current_draft_revision_id)).toEqual(
      before.map((row) => row.current_draft_revision_id),
    );
    expect(after.every((row) => row.revision_count === 1 && row.draft_count === 1)).toBe(true);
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
      db.$transaction((tx) =>
        coordinator.refreshDrafts(tx as never, [productB, productA], userId, context()),
      ),
      db.$transaction((tx) =>
        coordinator.refreshDrafts(tx as never, [productA, productB], userId, context()),
      ),
    ]);

    for (const result of results) {
      expect(result.map((item) => item.productId)).toEqual(productIds);
      expect(result.every((item) => item.revisionId && item.revisionNumber >= 2)).toBe(true);
    }

    const current = await db.$queryRaw<
      Array<{
        id: string;
        revision_number: number;
        revision_count: number;
        draft_count: number;
      }>
    >`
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
    expect(
      current.every(
        (row) => row.revision_number === 3 && row.revision_count === 3 && row.draft_count === 1,
      ),
    ).toBe(true);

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
    const admin = new TravelProductAdminService(
      db,
      audit,
      registry,
      new TravelProductSnapshotBuilder(registry),
    );
    const created = (await admin.create(
      {
        slug: 'revision-lifecycle-' + userId,
        participationType: 'OPEN_TRIP',
        contentSnapshot: editorial('Lifecycle integration trip'),
      },
      userId,
      'lifecycle-create-' + userId,
      context(),
    )) as {
      id: string;
      currentDraftRevision: { id: string };
    };
    lifecycleProductIds.push(created.id);
    const revisionId = created.currentDraftRevision.id;

    const preview = await admin.preview(created.id, { revisionId });
    expect(preview).toMatchObject({
      productId: created.id,
      revisionId,
      revisionNumber: 1,
      publicationState: 'DRAFT',
      contentSnapshot: { content: { title: 'Lifecycle integration trip' }, packages: [] },
      mediaAssociations: [],
    });

    await expect(
      admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'REVISION_CONFLICT' } });

    const review = await admin.review(
      created.id,
      revisionId,
      userId,
      'lifecycle-review-' + userId,
      context(),
    );
    expect(review).toMatchObject({ productId: created.id, revisionId, reviewStatus: 'REVIEWED' });

    const published = await admin.publish(
      created.id,
      { expectedRevisionId: revisionId },
      userId,
      context(),
    );
    expect(published).toMatchObject({
      productId: created.id,
      revisionId,
      status: 'PUBLISHED',
      republished: false,
    });

    const unpublished = await admin.unpublish(
      created.id,
      { reason: 'Konten perjalanan dihentikan sementara untuk pemeriksaan.' },
      userId,
      context(),
    );
    expect(unpublished).toMatchObject({
      productId: created.id,
      status: 'UNPUBLISHED',
      publishedRevisionId: revisionId,
      alreadyUnpublished: false,
    });

    const republished = await admin.publish(
      created.id,
      { expectedRevisionId: revisionId },
      userId,
      context(),
    );
    expect(republished).toMatchObject({
      productId: created.id,
      revisionId,
      status: 'PUBLISHED',
      republished: true,
      alreadyPublished: false,
    });

    const state = await db.$queryRaw<
      Array<{
        status: string;
        current_draft_revision_id: string | null;
        published_revision_id: string | null;
        publication_state: string;
        review_count: number;
      }>
    >`
      SELECT p.status,p.current_draft_revision_id,p.published_revision_id,r.publication_state,
             (SELECT count(*)::int FROM travel_product_revision_reviews
              WHERE travel_product_revision_id=r.id) AS review_count
      FROM travel_products p
      JOIN travel_product_revisions r ON r.id=p.published_revision_id AND r.travel_product_id=p.id
      WHERE p.id=${created.id}::uuid
    `;
    expect(state).toEqual([
      {
        status: 'PUBLISHED',
        current_draft_revision_id: null,
        published_revision_id: revisionId,
        publication_state: 'PUBLISHED',
        review_count: 1,
      },
    ]);
  });

  it('blocks publication until revision-pinned catalog media is clean, public, unblocked and fully version-matched', async () => {
    const registry = new TravelProductSnapshotRegistry();
    const audit = new AuditService();
    const admin = new TravelProductAdminService(
      db,
      audit,
      registry,
      new TravelProductSnapshotBuilder(registry),
    );
    const created = (await admin.create(
      {
        slug: 'revision-media-gate-' + userId,
        participationType: 'OPEN_TRIP',
        contentSnapshot: editorial('Media publication gate'),
      },
      userId,
      'media-gate-create-' + userId,
      context(),
    )) as {
      id: string;
      currentDraftRevision: { id: string };
    };
    lifecycleProductIds.push(created.id);
    const revisionId = created.currentDraftRevision.id;
    const mediaAssetId = randomUUID();
    lifecycleMediaAssetIds.push(mediaAssetId);
    const sourceVersion = 'catalog-source-' + mediaAssetId;
    const sourceChecksum = 'a'.repeat(64);

    await db.$transaction(async (tx) => {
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

    await admin.review(created.id, revisionId, userId, 'media-gate-review-' + userId, context());
    await expect(
      admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async (tx) => {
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
    await expect(
      admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        UPDATE media_asset_variants SET source_object_version=${sourceVersion}
        WHERE media_asset_id=${mediaAssetId}::uuid AND profile='PUBLIC_DISPLAY'
      `;
    });
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`UPDATE media_assets SET visibility='PRIVATE' WHERE id=${mediaAssetId}::uuid`;
    });
    await expect(
      admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        UPDATE media_assets SET visibility='PUBLIC',
          public_delivery_blocked_at=clock_timestamp()
        WHERE id=${mediaAssetId}::uuid
      `;
    });
    await expect(
      admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        UPDATE media_assets SET public_delivery_blocked_at=NULL,
          storage_delete_reserved_at=clock_timestamp()
        WHERE id=${mediaAssetId}::uuid
      `;
    });
    await expect(
      admin.publish(created.id, { expectedRevisionId: revisionId }, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'MEDIA_NOT_PUBLISHABLE' } });

    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
      await tx.$executeRaw`
        UPDATE media_assets SET storage_delete_reserved_at=NULL
        WHERE id=${mediaAssetId}::uuid
      `;
    });
    const published = await admin.publish(
      created.id,
      { expectedRevisionId: revisionId },
      userId,
      context(),
    );
    expect(published).toMatchObject({
      productId: created.id,
      revisionId,
      status: 'PUBLISHED',
      republished: false,
    });
  });

  it('invalidates prior Review evidence when a new draft revision is saved', async () => {
    const registry = new TravelProductSnapshotRegistry();
    const audit = new AuditService();
    const admin = new TravelProductAdminService(
      db,
      audit,
      registry,
      new TravelProductSnapshotBuilder(registry),
    );
    const created = (await admin.create(
      {
        slug: 'revision-review-invalidation-' + userId,
        participationType: 'PRIVATE_TRIP',
        contentSnapshot: editorial('Review invalidation original'),
      },
      userId,
      'review-invalidation-create-' + userId,
      context(),
    )) as {
      id: string;
      currentDraftRevision: { id: string };
    };
    lifecycleProductIds.push(created.id);
    const originalRevisionId = created.currentDraftRevision.id;

    await admin.review(
      created.id,
      originalRevisionId,
      userId,
      'review-invalidation-first-' + userId,
      context(),
    );
    const updated = (await admin.updateDraft(
      created.id,
      {
        expectedRevisionId: originalRevisionId,
        contentSnapshot: editorial('Review invalidation updated'),
      },
      userId,
      'review-invalidation-update-' + userId,
      context(),
    )) as {
      currentDraftRevision: { id: string };
    };
    const nextRevisionId = updated.currentDraftRevision.id;

    expect(nextRevisionId).not.toBe(originalRevisionId);
    await expect(
      admin.publish(created.id, { expectedRevisionId: originalRevisionId }, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'REVISION_CONFLICT' } });
    await expect(
      admin.publish(created.id, { expectedRevisionId: nextRevisionId }, userId, context()),
    ).rejects.toMatchObject({ response: { code: 'REVISION_CONFLICT' } });

    const reviews = await db.$queryRaw<Array<{ revision_id: string }>>`
      SELECT travel_product_revision_id AS revision_id
      FROM travel_product_revision_reviews WHERE travel_product_id=${created.id}::uuid
    `;
    expect(reviews.map((row) => row.revision_id)).toEqual([originalRevisionId]);
  });

  it('replays a Pricing package creation response with its original revision metadata and no duplicate revision', async () => {
    const registry = new TravelProductSnapshotRegistry();
    const audit = new AuditService();
    const realBuilder = new TravelProductSnapshotBuilder(registry);
    const pricingCoordinator = new TravelProductRevisionCoordinator(realBuilder, registry, audit);
    const pricing = new PricePackageService(db, audit, pricingCoordinator);
    const input = {
      code: 'A' as const,
      name: 'Package A',
      minParticipants: 1,
      maxParticipants: 4,
      baseAmount: '250000',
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

    const state = await db.$queryRaw<
      Array<{
        package_count: number;
        revision_count: number;
        current_revision_number: number;
      }>
    >`
      SELECT
        (SELECT count(*)::int FROM price_packages WHERE id=${first.id}::uuid) AS package_count,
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
  it('refreshes every dependent product atomically for shared MeetingPoint and AddOn master updates', async () => {
    const audit = new AuditService();
    const registry = new TravelProductSnapshotRegistry();
    const realBuilder = new TravelProductSnapshotBuilder(registry);
    const masterBuilder = {
      build: async (
        tx: unknown,
        productId: string,
        revisionId: string,
        source: Record<string, unknown>,
      ) => {
        buildCalls += 1;
        if (failOnBuildCall === buildCalls) throw new Error('integration builder failure');
        return realBuilder.build(tx as never, productId, revisionId, source as never);
      },
    };
    const masterCoordinator = new TravelProductRevisionCoordinator(
      masterBuilder as never,
      registry,
      audit,
    );
    const meetingPoints = new MeetingPointPricingService(db, audit, masterCoordinator);
    const addOns = new AddOnPricingService(db, audit, masterCoordinator);
    const pointBefore = (
      await db.$queryRaw<Array<{ updated_at: string; name: string }>>`
      SELECT to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at,name FROM meeting_points WHERE id=${masterMeetingPointId}::uuid
    `
    )[0]!;
    const revisionsBefore = await db.$queryRaw<
      Array<{
        id: string;
        current_draft_revision_id: string;
        revision_count: number;
        draft_count: number;
      }>
    >`
      SELECT p.id,p.current_draft_revision_id,count(r.id)::int AS revision_count,
             count(r.id) FILTER (WHERE r.publication_state='DRAFT')::int AS draft_count
      FROM travel_products p JOIN travel_product_revisions r ON r.travel_product_id=p.id
      WHERE p.id=ANY(${productIds}::uuid[])
      GROUP BY p.id,p.current_draft_revision_id ORDER BY p.id
    `;

    buildCalls = 0;
    failOnBuildCall = 2;
    await expect(
      meetingPoints.updateMeetingPoint(
        masterMeetingPointId,
        {
          expectedUpdatedAt: pointBefore.updated_at,
          name: 'Meeting Point rollback must not persist',
          address: 'Alamat fixture',
          isActive: true,
        },
        userId,
        context(),
      ),
    ).rejects.toThrow('integration builder failure');
    failOnBuildCall = null;

    const afterRollbackPoint = await db.$queryRaw<Array<{ name: string }>>`
      SELECT name FROM meeting_points WHERE id=${masterMeetingPointId}::uuid
    `;
    const afterRollbackProducts = await db.$queryRaw<
      Array<{
        id: string;
        current_draft_revision_id: string;
        revision_count: number;
        draft_count: number;
      }>
    >`
      SELECT p.id,p.current_draft_revision_id,count(r.id)::int AS revision_count,
             count(r.id) FILTER (WHERE r.publication_state='DRAFT')::int AS draft_count
      FROM travel_products p JOIN travel_product_revisions r ON r.travel_product_id=p.id
      WHERE p.id=ANY(${productIds}::uuid[])
      GROUP BY p.id,p.current_draft_revision_id ORDER BY p.id
    `;
    expect(afterRollbackPoint[0]?.name).toBe('Shared Meeting Point');
    expect(afterRollbackProducts).toEqual(revisionsBefore);
    const rollbackAudit = await db.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM audit_events
      WHERE entity_type='MEETING_POINT' AND entity_id=${masterMeetingPointId}::uuid
        AND action='PRICING_MEETING_POINT_UPDATED'
    `;
    expect(rollbackAudit[0]?.count).toBe(0);

    const pointResult = await meetingPoints.updateMeetingPoint(
      masterMeetingPointId,
      {
        expectedUpdatedAt: pointBefore.updated_at,
        name: 'Shared Meeting Point Updated',
        address: 'Alamat fixture diperbarui',
        isActive: true,
      },
      userId,
      context(),
    );
    expect(pointResult.revisionUpdates.map((item) => item.productId)).toEqual(productIds);

    const currentMasters = await db.$queryRaw<
      Array<{
        point_updated_at: string;
        addon_updated_at: string;
      }>
    >`
      SELECT to_char(mp.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS point_updated_at,
             to_char(a.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS addon_updated_at
      FROM meeting_points mp CROSS JOIN add_ons a
      WHERE mp.id=${masterMeetingPointId}::uuid AND a.id=${masterAddOnId}::uuid
    `;
    const concurrent = await Promise.all([
      meetingPoints.updateMeetingPoint(
        masterMeetingPointId,
        {
          expectedUpdatedAt: currentMasters[0]!.point_updated_at,
          name: 'Shared Meeting Point Concurrent',
          address: 'Alamat concurrent',
          isActive: true,
        },
        userId,
        context(),
      ),
      addOns.updateAddOn(
        masterAddOnId,
        {
          expectedUpdatedAt: currentMasters[0]!.addon_updated_at,
          name: 'Shared Add-on Concurrent',
          pricingUnit: 'PER_UNIT',
          baseAmount: '12500',
          currency: 'IDR',
          isActive: true,
        },
        userId,
        context(),
      ),
    ]);
    expect(concurrent[0].revisionUpdates.map((item) => item.productId)).toEqual(productIds);
    expect(concurrent[1].revisionUpdates.map((item) => item.productId)).toEqual(productIds);

    const finalProducts = await db.$queryRaw<
      Array<{
        id: string;
        revision_count: number;
        draft_count: number;
        revision_number: number;
      }>
    >`
      SELECT p.id,count(r.id)::int AS revision_count,
             count(r.id) FILTER (WHERE r.publication_state='DRAFT')::int AS draft_count,
             max(r.revision_number) FILTER (WHERE r.id=p.current_draft_revision_id)::int AS revision_number
      FROM travel_products p JOIN travel_product_revisions r ON r.travel_product_id=p.id
      WHERE p.id=ANY(${productIds}::uuid[])
      GROUP BY p.id ORDER BY p.id
    `;
    expect(finalProducts).toHaveLength(2);
    for (let index = 0; index < finalProducts.length; index += 1) {
      expect(finalProducts[index]!.revision_count).toBe(revisionsBefore[index]!.revision_count + 3);
      expect(finalProducts[index]!.draft_count).toBe(1);
      expect(finalProducts[index]!.revision_number).toBe(
        revisionsBefore[index]!.revision_count + 3,
      );
    }

    const publishedSnapshots = await db.$queryRaw<
      Array<{
        id: string;
        meeting_point_name: string;
        meeting_point_fee: string;
        tier_amount: string;
        add_on_name: string;
        add_on_amount: string;
      }>
    >`
      SELECT p.id,
        (SELECT item->'meetingPoints'->0->>'name'
         FROM jsonb_array_elements(r.content_snapshot->'packages') item
         WHERE item->>'id'=masterPackageIds.id::text) AS meeting_point_name,
        (SELECT item->'meetingPoints'->0->>'additionalFeePerParticipant'
         FROM jsonb_array_elements(r.content_snapshot->'packages') item
         WHERE item->>'id'=masterPackageIds.id::text) AS meeting_point_fee,
        (SELECT item->'tiers'->0->>'unitAmount'
         FROM jsonb_array_elements(r.content_snapshot->'packages') item
         WHERE item->>'id'=masterPackageIds.id::text) AS tier_amount,
        (SELECT item->'addOns'->0->>'name'
         FROM jsonb_array_elements(r.content_snapshot->'packages') item
         WHERE item->>'id'=masterPackageIds.id::text) AS add_on_name,
        (SELECT item->'addOns'->0->>'unitAmount'
         FROM jsonb_array_elements(r.content_snapshot->'packages') item
         WHERE item->>'id'=masterPackageIds.id::text) AS add_on_amount
      FROM travel_products p
      JOIN travel_product_revisions r ON r.id=p.current_draft_revision_id AND r.travel_product_id=p.id
      JOIN unnest(${productIds}::uuid[],${masterPackageIds}::uuid[]) AS masterPackageIds(product_id,id)
        ON masterPackageIds.product_id=p.id
      ORDER BY p.id
    `;
    expect(publishedSnapshots).toEqual(
      productIds.map((id) => ({
        id,
        meeting_point_name: 'Shared Meeting Point Concurrent',
        meeting_point_fee: '0',
        tier_amount: '100000',
        add_on_name: 'Shared Add-on Concurrent',
        add_on_amount: '12500',
      })),
    );
    const masterAudit = await db.$queryRaw<Array<{ entity_type: string; action_count: number }>>`
      SELECT entity_type,count(*)::int AS action_count FROM audit_events
      WHERE (entity_type='MEETING_POINT' AND entity_id=${masterMeetingPointId}::uuid
             AND action='PRICING_MEETING_POINT_UPDATED')
         OR (entity_type='ADD_ON' AND entity_id=${masterAddOnId}::uuid
             AND action='PRICING_ADD_ON_UPDATED')
      GROUP BY entity_type ORDER BY entity_type
    `;
    expect(masterAudit).toEqual([
      { entity_type: 'ADD_ON', action_count: 1 },
      { entity_type: 'MEETING_POINT', action_count: 2 },
    ]);
  });
});
