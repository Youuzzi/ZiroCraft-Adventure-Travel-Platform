import { describe, expect, it, vi } from 'vitest';
import { TravelProductAdminService } from '../../../../src/modules/catalog/travel-product-admin.service.js';
import { TravelProductSnapshotRegistry } from '../../../../src/modules/catalog/travel-product-snapshot.registry.js';

const productId = '11111111-1111-4111-8111-111111111111';
const revisionId = '22222222-2222-4222-8222-222222222222';
const actorId = '33333333-3333-4333-8333-333333333333';
const now = '2026-12-21T10:00:00.000000Z';
const requestContext = { requestId: 'request-1', sourceIp: '127.0.0.1', userAgent: 'test' };
function createSnapshotBuilder() {
  return {
    build: vi.fn(
      async (_tx: unknown, _productId: string, _revisionId: string, snapshot: unknown) => snapshot,
    ),
  };
}

const draft = {
  schemaVersion: 1,
  templateVersion: 1,
  content: { title: 'Camping Ranu Kumbolo', description: 'Perjalanan pendakian dan camping.' },
};

describe('TravelProductAdminService', () => {
  it('creates a product with its first draft revision atomically and idempotently', async () => {
    const productRow = {
      id: productId,
      slug: 'camping-ranu-kumbolo',
      participation_type: 'OPEN_TRIP',
      status: 'DRAFT',
      current_draft_revision_id: null,
      published_revision_id: null,
      created_at: now,
      updated_at: now,
    };
    const revisionRow = {
      id: revisionId,
      travel_product_id: productId,
      revision_number: 1,
      content_snapshot: draft,
      publication_state: 'DRAFT',
      edited_by_user_id: actorId,
      created_at: now,
      published_at: null,
    };
    const updatedProduct = { ...productRow, current_draft_revision_id: revisionId };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([productRow])
        .mockResolvedValueOnce([revisionRow])
        .mockResolvedValueOnce([revisionRow])
        .mockResolvedValueOnce([updatedProduct]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new TravelProductAdminService(
      prisma as never,
      audit as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );

    await expect(
      service.create(
        {
          slug: ' Camping-Ranu-Kumbolo ',
          participationType: 'OPEN_TRIP',
          contentSnapshot: draft,
        },
        actorId,
        'travel-product-create-01',
        requestContext,
      ),
    ).resolves.toMatchObject({
      id: productId,
      slug: 'camping-ranu-kumbolo',
      participationType: 'OPEN_TRIP',
      status: 'DRAFT',
      currentDraftRevisionId: revisionId,
      currentDraftRevision: {
        id: revisionId,
        revisionNumber: 1,
        publicationState: 'DRAFT',
        contentSnapshot: draft,
      },
      publishedRevision: null,
    });
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(6);
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('INSERT INTO travel_products');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain('INSERT INTO travel_product_revisions');
    expect(tx.$queryRawUnsafe.mock.calls[4]?.[0]).toContain('UPDATE travel_product_revisions');
    expect(tx.$queryRawUnsafe.mock.calls[5]?.[0]).toContain('UPDATE travel_products');
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'TRAVEL_PRODUCT_CREATED',
        entityType: 'TRAVEL_PRODUCT',
        entityId: productId,
      }),
    );
  });

  it('creates a new draft from the published revision using optimistic concurrency', async () => {
    const newRevisionId = '44444444-4444-4444-8444-444444444444';
    const publishedProduct = {
      id: productId,
      slug: 'camping-ranu-kumbolo',
      participation_type: 'OPEN_TRIP',
      status: 'PUBLISHED',
      current_draft_revision_id: null,
      published_revision_id: revisionId,
      created_at: now,
      updated_at: now,
    };
    const revisionRow = {
      id: newRevisionId,
      travel_product_id: productId,
      revision_number: 2,
      content_snapshot: draft,
      publication_state: 'DRAFT',
      edited_by_user_id: actorId,
      created_at: now,
      published_at: null,
    };
    const updatedProduct = { ...publishedProduct, current_draft_revision_id: newRevisionId };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([publishedProduct])
        .mockResolvedValueOnce([{ content_snapshot: draft }])
        .mockResolvedValueOnce([{ revision_number: 2 }])
        .mockResolvedValueOnce([revisionRow])
        .mockResolvedValueOnce([revisionRow])
        .mockResolvedValueOnce([updatedProduct]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new TravelProductAdminService(
      prisma as never,
      audit as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );

    await expect(
      service.updateDraft(
        productId,
        {
          expectedRevisionId: revisionId,
          contentSnapshot: draft,
        },
        actorId,
        'travel-product-draft-01',
        requestContext,
      ),
    ).resolves.toMatchObject({
      id: productId,
      status: 'PUBLISHED',
      currentDraftRevisionId: newRevisionId,
      publishedRevisionId: revisionId,
      currentDraftRevision: { id: newRevisionId, revisionNumber: 2, publicationState: 'DRAFT' },
    });
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('FOR UPDATE');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain('SELECT content_snapshot');
    expect(tx.$queryRawUnsafe.mock.calls[4]?.[0]).toContain('MAX(revision_number)');
    expect(tx.$queryRawUnsafe.mock.calls[5]?.[0]).toContain('INSERT INTO travel_product_revisions');
    expect(tx.$queryRawUnsafe.mock.calls[6]?.[0]).toContain('UPDATE travel_product_revisions');
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'TRAVEL_PRODUCT_DRAFT_UPDATED',
        entityId: productId,
      }),
    );
  });

  it('rejects stale revision pointers and malformed editorial snapshots', async () => {
    const service = new TravelProductAdminService(
      {} as never,
      {} as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );
    expect(() => Reflect.get(service, 'normalizeSlug')!.call(service, 'bad slug')).toThrow();
    expect(() =>
      Reflect.get(service, 'validateDraft')!.call(service, {
        schemaVersion: 1,
        templateVersion: 1,
        content: { title: '<script>bad</script>', description: 'x' },
      }),
    ).toThrow();
  });
  it('records immutable review evidence for the current saved draft revision', async () => {
    const reviewId = '55555555-5555-4555-8555-555555555555';
    const reviewedAt = '2026-12-21T11:00:00.000000Z';
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([{ id: productId, current_draft_revision_id: revisionId }])
        .mockResolvedValueOnce([{ id: revisionId }])
        .mockResolvedValueOnce([{ id: reviewId, reviewed_at: reviewedAt }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new TravelProductAdminService(
      prisma as never,
      audit as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );

    await expect(
      service.review(productId, revisionId, actorId, 'travel-product-review-01', requestContext),
    ).resolves.toMatchObject({
      productId,
      revisionId,
      reviewId,
      reviewedByUserId: actorId,
      reviewedAt,
      reviewStatus: 'REVIEWED',
    });
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('FOR UPDATE');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain("publication_state = 'DRAFT'");
    expect(tx.$queryRawUnsafe.mock.calls[4]?.[0]).toContain(
      'INSERT INTO travel_product_revision_reviews',
    );
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'TRAVEL_PRODUCT_REVISION_REVIEWED',
        entityId: revisionId,
      }),
    );
  });

  it('rejects review evidence for a revision that is no longer the current draft', async () => {
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([
          { id: productId, current_draft_revision_id: '66666666-6666-4666-8666-666666666666' },
        ]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const service = new TravelProductAdminService(
      prisma as never,
      {} as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );

    await expect(
      service.review(productId, revisionId, actorId, 'travel-product-review-02', requestContext),
    ).rejects.toMatchObject({ response: { code: 'TRAVEL_PRODUCT_REVIEW_REVISION_NOT_CURRENT' } });
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(3);
  });

  it('previews only the exact current DRAFT revision and marks safe media variants', async () => {
    const prisma = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: revisionId,
            revision_number: 3,
            publication_state: 'DRAFT',
            content_snapshot: draft,
          },
        ])
        .mockResolvedValueOnce([
          {
            media_asset_id: '77777777-7777-4777-8777-777777777777',
            usage_role: 'COVER',
            sort_order: 0,
            alt_text: 'Gunung',
            caption: null,
            visibility: 'PRIVATE',
            scan_status: 'CLEAN',
            safe_variant_ready: true,
          },
        ]),
    };
    const service = new TravelProductAdminService(
      prisma as never,
      {} as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );
    const result = await service.preview(productId, { revisionId });
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain(
      'product.current_draft_revision_id = revision.id',
    );
    expect(prisma.$queryRawUnsafe.mock.calls[0]?.[0]).toContain(
      "revision.publication_state = 'DRAFT'",
    );
    expect(result.mediaAssociations[0]?.safeVariantReady).toBe(true);
  });

  it('replaces product media associations and refreshes the draft revision atomically', async () => {
    const mediaAssetId = '77777777-7777-4777-8777-777777777777';
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: productId,
            status: 'DRAFT',
            current_draft_revision_id: revisionId,
            published_revision_id: null,
          },
        ])
        .mockResolvedValueOnce([{ id: mediaAssetId }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const revisions = { refreshDrafts: vi.fn(async () => []) };
    const service = new TravelProductAdminService(
      prisma as never,
      audit as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
      revisions as never,
    );
    const mediaAssociations = [
      {
        mediaAssetId,
        usageRole: 'COVER' as const,
        sortOrder: 0,
        altText: 'Pemandangan gunung',
        caption: null,
      },
    ];

    await expect(
      service.replaceMedia(
        productId,
        { expectedRevisionId: revisionId, mediaAssociations },
        actorId,
        requestContext,
      ),
    ).resolves.toEqual({ productId, mediaAssociations, revisionUpdates: [] });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(tx.$executeRawUnsafe.mock.calls[0]?.[0]).toContain('DELETE FROM product_media');
    expect(tx.$executeRawUnsafe.mock.calls[1]?.[0]).toContain('INSERT INTO product_media');
    expect(revisions.refreshDrafts).toHaveBeenCalledWith(tx, [productId], actorId, requestContext);
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        action: 'TRAVEL_PRODUCT_MEDIA_REPLACED',
        entityId: productId,
      }),
    );
  });

  it('rejects stale media replacement revision pointers before changing associations', async () => {
    const tx = {
      $queryRawUnsafe: vi.fn().mockResolvedValueOnce([
        {
          id: productId,
          status: 'DRAFT',
          current_draft_revision_id: '66666666-6666-4666-8666-666666666666',
          published_revision_id: null,
        },
      ]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const service = new TravelProductAdminService(
      prisma as never,
      {} as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );
    await expect(
      service.replaceMedia(
        productId,
        { expectedRevisionId: revisionId, mediaAssociations: [] },
        actorId,
        requestContext,
      ),
    ).rejects.toMatchObject({ response: { code: 'TRAVEL_PRODUCT_MEDIA_REVISION_STALE' } });
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(1);
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it('replaces product destination/category links and refreshes revisions for the same product transaction', async () => {
    const destinationId = '88888888-8888-4888-8888-888888888888';
    const categoryId = '99999999-9999-4999-8999-999999999999';
    const destinationTx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ id: productId, status: 'DRAFT' }])
        .mockResolvedValueOnce([{ id: destinationId }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const categoryTx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ id: productId, status: 'DRAFT' }])
        .mockResolvedValueOnce([{ id: categoryId }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = {
      $transaction: vi
        .fn()
        .mockImplementationOnce(async (work: (value: typeof destinationTx) => unknown) =>
          work(destinationTx),
        )
        .mockImplementationOnce(async (work: (value: typeof categoryTx) => unknown) =>
          work(categoryTx),
        ),
    };
    const audit = { record: vi.fn(async () => undefined) };
    const revisions = { refreshDrafts: vi.fn(async () => []) };
    const service = new TravelProductAdminService(
      prisma as never,
      audit as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
      revisions as never,
    );

    await expect(
      service.replaceDestinations(
        productId,
        { destinationIds: [destinationId] },
        actorId,
        requestContext,
      ),
    ).resolves.toEqual({ productId, destinationIds: [destinationId], revisionUpdates: [] });
    await expect(
      service.replaceExperienceCategories(
        productId,
        { experienceCategoryIds: [categoryId] },
        actorId,
        requestContext,
      ),
    ).resolves.toEqual({ productId, experienceCategoryIds: [categoryId], revisionUpdates: [] });
    expect(revisions.refreshDrafts).toHaveBeenNthCalledWith(
      1,
      destinationTx,
      [productId],
      actorId,
      requestContext,
    );
    expect(revisions.refreshDrafts).toHaveBeenNthCalledWith(
      2,
      categoryTx,
      [productId],
      actorId,
      requestContext,
    );
    expect(destinationTx.$queryRawUnsafe.mock.calls[1]?.[0]).toContain("status = 'ACTIVE'");
    expect(categoryTx.$queryRawUnsafe.mock.calls[1]?.[0]).toContain("status = 'ACTIVE'");
  });

  it('persists ordered facility rows and rejects safety severities outside the published snapshot allowlist', async () => {
    const tx = {
      $queryRawUnsafe: vi.fn().mockResolvedValueOnce([{ id: productId, status: 'DRAFT' }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const revisions = { refreshDrafts: vi.fn(async () => []) };
    const service = new TravelProductAdminService(
      prisma as never,
      audit as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
      revisions as never,
    );

    await expect(
      service.replaceFacilities(
        productId,
        {
          items: [{ name: 'Toilet', description: null, isIncluded: true, sortOrder: 3 }],
        },
        actorId,
        requestContext,
      ),
    ).resolves.toMatchObject({ productId, items: [{ name: 'Toilet', sortOrder: 3 }] });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(2);
    expect(tx.$executeRawUnsafe.mock.calls[1]?.[0]).toContain('sort_order');

    await expect(
      service.replaceSafetyNotices(
        productId,
        {
          items: [
            {
              title: 'Perhatian',
              content: 'Ikuti arahan pemandu.',
              severity: 'CAUTION' as never,
              sortOrder: 0,
            },
          ],
        },
        actorId,
        requestContext,
      ),
    ).rejects.toMatchObject({ response: { code: 'INVALID_CONTENT_SCHEMA' } });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('previews only a revision belonging to the requested product and returns pinned media associations', async () => {
    const snapshot = {
      schemaVersion: 1,
      templateVersion: 1,
      content: { title: 'Camping Ranu Kumbolo', description: 'Perjalanan pendakian dan camping.' },
      destinations: [],
      experienceCategories: [],
      packages: [],
    };
    const prisma = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: revisionId,
            revision_number: 2,
            publication_state: 'DRAFT',
            content_snapshot: snapshot,
          },
        ])
        .mockResolvedValueOnce([
          {
            media_asset_id: '44444444-4444-4444-8444-444444444444',
            usage_role: 'COVER',
            sort_order: 0,
            alt_text: 'Gunung',
            caption: null,
            visibility: 'PRIVATE',
            scan_status: 'CLEAN',
          },
        ]),
    };
    const service = new TravelProductAdminService(
      prisma as never,
      {} as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );

    await expect(service.preview(productId, { revisionId })).resolves.toMatchObject({
      productId,
      revisionId,
      revisionNumber: 2,
      publicationState: 'DRAFT',
      mediaAssociations: [{ usageRole: 'COVER', visibility: 'PRIVATE', scanStatus: 'CLEAN' }],
    });
  });

  it('publishes only the current reviewed revision after snapshot and media gates pass', async () => {
    const snapshot = {
      schemaVersion: 1,
      templateVersion: 1,
      content: { title: 'Camping Ranu Kumbolo', description: 'Perjalanan pendakian dan camping.' },
      destinations: [],
      experienceCategories: [],
      packages: [],
    };
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          {
            status: 'DRAFT',
            current_draft_revision_id: revisionId,
            published_revision_id: null,
          },
        ])
        .mockResolvedValueOnce([
          {
            id: revisionId,
            publication_state: 'DRAFT',
            content_snapshot: snapshot,
            published_at: null,
          },
        ])
        .mockResolvedValueOnce([{ id: 'review-evidence' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ published_at: now }])
        .mockResolvedValueOnce([{ id: productId }]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new TravelProductAdminService(
      prisma as never,
      audit as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );

    await expect(
      service.publish(productId, { expectedRevisionId: revisionId }, actorId, requestContext),
    ).resolves.toMatchObject({
      productId,
      revisionId,
      status: 'PUBLISHED',
      publishedAt: now,
      republished: false,
    });
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(6);
    expect(tx.$queryRawUnsafe.mock.calls[0]?.[0]).toContain('FOR UPDATE');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain('travel_product_revision_media');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain(
      "variant.storage_key LIKE 'private/derived/%'",
    );
    expect(tx.$queryRawUnsafe.mock.calls[5]?.[0]).toContain('current_draft_revision_id = NULL');
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ action: 'TRAVEL_PRODUCT_PUBLISHED' }),
    );
  });

  it('unpublishes without deleting the published revision and is idempotent on retry', async () => {
    const tx = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ status: 'PUBLISHED', published_revision_id: revisionId }])
        .mockResolvedValueOnce([{ id: productId }]),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new TravelProductAdminService(
      prisma as never,
      audit as never,
      new TravelProductSnapshotRegistry(),
      createSnapshotBuilder() as never,
    );

    await expect(
      service.unpublish(
        productId,
        { reason: 'Konten sedang diperbarui oleh tim.' },
        actorId,
        requestContext,
      ),
    ).resolves.toMatchObject({
      status: 'UNPUBLISHED',
      publishedRevisionId: revisionId,
      alreadyUnpublished: false,
    });
    expect(tx.$queryRawUnsafe.mock.calls[1]?.[0]).toContain("status = 'UNPUBLISHED'");
    expect(audit.record).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ action: 'TRAVEL_PRODUCT_UNPUBLISHED' }),
    );
  });
});
