import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AuditReadService } from '../../../../../src/modules/identity-access/audit/read.service.js';

const event = {
  id: '11111111-1111-4111-8111-111111111111',
  actor_type: 'HUMAN',
  actor_user_id: '22222222-2222-4222-8222-222222222222',
  actor_reference: null,
  actor_display_name: 'Admin A',
  current_actor_name: 'Admin A',
  action: 'TRAVEL_PRODUCT_PUBLISHED',
  entity_type: 'TRAVEL_PRODUCT',
  entity_id: '33333333-3333-4333-8333-333333333333',
  outcome: 'SUCCESS',
  request_id: '44444444-4444-4444-8444-444444444444',
  reason: 'Publish konten yang sudah direview',
  legal_basis_reference: null,
  before_data: null,
  after_data: { revisionId: '55555555-5555-4555-8555-555555555555' },
  metadata: { revisionNumber: 2 },
  created_at: new Date('2026-12-22T10:00:00.000Z'),
};

describe('AuditReadService', () => {
  it('returns paginated immutable events with actor snapshot and filters', async () => {
    const queryRawUnsafe = vi
      .fn()
      .mockResolvedValueOnce([event])
      .mockResolvedValueOnce([{ total: 1n }]);
    const service = new AuditReadService({ $queryRawUnsafe: queryRawUnsafe } as never);
    const result = await service.list({
      action: 'TRAVEL_PRODUCT_PUBLISHED',
      limit: '25',
      offset: '0',
    });
    expect(result.meta).toEqual({ limit: 25, offset: 0, total: 1 });
    expect(result.items[0]).toMatchObject({
      actorName: 'Admin A',
      action: 'TRAVEL_PRODUCT_PUBLISHED',
      entityType: 'TRAVEL_PRODUCT',
      outcome: 'SUCCESS',
    });
    expect(queryRawUnsafe).toHaveBeenCalledTimes(2);
    expect(queryRawUnsafe.mock.calls[0]?.[1]).toBeNull();
  });

  it('does not mislabel historical human events when no immutable name snapshot exists', async () => {
    const historicalEvent = { ...event, actor_display_name: null };
    const queryRawUnsafe = vi
      .fn()
      .mockResolvedValueOnce([historicalEvent])
      .mockResolvedValueOnce([{ total: 1n }]);
    const service = new AuditReadService({ $queryRawUnsafe: queryRawUnsafe } as never);

    const result = await service.list({});

    expect(result.items[0]?.actorName).toBe('Pengguna (nama historis tidak tersedia)');
  });

  it('rejects invalid actor filters before querying', async () => {
    const queryRawUnsafe = vi.fn();
    const service = new AuditReadService({ $queryRawUnsafe: queryRawUnsafe } as never);
    await expect(service.list({ actorUserId: 'not-a-uuid' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(queryRawUnsafe).not.toHaveBeenCalled();
  });

  it('returns NotFound for an unknown immutable event', async () => {
    const queryRawUnsafe = vi.fn().mockResolvedValue([]);
    const service = new AuditReadService({ $queryRawUnsafe: queryRawUnsafe } as never);
    await expect(service.get('11111111-1111-4111-8111-111111111111')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
