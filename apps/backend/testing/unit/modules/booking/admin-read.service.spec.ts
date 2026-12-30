import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BookingReadService } from '../../../../src/modules/booking/admin-read.service.js';

describe('BookingReadService', () => {
  it('returns only confirmed operational Booking rows and payment summary', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: '11111111-1111-4111-8111-111111111111',
          bookingReference: 'NUN-ABC123',
          bookingStatus: 'CONFIRMED',
          confirmedAt: new Date('2026-12-23T10:00:00.000Z'),
          createdAt: new Date('2026-12-23T09:00:00.000Z'),
          bookerName: 'Legacy Booker Name',
          bookerNameCiphertext: 'encrypted-booker-name',
          tripTitle: 'Gunung Test',
          departureReference: 'DEP-ABC123',
          departureStartsAt: new Date('2027-01-10T01:00:00.000Z'),
          departureEndsAt: new Date('2027-01-10T09:00:00.000Z'),
          participantCount: 2,
          paymentPlan: 'DEPOSIT_AND_BALANCE',
          paymentStatus: 'DEPOSIT_PAID',
          bookingTotal: '2000000.00',
          paidAmount: '1000000.00',
          remainingAmount: '1000000.00',
        },
      ])
      .mockResolvedValueOnce([{ total: 1n }]);
    const pii = { decrypt: vi.fn().mockReturnValue('Booker Test') };
    const service = new BookingReadService({ $queryRawUnsafe: query } as never, pii as never);
    const result = await service.list({ q: 'NUN-ABC123', limit: '25', offset: '0' });

    expect(result.meta).toEqual({ limit: 25, offset: 0, total: 1 });
    expect(result.data[0]).toMatchObject({
      bookingReference: 'NUN-ABC123',
      bookerName: 'Booker Test',
      paymentType: 'DP',
      paymentStatus: 'DEPOSIT_PAID',
      bookingTotal: '2000000.00',
      paidAmount: '1000000.00',
      remainingAmount: '1000000.00',
    });
    expect(pii.decrypt).toHaveBeenCalledWith('encrypted-booker-name', 'BOOKER_NAME');
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0]?.[0]).toContain('booking.confirmed_at IS NOT NULL');
    expect(query.mock.calls[1]?.[0]).toContain('booking.confirmed_at IS NOT NULL');
  });

  it('rejects invalid filters before querying', async () => {
    const query = vi.fn();
    const service = new BookingReadService(
      { $queryRawUnsafe: query } as never,
      { decrypt: vi.fn() } as never,
    );
    await expect(service.list({ departureId: 'not-a-uuid' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.list({ limit: '101' })).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('returns immutable snapshots and aggregate payment without participant PII', async () => {
    const query = vi.fn().mockResolvedValueOnce([
      {
        id: '11111111-1111-4111-8111-111111111111',
        bookingReference: 'NUN-ABC123',
        bookingStatus: 'CONFIRMED',
        participationType: 'OPEN_TRIP',
        confirmedAt: new Date('2026-12-23T10:00:00.000Z'),
        createdAt: new Date('2026-12-23T09:00:00.000Z'),
        participantCount: 2,
        currency: 'IDR',
        tripSlug: 'gunung-test',
        tripTitle: 'Gunung Test',
        participants: [
          {
            participantReference: 'NUN-P-42',
            status: 'ACTIVE',
            currentDepartureReference: 'DEP-COHORT1',
            currentDepartureStartsAt: '2027-01-10T01:00:00.000Z',
          },
        ],
        departureReference: 'DEP-ABC123',
        departureStartsAt: new Date('2027-01-10T01:00:00.000Z'),
        departureEndsAt: new Date('2027-01-10T09:00:00.000Z'),
        sourceSnapshot: { meetingPoint: { name: 'Basecamp' }, itinerary: [{ title: 'Pendakian' }] },
        priceCurrency: 'IDR',
        subtotal: '2000000.00',
        discountTotal: '0.00',
        feeTotal: '0.00',
        taxTotal: '0.00',
        grandTotal: '2000000.00',
        priceLines: [
          {
            type: 'PACKAGE',
            description: 'Paket perjalanan',
            quantity: '2.000',
            unitAmount: '1000000.00',
            lineTotal: '2000000.00',
          },
        ],
        refundPolicyCode: 'NUN_STANDARD',
        refundPolicyVersion: 1,
        refundRules: { timezone: 'Asia/Jakarta' },
        refundPolicyCapturedAt: new Date('2026-12-23T09:00:00.000Z'),
        paymentPlan: 'FULL',
        paymentStatus: 'PAID',
        amountDue: '2000000.00',
        depositAmount: null,
        depositDueAt: null,
        balanceDueAt: null,
        paidAmount: '2000000.00',
        remainingAmount: '0.00',
      },
    ]);
    const service = new BookingReadService(
      { $queryRawUnsafe: query } as never,
      {
        decrypt: vi.fn(),
      } as never,
    );

    const result = await service.detail('11111111-1111-4111-8111-111111111111');

    expect(result.data).toMatchObject({
      bookingReference: 'NUN-ABC123',
      trip: { slug: 'gunung-test', title: 'Gunung Test' },
      participants: [
        { participantReference: 'NUN-P-42', currentDepartureReference: 'DEP-COHORT1' },
      ],
      priceSnapshot: {
        grandTotal: '2000000.00',
        lines: [{ type: 'PACKAGE', lineTotal: '2000000.00' }],
      },
      refundPolicySnapshot: { code: 'NUN_STANDARD', version: 1 },
      payment: { plan: 'FULL', paidAmount: '2000000.00', remainingAmount: '0.00' },
    });
    expect(JSON.stringify(result)).not.toMatch(/bookerName|participantName|phone|fullName|nik/i);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]?.[1]).toBe('11111111-1111-4111-8111-111111111111');
    expect(query.mock.calls[0]?.[0]).toContain('booking.confirmed_at IS NOT NULL');
  });

  it('rejects invalid detail ids and hides missing or unconfirmed bookings', async () => {
    const query = vi.fn().mockResolvedValueOnce([]);
    const service = new BookingReadService(
      { $queryRawUnsafe: query } as never,
      {
        decrypt: vi.fn(),
      } as never,
    );

    await expect(service.detail('not-a-uuid')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.detail('11111111-1111-4111-8111-111111111111')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(query).toHaveBeenCalledTimes(1);
  });
});
