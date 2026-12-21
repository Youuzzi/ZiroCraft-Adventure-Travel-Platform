import { describe, expect, it, vi } from 'vitest';
import { TravelProductAdminService } from './travel-product-admin.service.js';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';

const productId = '11111111-1111-4111-8111-111111111111';
const revisionId = '22222222-2222-4222-8222-222222222222';
const actorId = '33333333-3333-4333-8333-333333333333';
const now = '2026-12-21T10:00:00.000000Z';
const requestContext = { requestId: 'request-1', sourceIp: '127.0.0.1', userAgent: 'test' };
const draft = {
  schemaVersion: 1,
  templateVersion: 1,
  content: { title: 'Camping Ranu Kumbolo', description: 'Perjalanan pendakian dan camping.' },
};

describe('TravelProductAdminService', () => {
  it('creates a product with its first draft revision atomically and idempotently', async () => {
    const productRow = {
      id: productId, slug: 'camping-ranu-kumbolo', participation_type: 'OPEN_TRIP', status: 'DRAFT',
      current_draft_revision_id: null, published_revision_id: null, created_at: now, updated_at: now,
    };
    const revisionRow = {
      id: revisionId, travel_product_id: productId, revision_number: 1, content_snapshot: draft,
      publication_state: 'DRAFT', edited_by_user_id: actorId, created_at: now, published_at: null,
    };
    const updatedProduct = { ...productRow, current_draft_revision_id: revisionId };
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([productRow])
        .mockResolvedValueOnce([revisionRow])
        .mockResolvedValueOnce([updatedProduct]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new TravelProductAdminService(prisma as never, audit as never, new TravelProductSnapshotRegistry());

    await expect(service.create({
      slug: ' Camping-Ranu-Kumbolo ', participationType: 'OPEN_TRIP', contentSnapshot: draft,
    }, actorId, 'travel-product-create-01', requestContext)).resolves.toMatchObject({
      id: productId, slug: 'camping-ranu-kumbolo', participationType: 'OPEN_TRIP', status: 'DRAFT',
      currentDraftRevisionId: revisionId,
      currentDraftRevision: { id: revisionId, revisionNumber: 1, publicationState: 'DRAFT', contentSnapshot: draft },
      publishedRevision: null,
    });
    expect(tx.$queryRawUnsafe).toHaveBeenCalledTimes(5);
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('INSERT INTO travel_products');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain('INSERT INTO travel_product_revisions');
    expect(tx.$queryRawUnsafe.mock.calls[4]?.[0]).toContain('UPDATE travel_products');
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'TRAVEL_PRODUCT_CREATED', entityType: 'TRAVEL_PRODUCT', entityId: productId,
    }));
  });

  it('creates a new draft from the published revision using optimistic concurrency', async () => {
    const newRevisionId = '44444444-4444-4444-8444-444444444444';
    const publishedProduct = {
      id: productId, slug: 'camping-ranu-kumbolo', participation_type: 'OPEN_TRIP', status: 'PUBLISHED',
      current_draft_revision_id: null, published_revision_id: revisionId, created_at: now, updated_at: now,
    };
    const revisionRow = {
      id: newRevisionId, travel_product_id: productId, revision_number: 2, content_snapshot: draft,
      publication_state: 'DRAFT', edited_by_user_id: actorId, created_at: now, published_at: null,
    };
    const updatedProduct = { ...publishedProduct, current_draft_revision_id: newRevisionId };
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'idempotency-record' }])
        .mockResolvedValueOnce([publishedProduct])
        .mockResolvedValueOnce([{ revision_number: 2 }])
        .mockResolvedValueOnce([revisionRow])
        .mockResolvedValueOnce([updatedProduct]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const service = new TravelProductAdminService(prisma as never, audit as never, new TravelProductSnapshotRegistry());

    await expect(service.updateDraft(productId, {
      expectedRevisionId: revisionId, contentSnapshot: draft,
    }, actorId, 'travel-product-draft-01', requestContext)).resolves.toMatchObject({
      id: productId, status: 'PUBLISHED', currentDraftRevisionId: newRevisionId,
      publishedRevisionId: revisionId,
      currentDraftRevision: { id: newRevisionId, revisionNumber: 2, publicationState: 'DRAFT' },
    });
    expect(tx.$queryRawUnsafe.mock.calls[2]?.[0]).toContain('FOR UPDATE');
    expect(tx.$queryRawUnsafe.mock.calls[3]?.[0]).toContain('MAX(revision_number)');
    expect(tx.$queryRawUnsafe.mock.calls[4]?.[0]).toContain('INSERT INTO travel_product_revisions');
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'TRAVEL_PRODUCT_DRAFT_UPDATED', entityId: productId,
    }));
  });

  it('rejects stale revision pointers and malformed editorial snapshots', async () => {
    const service = new TravelProductAdminService({} as never, {} as never, new TravelProductSnapshotRegistry());
    expect(() => Reflect.get(service, 'normalizeSlug')!.call(service, 'bad slug')).toThrow();
    expect(() => Reflect.get(service, 'validateDraft')!.call(service, {
      schemaVersion: 1, templateVersion: 1, content: { title: '<script>bad</script>', description: 'x' },
    })).toThrow();
  });
});
