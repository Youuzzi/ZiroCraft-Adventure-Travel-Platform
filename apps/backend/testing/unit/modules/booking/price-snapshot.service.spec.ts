import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { BookingPriceCalculator } from '../../../../src/modules/booking/price-calculator.js';
import { BookingPriceSnapshotService } from '../../../../src/modules/booking/price-snapshot.service.js';

const BOOKING_ID = '11111111-1111-4111-8111-111111111111';
const PARTICIPANTS = [
  { id: '22222222-2222-4222-8222-222222222222' },
  { id: '33333333-3333-4333-8333-333333333333' },
];
const ADD_ON_ID = '44444444-4444-4444-8444-444444444444';

function calculation() {
  return new BookingPriceCalculator().calculate({
    participants: PARTICIPANTS,
    packageTier: {
      id: '55555555-5555-4555-8555-555555555555',
      name: 'Paket A',
      unitAmount: '100000.00',
      currency: 'IDR',
    },
    meetingPoint: {
      id: '66666666-6666-4666-8666-666666666666',
      name: 'Meeting Point',
      feePerParticipant: '15000.00',
      currency: 'IDR',
    },
    addOns: [
      {
        addOnId: ADD_ON_ID,
        productAddOnId: '77777777-7777-4777-8777-777777777777',
        name: 'Dokumentasi',
        pricingUnit: 'PER_BOOKING',
        quantity: 1,
        unitAmount: '50000.00',
        currency: 'IDR',
        minQuantity: 0,
        maxQuantity: 1,
      },
    ],
  });
}

describe('BookingPriceSnapshotService', () => {
  it('persists immutable header, participant/shared lines and selected BookingAddOn rows through the supplied transaction', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ id: '88888888-8888-4888-8888-888888888888' }])
      .mockResolvedValue([]);
    const service = new BookingPriceSnapshotService();

    await expect(
      service.create({ $queryRawUnsafe: query } as never, BOOKING_ID, calculation()),
    ).resolves.toEqual({
      priceSnapshotId: '88888888-8888-4888-8888-888888888888',
      lineCount: 5,
      addOnCount: 1,
    });

    expect(query).toHaveBeenCalledTimes(7);
    expect(String(query.mock.calls[0]?.[0])).toContain('INSERT INTO booking_price_snapshots');
    expect(String(query.mock.calls[1]?.[0])).toContain('INSERT INTO booking_price_snapshot_lines');
    expect(String(query.mock.calls[5]?.[0])).toContain('INSERT INTO booking_price_snapshot_lines');
    expect(String(query.mock.calls[6]?.[0])).toContain('INSERT INTO booking_add_ons');
  });

  it('rejects totals or participant scopes that do not match the immutable calculation', async () => {
    const query = vi.fn();
    const service = new BookingPriceSnapshotService();
    const invalid = calculation();
    invalid.lines[0] = { ...invalid.lines[0]!, participantId: null };

    await expect(
      service.create({ $queryRawUnsafe: query } as never, BOOKING_ID, invalid),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects duplicate selected AddOns before persistence', async () => {
    const query = vi.fn();
    const service = new BookingPriceSnapshotService();
    const invalid = calculation();
    invalid.addOns.push({ ...invalid.addOns[0]! });

    await expect(
      service.create({ $queryRawUnsafe: query } as never, BOOKING_ID, invalid),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });
});
