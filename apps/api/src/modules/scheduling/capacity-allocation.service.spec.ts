import { ConflictException, InternalServerErrorException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CapacityAllocationService } from './capacity-allocation.service.js';

const DEPARTURE_ID = '11111111-1111-4111-8111-111111111111';
const BOOKING_ID = '22222222-2222-4222-8222-222222222222';
const ALLOCATION_ID = '33333333-3333-4333-8333-333333333333';

describe('CapacityAllocationService', () => {
  it('reserves one capacity unit per Open Trip participant atomically with the allocation row', async () => {
    const query = vi.fn().mockResolvedValue([{ allocation_id: ALLOCATION_ID }]);
    const service = new CapacityAllocationService();

    const result = await service.reserve({ $queryRawUnsafe: query } as never, {
      departureId: DEPARTURE_ID,
      bookingId: BOOKING_ID,
      participantCount: 4,
      capacityUnit: 'PARTICIPANT',
    });

    expect(result).toEqual({ allocationId: ALLOCATION_ID, capacityUnits: 4 });
    expect(query).toHaveBeenCalledOnce();
    const [sql, departureId, bookingId, unit, units, sequence, participants] = query.mock.calls[0]!;
    expect(sql).toContain('capacity_total - capacity_allocated >= $4::integer');
    expect(sql).toContain('INSERT INTO capacity_allocations');
    expect(sql).toContain('booking_closes_at > clock_timestamp()');
    expect([departureId, bookingId, unit, units, sequence, participants]).toEqual([
      DEPARTURE_ID, BOOKING_ID, 'PARTICIPANT', 4, 1, 4,
    ]);
  });

  it('reserves exactly one group unit for a Private Trip regardless of participant count', async () => {
    const query = vi.fn().mockResolvedValue([{ allocation_id: ALLOCATION_ID }]);
    const service = new CapacityAllocationService();

    const result = await service.reserve({ $queryRawUnsafe: query } as never, {
      departureId: DEPARTURE_ID,
      bookingId: BOOKING_ID,
      participantCount: 7,
      capacityUnit: 'GROUP',
    });

    expect(result.capacityUnits).toBe(1);
    expect(query.mock.calls[0]?.[3]).toBe('GROUP');
    expect(query.mock.calls[0]?.[4]).toBe(1);
    expect(query.mock.calls[0]?.[5]).toBe(1);
    expect(query.mock.calls[0]?.[6]).toBe(7);
  });

  it('rejects a last-capacity race when the conditional departure update returns no row', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const service = new CapacityAllocationService();

    await expect(service.reserve({ $queryRawUnsafe: query } as never, {
      departureId: DEPARTURE_ID,
      bookingId: BOOKING_ID,
      participantCount: 2,
      capacityUnit: 'PARTICIPANT',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(query).toHaveBeenCalledOnce();
  });

  it('releases an active allocation and decrements the counter under a departure row lock', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce([{ id: DEPARTURE_ID }])
      .mockResolvedValueOnce([{ capacity_units: 3 }])
      .mockResolvedValueOnce([{ id: DEPARTURE_ID }]);
    const service = new CapacityAllocationService();

    await expect(service.release({ $queryRawUnsafe: query } as never, {
      departureId: DEPARTURE_ID,
      bookingId: BOOKING_ID,
      allocationSequence: 1,
    })).resolves.toEqual({ released: true, capacityUnits: 3 });

    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[0]?.[0]).toContain('FOR UPDATE');
    expect(query.mock.calls[1]?.[0]).toContain("status = 'ACTIVE'");
    expect(query.mock.calls[2]?.[0]).toContain('capacity_allocated - $2::integer');
  });

  it('treats an already released allocation as an idempotent no-op', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce([{ id: DEPARTURE_ID }])
      .mockResolvedValueOnce([]);
    const service = new CapacityAllocationService();

    await expect(service.release({ $queryRawUnsafe: query } as never, {
      departureId: DEPARTURE_ID,
      bookingId: BOOKING_ID,
      allocationSequence: 1,
    })).resolves.toEqual({ released: false, capacityUnits: 0 });
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('fails closed when the allocation and departure capacity counter diverge', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce([{ id: DEPARTURE_ID }])
      .mockResolvedValueOnce([{ capacity_units: 3 }])
      .mockResolvedValueOnce([]);
    const service = new CapacityAllocationService();

    await expect(service.release({ $queryRawUnsafe: query } as never, {
      departureId: DEPARTURE_ID,
      bookingId: BOOKING_ID,
      allocationSequence: 1,
    })).rejects.toBeInstanceOf(InternalServerErrorException);
  });
});
