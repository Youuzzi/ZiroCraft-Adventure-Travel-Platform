import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PaymentObligationService } from '../../../../src/modules/payment/payment-obligation.service.js';

const BOOKING_ID = '11111111-1111-4111-8111-111111111111';

describe('PaymentObligationService', () => {
  it('creates one aggregate DP obligation with an exact 50 percent deposit', async () => {
    const query = vi.fn().mockResolvedValue([{ id: '22222222-2222-4222-8222-222222222222' }]);
    const service = new PaymentObligationService();
    const balanceDueAt = new Date('2027-01-01T00:00:00.000Z');

    await expect(
      service.create({ $queryRawUnsafe: query } as never, {
        bookingId: BOOKING_ID,
        obligationCode: 'OBL-NUN-2026-0001',
        currency: 'IDR',
        amountDue: '1000000',
        paymentPlan: 'DEPOSIT_AND_BALANCE',
        depositAmount: '500000',
        balanceDueAt,
      }),
    ).resolves.toEqual({ paymentObligationId: '22222222-2222-4222-8222-222222222222' });

    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]?.[0]).toContain("'UNPAID'");
    expect(query.mock.calls[0]?.[0]).toContain('deposit_due_at');
    expect(query.mock.calls[0]?.[1]).toBe(BOOKING_ID);
  });

  it('creates a FULL obligation without a deposit or balance deadline', async () => {
    const query = vi.fn().mockResolvedValue([{ id: '33333333-3333-4333-8333-333333333333' }]);
    const service = new PaymentObligationService();

    await service.create({ $queryRawUnsafe: query } as never, {
      bookingId: BOOKING_ID,
      obligationCode: 'OBL-NUN-2026-0002',
      currency: 'IDR',
      amountDue: '750000',
      paymentPlan: 'FULL',
      depositAmount: null,
      balanceDueAt: null,
    });

    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]?.[6]).toBe(null);
    expect(query.mock.calls[0]?.[7]).toBe(null);
  });

  it('accepts a half-up rounded deposit for an odd whole-Rupiah obligation', async () => {
    const query = vi.fn().mockResolvedValue([{ id: '44444444-4444-4444-8444-444444444444' }]);
    const service = new PaymentObligationService();

    await expect(
      service.create({ $queryRawUnsafe: query } as never, {
        bookingId: BOOKING_ID,
        obligationCode: 'OBL-NUN-2026-0005',
        currency: 'IDR',
        amountDue: '3',
        paymentPlan: 'DEPOSIT_AND_BALANCE',
        depositAmount: '2',
        balanceDueAt: new Date('2027-01-01T00:00:00.000Z'),
      }),
    ).resolves.toEqual({ paymentObligationId: '44444444-4444-4444-8444-444444444444' });
    expect(query).toHaveBeenCalledOnce();
  });

  it('rejects a deposit that differs from the half-up 50 percent amount', async () => {
    const query = vi.fn();
    const service = new PaymentObligationService();

    await expect(
      service.create({ $queryRawUnsafe: query } as never, {
        bookingId: BOOKING_ID,
        obligationCode: 'OBL-NUN-2026-0003',
        currency: 'IDR',
        amountDue: '1000000',
        paymentPlan: 'DEPOSIT_AND_BALANCE',
        depositAmount: '499999',
        balanceDueAt: new Date('2027-01-01T00:00:00.000Z'),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects non-IDR currency and amounts beyond the whole-Rupiah storage limit', async () => {
    const query = vi.fn();
    const service = new PaymentObligationService();
    await expect(
      service.create({ $queryRawUnsafe: query } as never, {
        bookingId: BOOKING_ID,
        obligationCode: 'OBL-NUN-2026-0006',
        currency: 'USD',
        amountDue: '1000',
        paymentPlan: 'FULL',
        depositAmount: null,
        balanceDueAt: null,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create({ $queryRawUnsafe: query } as never, {
        bookingId: BOOKING_ID,
        obligationCode: 'OBL-NUN-2026-0007',
        currency: 'IDR',
        amountDue: '1000000000000',
        paymentPlan: 'FULL',
        depositAmount: null,
        balanceDueAt: null,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create({ $queryRawUnsafe: query } as never, {
        bookingId: BOOKING_ID,
        obligationCode: 'OBL-NUN-2026-0008',
        currency: 'IDR',
        amountDue: '1000.01',
        paymentPlan: 'FULL',
        depositAmount: null,
        balanceDueAt: null,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects a FULL plan carrying a deposit or balance deadline', async () => {
    const query = vi.fn();
    const service = new PaymentObligationService();

    await expect(
      service.create({ $queryRawUnsafe: query } as never, {
        bookingId: BOOKING_ID,
        obligationCode: 'OBL-NUN-2026-0004',
        currency: 'IDR',
        amountDue: '1000000',
        paymentPlan: 'FULL',
        depositAmount: '1000000',
        balanceDueAt: null,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });
});
