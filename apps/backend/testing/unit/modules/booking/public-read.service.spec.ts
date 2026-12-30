import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { BookingPublicReadService } from '../../../../src/modules/booking/public-read.service.js';

describe('BookingPublicReadService', () => {
  it('requires a matching booking access grant and returns only safe booking summary data', async () => {
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([{ id: '11111111-1111-4111-8111-111111111111' }])
      .mockResolvedValueOnce([
        {
          bookingReference: 'NUN-ABC123',
          bookingStatus: 'CONFIRMED',
          participantCount: 2,
          currency: 'IDR',
          tripTitle: 'Gunung Test',
          departureReference: 'DEP-ABC123',
          departureStartsAt: new Date('2027-01-10T01:00:00.000Z'),
          departureEndsAt: new Date('2027-01-10T09:00:00.000Z'),
          meetingPoint: { name: 'Basecamp' },
          itinerary: [{ title: 'Pendakian' }],
          packageSnapshot: { name: 'Paket Reguler' },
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
    const validateBookingGrant = vi.fn().mockResolvedValue(true);
    const transaction = vi.fn(async (callback: (tx: unknown) => unknown) =>
      callback({ $queryRaw: queryRaw }),
    );
    const service = new BookingPublicReadService(
      { $transaction: transaction } as never,
      { validateBookingGrant } as never,
    );

    const result = await service.summary('NUN-ABC123', 'opaque-access-token');

    expect(validateBookingGrant).toHaveBeenCalledWith(
      expect.objectContaining({ $queryRaw: queryRaw }),
      '11111111-1111-4111-8111-111111111111',
      'opaque-access-token',
    );
    expect(result.data).toMatchObject({
      bookingReference: 'NUN-ABC123',
      trip: { title: 'Gunung Test' },
      snapshot: { meetingPoint: { name: 'Basecamp' } },
      payment: { plan: 'FULL', status: 'PAID', remainingAmount: '0.00' },
    });
    expect(JSON.stringify(result)).not.toMatch(/bookerName|participantName|phone|fullName|nik/i);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('does not return summary data when the grant is missing or invalid', async () => {
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([{ id: '11111111-1111-4111-8111-111111111111' }]);
    const transaction = vi.fn(async (callback: (tx: unknown) => unknown) =>
      callback({ $queryRaw: queryRaw }),
    );
    const service = new BookingPublicReadService(
      { $transaction: transaction } as never,
      { validateBookingGrant: vi.fn().mockResolvedValue(false) } as never,
    );

    await expect(service.summary('NUN-ABC123', 'wrong-token')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(queryRaw).toHaveBeenCalledOnce();
  });
});
