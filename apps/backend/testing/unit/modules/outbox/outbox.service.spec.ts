import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OutboxService } from '../../../../src/modules/outbox/outbox.service.js';

const AGGREGATE_ID = '11111111-1111-4111-8111-111111111111';

describe('OutboxService', () => {
  it('enqueues a versioned event with PENDING status and a deduplication key', async () => {
    const query = vi.fn().mockResolvedValue([{ id: '22222222-2222-4222-8222-222222222222' }]);
    const service = new OutboxService();

    await expect(
      service.enqueue({ $queryRawUnsafe: query } as never, {
        deduplicationKey: 'booking.created:' + AGGREGATE_ID,
        eventType: 'BOOKING_CREATED',
        eventVersion: 1,
        aggregateType: 'BOOKING',
        aggregateId: AGGREGATE_ID,
        payload: { bookingId: AGGREGATE_ID, participantCount: 2, currency: 'IDR' },
      }),
    ).resolves.toEqual({ outboxMessageId: '22222222-2222-4222-8222-222222222222' });

    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]?.[0]).toContain("'PENDING'");
    expect(query.mock.calls[0]?.[1]).toBe('booking.created:' + AGGREGATE_ID);
  });

  it('returns null for an already-enqueued deduplication key without creating a duplicate', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const service = new OutboxService();

    await expect(
      service.enqueueIdempotent({ $queryRawUnsafe: query } as never, {
        deduplicationKey: 'booking.created:' + AGGREGATE_ID,
        eventType: 'BOOKING_CREATED',
        eventVersion: 1,
        aggregateType: 'BOOKING',
        aggregateId: AGGREGATE_ID,
        payload: { bookingId: AGGREGATE_ID },
      }),
    ).resolves.toBeNull();
    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]?.[0]).toContain('ON CONFLICT (deduplication_key) DO NOTHING');
  });

  it('rejects invalid envelopes before persistence', async () => {
    const query = vi.fn();
    const service = new OutboxService();

    await expect(
      service.enqueue({ $queryRawUnsafe: query } as never, {
        deduplicationKey: 'booking.created:' + AGGREGATE_ID,
        eventType: 'BOOKING_CREATED',
        eventVersion: 0,
        aggregateType: 'BOOKING',
        aggregateId: AGGREGATE_ID,
        payload: { bookingId: AGGREGATE_ID },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(query).not.toHaveBeenCalled();
  });

  it('rejects array payloads instead of accepting an untyped event envelope', async () => {
    const query = vi.fn();
    const service = new OutboxService();

    await expect(
      service.enqueue({ $queryRawUnsafe: query } as never, {
        deduplicationKey: 'booking.created:' + AGGREGATE_ID,
        eventType: 'BOOKING_CREATED',
        eventVersion: 1,
        aggregateType: 'BOOKING',
        aggregateId: AGGREGATE_ID,
        payload: [] as never,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });
});
