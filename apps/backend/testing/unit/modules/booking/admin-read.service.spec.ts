import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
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
});
