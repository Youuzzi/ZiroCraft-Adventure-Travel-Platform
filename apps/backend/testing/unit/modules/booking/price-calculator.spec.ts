import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { BookingPriceCalculator } from '../../../../src/modules/booking/price-calculator.js';

const PARTICIPANTS = [
  { id: '11111111-1111-4111-8111-111111111111' },
  { id: '22222222-2222-4222-8222-222222222222' },
];

const PACKAGE_TIER = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Paket A',
  unitAmount: '100000.00',
  currency: 'IDR',
};

const MEETING_POINT = {
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Meeting Point Bekasi',
  feePerParticipant: '15000.00',
  currency: 'IDR',
};

describe('BookingPriceCalculator', () => {
  it('calculates package and Meeting Point per participant with participant-scoped lines', () => {
    const result = new BookingPriceCalculator().calculate({
      participants: PARTICIPANTS,
      packageTier: PACKAGE_TIER,
      meetingPoint: MEETING_POINT,
    });

    expect(result).toMatchObject({
      currency: 'IDR',
      participantCount: 2,
      subtotal: '230000',
      discountTotal: '0',
      feeTotal: '0',
      taxTotal: '0',
      grandTotal: '230000',
    });
    expect(result.lines).toHaveLength(4);
    expect(
      result.lines.every(
        (line) => line.allocationScope === 'PARTICIPANT' && line.participantId !== null,
      ),
    ).toBe(true);
  });

  it('applies each approved AddOn unit and stores selected AddOns as booking-shared lines', () => {
    const result = new BookingPriceCalculator().calculate({
      participants: PARTICIPANTS,
      packageTier: PACKAGE_TIER,
      meetingPoint: MEETING_POINT,
      addOns: [
        {
          addOnId: '55555555-5555-4555-8555-555555555555',
          productAddOnId: '66666666-6666-4666-8666-666666666666',
          name: 'Asuransi peserta',
          pricingUnit: 'PER_PARTICIPANT',
          quantity: 1,
          unitAmount: '20000.00',
          currency: 'IDR',
          minQuantity: 0,
          maxQuantity: null,
        },
        {
          addOnId: '77777777-7777-4777-8777-777777777777',
          productAddOnId: '88888888-8888-4888-8888-888888888888',
          name: 'Dokumentasi',
          pricingUnit: 'PER_BOOKING',
          quantity: 1,
          unitAmount: '50000.00',
          currency: 'IDR',
          minQuantity: 0,
          maxQuantity: 1,
        },
        {
          addOnId: '99999999-9999-4999-8999-999999999999',
          productAddOnId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          name: 'Merchandise perjalanan',
          pricingUnit: 'PER_UNIT',
          quantity: 2,
          unitAmount: '10000.00',
          currency: 'IDR',
          minQuantity: 1,
          maxQuantity: 3,
        },
        {
          addOnId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          productAddOnId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          name: 'Layanan porter tambahan',
          pricingUnit: 'PER_GUIDE',
          quantity: 3,
          unitAmount: '5000.00',
          currency: 'IDR',
          minQuantity: 1,
          maxQuantity: 5,
        },
      ],
    });

    expect(result.grandTotal).toBe('335000');
    expect(result.addOns).toHaveLength(4);
    expect(result.lines.filter((line) => line.lineType === 'ADD_ON')).toHaveLength(4);
    expect(
      result.lines
        .filter((line) => line.lineType === 'ADD_ON')
        .every((line) => line.allocationScope === 'BOOKING_SHARED' && line.participantId === null),
    ).toBe(true);
  });

  it('omits zero-quantity AddOns from totals and snapshots', () => {
    const result = new BookingPriceCalculator().calculate({
      participants: PARTICIPANTS,
      packageTier: PACKAGE_TIER,
      meetingPoint: MEETING_POINT,
      addOns: [
        {
          addOnId: '55555555-5555-4555-8555-555555555555',
          productAddOnId: '66666666-6666-4666-8666-666666666666',
          name: 'AddOn opsional',
          pricingUnit: 'PER_UNIT',
          quantity: 0,
          unitAmount: '10000.00',
          currency: 'IDR',
          minQuantity: 1,
          maxQuantity: 2,
        },
      ],
    });

    expect(result.grandTotal).toBe('230000');
    expect(result.addOns).toHaveLength(0);
    expect(result.lines.filter((line) => line.lineType === 'ADD_ON')).toHaveLength(0);
  });

  it('calculates whole Rupiah amounts without fractional values', () => {
    const result = new BookingPriceCalculator().calculate({
      participants: PARTICIPANTS.slice(0, 1),
      packageTier: { ...PACKAGE_TIER, unitAmount: '1' },
      meetingPoint: { ...MEETING_POINT, feePerParticipant: '2' },
      addOns: [
        {
          addOnId: '55555555-5555-4555-8555-555555555555',
          productAddOnId: '66666666-6666-4666-8666-666666666666',
          name: 'AddOn kecil',
          pricingUnit: 'PER_UNIT',
          quantity: 3,
          unitAmount: '3',
          currency: 'IDR',
          minQuantity: 1,
          maxQuantity: 3,
        },
      ],
    });

    expect(result.grandTotal).toBe('12');
  });

  it('allows unbounded PER_UNIT and PER_GUIDE quantities when maxQuantity is null', () => {
    const result = new BookingPriceCalculator().calculate({
      participants: PARTICIPANTS,
      packageTier: PACKAGE_TIER,
      meetingPoint: MEETING_POINT,
      addOns: [
        {
          addOnId: '55555555-5555-4555-8555-555555555555',
          productAddOnId: '66666666-6666-4666-8666-666666666666',
          name: 'Merchandise tanpa batas atas',
          pricingUnit: 'PER_UNIT',
          quantity: 4,
          unitAmount: '10000.00',
          currency: 'IDR',
          minQuantity: 1,
          maxQuantity: null,
        },
        {
          addOnId: '77777777-7777-4777-8777-777777777777',
          productAddOnId: '88888888-8888-4888-8888-888888888888',
          name: 'Porter tambahan tanpa batas atas',
          pricingUnit: 'PER_GUIDE',
          quantity: 3,
          unitAmount: '5000.00',
          currency: 'IDR',
          minQuantity: 1,
          maxQuantity: null,
        },
      ],
    });

    expect(result.grandTotal).toBe('285000');
    expect(result.addOns).toHaveLength(2);
  });

  it('rejects quantity rules, duplicate AddOns and currency mismatches', () => {
    const calculator = new BookingPriceCalculator();
    const addOn = {
      addOnId: '55555555-5555-4555-8555-555555555555',
      productAddOnId: '66666666-6666-4666-8666-666666666666',
      name: 'AddOn',
      pricingUnit: 'PER_BOOKING' as const,
      quantity: 2,
      unitAmount: '10000.00',
      currency: 'IDR',
      minQuantity: 0,
      maxQuantity: 1,
    };

    expect(() =>
      calculator.calculate({
        participants: PARTICIPANTS,
        packageTier: PACKAGE_TIER,
        meetingPoint: MEETING_POINT,
        addOns: [addOn],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      calculator.calculate({
        participants: PARTICIPANTS,
        packageTier: PACKAGE_TIER,
        meetingPoint: MEETING_POINT,
        addOns: [addOn, { ...addOn, quantity: 1 }],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      calculator.calculate({
        participants: PARTICIPANTS,
        packageTier: PACKAGE_TIER,
        meetingPoint: { ...MEETING_POINT, currency: 'USD' },
      }),
    ).toThrow(BadRequestException);
  });
});
