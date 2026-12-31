import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, afterEach, vi } from 'vitest';
import { CheckoutContextService } from '../../../../src/modules/booking/checkout-context.service.js';

const originalKey = process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
const CONTEXT_ID = '11111111-1111-4111-8111-111111111111';
const DEPARTURE_ID = '22222222-2222-4222-8222-222222222222';
const BOOKING_ID = '33333333-3333-4333-8333-333333333333';
const SLOT_ONE = '44444444-4444-4444-8444-444444444444';
const SLOT_TWO = '55555555-5555-4555-8555-555555555555';
const TOKEN = Buffer.alloc(32, 7).toString('base64url');

describe('CheckoutContextService finalization commands', () => {
  afterEach(() => {
    if (originalKey === undefined) delete process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY;
    else process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = originalKey;
  });

  it('locks an ACTIVE context and verifies every exact unused participant slot', async () => {
    process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = Buffer.alloc(32, 17).toString('base64');
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: CONTEXT_ID,
          checkout_kind: 'OPEN_TRIP_BOOKING',
          departure_id: DEPARTURE_ID,
          participant_count: 2,
          status: 'ACTIVE',
          booking_id: null,
          expires_at: new Date(Date.now() + 600_000),
          absolute_expires_at: new Date(Date.now() + 3_600_000),
        },
      ])
      .mockResolvedValueOnce([{ departure_id: DEPARTURE_ID }])
      .mockResolvedValueOnce([
        {
          expires_at: new Date(Date.now() + 1_800_000),
          absolute_expires_at: new Date(Date.now() + 3_600_000),
        },
      ])
      .mockResolvedValueOnce([
        { id: SLOT_ONE, slot_number: 1, booking_id: null },
        { id: SLOT_TWO, slot_number: 2, booking_id: null },
      ]);
    const service = new CheckoutContextService({} as never, {} as never, {} as never, {} as never);

    const result = await service.lockForBooking(
      { $queryRawUnsafe: query } as never,
      TOKEN,
      'OPEN_TRIP_BOOKING',
      DEPARTURE_ID,
      2,
      [SLOT_ONE, SLOT_TWO],
    );

    expect(result.contextId).toBe(CONTEXT_ID);
    expect(result.participantSlots.map((slot) => slot.checkoutParticipantSlotId)).toEqual([
      SLOT_ONE,
      SLOT_TWO,
    ]);
    expect(query).toHaveBeenCalledTimes(4);
    expect(String(query.mock.calls[0]?.[0])).toContain('FOR UPDATE');
    expect(String(query.mock.calls[1]?.[0])).toContain("product.availability_status = 'ON'");
    expect(String(query.mock.calls[1]?.[0])).toContain('FOR SHARE OF departure, product');
    expect(String(query.mock.calls[3]?.[0])).toContain('FOR UPDATE OF slot');
  });

  it('rejects an ACTIVE checkout context after its Trip is switched OFF', async () => {
    process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = Buffer.alloc(32, 18).toString('base64');
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: CONTEXT_ID,
          checkout_kind: 'OPEN_TRIP_BOOKING',
          departure_id: DEPARTURE_ID,
          participant_count: 2,
          status: 'ACTIVE',
          booking_id: null,
          expires_at: new Date(Date.now() + 600_000),
          absolute_expires_at: new Date(Date.now() + 3_600_000),
        },
      ])
      .mockResolvedValueOnce([]);
    const service = new CheckoutContextService({} as never, {} as never, {} as never, {} as never);
    await expect(
      service.lockForBooking(
        { $queryRawUnsafe: query } as never,
        TOKEN,
        'OPEN_TRIP_BOOKING',
        DEPARTURE_ID,
        2,
        [SLOT_ONE, SLOT_TWO],
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(query).toHaveBeenCalledTimes(2);
    expect(String(query.mock.calls[1]?.[0])).toContain("product.availability_status = 'ON'");
  });

  it('allows COMPLETED context only for the same idempotent Booking replay', async () => {
    process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = Buffer.alloc(32, 19).toString('base64');
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: CONTEXT_ID,
          checkout_kind: 'OPEN_TRIP_BOOKING',
          departure_id: DEPARTURE_ID,
          participant_count: 2,
          status: 'COMPLETED',
          booking_id: BOOKING_ID,
          expires_at: new Date(Date.now() + 600_000),
          absolute_expires_at: new Date(Date.now() + 3_600_000),
        },
      ])
      .mockResolvedValueOnce([
        {
          expires_at: new Date(Date.now() + 1_800_000),
          absolute_expires_at: new Date(Date.now() + 3_600_000),
        },
      ])
      .mockResolvedValueOnce([
        { id: SLOT_ONE, slot_number: 1, booking_id: BOOKING_ID },
        { id: SLOT_TWO, slot_number: 2, booking_id: BOOKING_ID },
      ]);
    const service = new CheckoutContextService({} as never, {} as never, {} as never, {} as never);

    const result = await service.lockForBooking(
      { $queryRawUnsafe: query } as never,
      TOKEN,
      'OPEN_TRIP_BOOKING',
      DEPARTURE_ID,
      2,
      [SLOT_ONE, SLOT_TWO],
      { allowCompleted: true, expectedBookingId: BOOKING_ID },
    );

    expect(result.bookingId).toBe(BOOKING_ID);
    expect(result.status).toBe('COMPLETED');
  });

  it('rejects a missing or mismatched context', async () => {
    process.env.PUBLIC_ACCESS_TOKEN_HMAC_KEY = Buffer.alloc(32, 23).toString('base64');
    const query = vi.fn().mockResolvedValueOnce([]);
    const service = new CheckoutContextService({} as never, {} as never, {} as never, {} as never);

    await expect(
      service.lockForBooking(
        { $queryRawUnsafe: query } as never,
        TOKEN,
        'OPEN_TRIP_BOOKING',
        DEPARTURE_ID,
        2,
        [SLOT_ONE, SLOT_TWO],
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    const mismatch = vi.fn().mockResolvedValueOnce([
      {
        id: CONTEXT_ID,
        checkout_kind: 'PRIVATE_TRIP_BOOKING',
        departure_id: DEPARTURE_ID,
        participant_count: 2,
        status: 'ACTIVE',
        booking_id: null,
        expires_at: new Date(Date.now() + 600_000),
        absolute_expires_at: new Date(Date.now() + 3_600_000),
      },
    ]);
    await expect(
      service.lockForBooking(
        { $queryRawUnsafe: mismatch } as never,
        TOKEN,
        'OPEN_TRIP_BOOKING',
        DEPARTURE_ID,
        2,
        [SLOT_ONE, SLOT_TWO],
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('completes a context only when all slots belong to the Booking', async () => {
    const query = vi.fn().mockResolvedValueOnce([{ id: CONTEXT_ID }]);
    const service = new CheckoutContextService({} as never, {} as never, {} as never, {} as never);

    await expect(
      service.completeForBooking({ $queryRawUnsafe: query } as never, CONTEXT_ID, BOOKING_ID),
    ).resolves.toBeUndefined();
    expect(String(query.mock.calls[0]?.[0])).toContain('booking_participants');
    expect(String(query.mock.calls[0]?.[0])).toContain("status = 'ACTIVE'");
  });

  it('rejects completion when participant slots are incomplete', async () => {
    const query = vi.fn().mockResolvedValueOnce([]);
    const service = new CheckoutContextService({} as never, {} as never, {} as never, {} as never);

    await expect(
      service.completeForBooking({ $queryRawUnsafe: query } as never, CONTEXT_ID, BOOKING_ID),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
