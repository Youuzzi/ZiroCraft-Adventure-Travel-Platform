import { describe, expect, it, vi } from 'vitest';
import { TravelProductRevisionCoordinator } from '../../../../src/modules/catalog/travel-product-revision.coordinator.js';

const actor = '11111111-1111-4111-8111-111111111111';
const productA = '22222222-2222-4222-8222-222222222222';
const productB = '33333333-3333-4333-8333-333333333333';
const revisionA = '44444444-4444-4444-8444-444444444444';
const ctx = { requestId: 'req-1', sourceIp: null, userAgent: null };

function setup() {
  const tx = { $queryRawUnsafe: vi.fn(), $executeRawUnsafe: vi.fn(), $executeRaw: vi.fn() };
  const builder = { build: vi.fn(async () => ({ schemaVersion: 1 })) };
  const registry = { validateDraft: vi.fn((value) => value) };
  const audit = { record: vi.fn(async () => undefined) };
  const coordinator = new TravelProductRevisionCoordinator(
    builder as never,
    registry as never,
    audit as never,
  );
  return { tx, builder, registry, audit, coordinator };
}

describe('TravelProductRevisionCoordinator', () => {
  it('locks products in sorted order and creates a fresh draft from the current draft snapshot', async () => {
    const { tx, builder, audit, coordinator } = setup();
    tx.$queryRawUnsafe
      .mockResolvedValueOnce([
        {
          id: productB,
          status: 'DRAFT',
          current_draft_revision_id: revisionA,
          published_revision_id: null,
        },
        {
          id: productA,
          status: 'DRAFT',
          current_draft_revision_id: revisionA,
          published_revision_id: null,
        },
      ])
      .mockResolvedValue([{ id: 'row' }])
      .mockResolvedValueOnce([
        {
          id: revisionA,
          content_snapshot: {
            schemaVersion: 1,
            templateVersion: 1,
            content: { title: 'Trip', description: 'Description' },
          },
          publication_state: 'DRAFT',
        },
      ])
      .mockResolvedValueOnce([{ id: revisionA }])
      .mockResolvedValueOnce([{ revision_number: 2 }])
      .mockResolvedValueOnce([{ id: 'new-revision-a' }])
      .mockResolvedValueOnce([{ id: 'new-revision-a' }])
      .mockResolvedValueOnce([{ id: productA }])
      .mockResolvedValueOnce([
        {
          id: revisionA,
          content_snapshot: {
            schemaVersion: 1,
            templateVersion: 1,
            content: { title: 'Trip', description: 'Description' },
          },
          publication_state: 'DRAFT',
        },
      ])
      .mockResolvedValueOnce([{ id: revisionA }])
      .mockResolvedValueOnce([{ revision_number: 3 }])
      .mockResolvedValueOnce([{ id: 'new-revision-b' }])
      .mockResolvedValueOnce([{ id: 'new-revision-b' }])
      .mockResolvedValueOnce([{ id: productB }]);

    const result = await coordinator.refreshDrafts(
      tx as never,
      [productB, productA, productA],
      actor,
      ctx as never,
    );

    expect(result).toHaveLength(2);
    expect(tx.$queryRawUnsafe.mock.calls[0]?.[0]).toContain('ORDER BY id');
    expect(tx.$queryRawUnsafe.mock.calls[0]?.[1]).toEqual([productA, productB]);
    expect(builder.build).toHaveBeenCalledTimes(2);
    expect(audit.record).toHaveBeenCalledTimes(2);
  });

  it('rejects the entire batch when one impacted product has no revision base', async () => {
    const { tx, builder, audit, coordinator } = setup();
    tx.$queryRawUnsafe.mockResolvedValueOnce([
      {
        id: productA,
        status: 'DRAFT',
        current_draft_revision_id: null,
        published_revision_id: null,
      },
    ]);

    await expect(
      coordinator.refreshDrafts(tx as never, [productA], actor, ctx as never),
    ).rejects.toMatchObject({ response: { code: 'TRAVEL_PRODUCT_REVISION_BASE_REQUIRED' } });
    expect(builder.build).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
