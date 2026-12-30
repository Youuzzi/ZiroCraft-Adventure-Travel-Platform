import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '@zirocraft/database';
import { PaymentReadService } from '../../../../src/modules/payment/payment-read.service.js';
import { PaymentAllocationService } from '../../../../src/modules/payment/allocation.service.js';

describe('PaymentReadService', () => {
  it('runs transaction and obligation reads in read-only repeatable-read transactions', async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const query = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: 0n }]);
    const tx = { $executeRawUnsafe: execute, $queryRawUnsafe: query };
    const transaction = vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new PaymentReadService(
      {
        $transaction: transaction,
      } as unknown as PrismaService,
      {} as PaymentAllocationService,
      audit as never,
    );
    await service.listTransactions({}, '44444444-4444-4444-8444-444444444444', {
      requestId: 'payment-read-list-test',
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'PAYMENT_TRANSACTION_LIST_READ',
        entityType: 'PAYMENT_TRANSACTION_LIST',
        metadata: { readOnly: true },
      }),
    );
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'RepeatableRead',
    });
    expect(execute).toHaveBeenCalledWith('SET TRANSACTION READ ONLY');
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls.every((call) => String(call[0]).trimStart().startsWith('SELECT'))).toBe(
      true,
    );
  });
  it('uses Jakarta calendar dates as inclusive date-only filters and rejects reversed ranges', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: 0n }]);
    const transaction = vi.fn(async (callback: (value: unknown) => Promise<unknown>) =>
      callback({ $executeRawUnsafe: vi.fn(), $queryRawUnsafe: query }),
    );
    const service = new PaymentReadService(
      { $transaction: transaction } as unknown as PrismaService,
      {} as PaymentAllocationService,
      { record: vi.fn().mockResolvedValue(undefined) } as never,
    );
    await service.listTransactions(
      { from: '2026-12-30', to: '2026-12-30' },
      '44444444-4444-4444-8444-444444444444',
      { requestId: 'payment-read-date-test' },
    );
    const rowArgs = query.mock.calls[0] as unknown as unknown[];
    expect(rowArgs[5]).toEqual(new Date('2026-12-29T17:00:00.000Z'));
    expect(rowArgs[6]).toEqual(new Date('2026-12-30T17:00:00.000Z'));
    await expect(
      service.listTransactions(
        { from: '2026-12-31', to: '2026-12-30' },
        '44444444-4444-4444-8444-444444444444',
        { requestId: 'payment-read-date-test' },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.listTransactions(
        { from: '2026-12-30T12:00:00' },
        '44444444-4444-4444-8444-444444444444',
        { requestId: 'payment-read-date-test' },
      ),
    ).rejects.toMatchObject({
      response: { code: 'PAYMENT_DATE_TIMEZONE_REQUIRED' },
    });
  });

  it('uses the normalized provider value for both rows and count queries', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: 0n }]);
    const transaction = vi.fn(async (callback: (value: unknown) => Promise<unknown>) =>
      callback({ $executeRawUnsafe: vi.fn(), $queryRawUnsafe: query }),
    );
    const service = new PaymentReadService(
      { $transaction: transaction } as unknown as PrismaService,
      {} as PaymentAllocationService,
      { record: vi.fn().mockResolvedValue(undefined) } as never,
    );
    await service.listTransactions(
      { provider: ' midtrans ' },
      '44444444-4444-4444-8444-444444444444',
      { requestId: 'payment-read-provider-normalization-test' },
    );
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0]?.[4]).toBe('MIDTRANS');
    expect(query.mock.calls[1]?.[4]).toBe('MIDTRANS');
  });

  it('rejects unsupported provider filters before querying', async () => {
    const transaction = vi.fn();
    const service = new PaymentReadService(
      { $transaction: transaction } as unknown as PrismaService,
      {} as PaymentAllocationService,
      { record: vi.fn().mockResolvedValue(undefined) } as never,
    );
    await expect(
      service.listTransactions({ provider: 'OTHER' }, '44444444-4444-4444-8444-444444444444', {
        requestId: 'payment-read-provider-test',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects malformed identifiers and pagination before querying', async () => {
    const transaction = vi.fn();
    const service = new PaymentReadService(
      {
        $transaction: transaction,
      } as unknown as PrismaService,
      {} as PaymentAllocationService,
      { record: vi.fn().mockResolvedValue(undefined) } as never,
    );
    await expect(
      service.transactionDetail('not-an-id', '44444444-4444-4444-8444-444444444444', {
        requestId: 'payment-read-unit-test',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.listTransactions({ page: '0' }, '44444444-4444-4444-8444-444444444444', {
        requestId: 'payment-read-unit-test',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('fails closed when a refund reservation exceeds its participant allocation', async () => {
    const participantId = '44444444-4444-4444-8444-444444444444';
    const tx = {
      $executeRawUnsafe: vi.fn().mockResolvedValue(undefined),
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          {
            bookingReference: 'NUN-BOOKING-1',
            bookingTotal: '1000.00',
            currency: 'IDR',
            tripTitle: 'Trip snapshot',
            packageName: 'Paket snapshot',
            departureReference: 'DEP-1',
            departureStartsAt: new Date('2027-01-10T00:00:00.000Z'),
            priceSnapshotId: '55555555-5555-4555-8555-555555555555',
          },
        ])
        .mockResolvedValueOnce([
          {
            id: participantId,
            participantReference: 'PAX-1',
            status: 'ACTIVE',
            paidAmount: '1000.00',
            refundableCeiling: '0.00',
            invalidRefundReservation: true,
          },
        ]),
    };
    const service = new PaymentReadService(
      {
        $transaction: vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) =>
          callback(tx),
        ),
      } as unknown as PrismaService,
      {
        getGrossParticipantShares: vi
          .fn()
          .mockResolvedValue([{ participantId, amountMinor: 1000n }]),
      } as unknown as PaymentAllocationService,
      { record: vi.fn().mockResolvedValue(undefined) } as never,
    );

    await expect(
      service.bookingAllocations(
        '33333333-3333-4333-8333-333333333333',
        '44444444-4444-4444-8444-444444444444',
        { requestId: 'payment-read-refund-reservation-test' },
      ),
    ).rejects.toThrow('PAYMENT_REFUND_RESERVATION_EXCEEDS_ALLOCATION');
  });

  it('rejects participant ledger overpayment instead of clamping the remaining amount', async () => {
    const participantId = '44444444-4444-4444-8444-444444444444';
    const tx = {
      $executeRawUnsafe: vi.fn().mockResolvedValue(undefined),
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([
          {
            bookingReference: 'NUN-BOOKING-1',
            bookingTotal: '1000.00',
            currency: 'IDR',
            tripTitle: 'Trip snapshot',
            packageName: 'Paket snapshot',
            departureReference: 'DEP-1',
            departureStartsAt: new Date('2027-01-10T00:00:00.000Z'),
            priceSnapshotId: '55555555-5555-4555-8555-555555555555',
          },
        ])
        .mockResolvedValueOnce([
          {
            id: participantId,
            participantReference: 'PAX-1',
            status: 'ACTIVE',
            paidAmount: '1200.00',
            refundableCeiling: '0.00',
            invalidRefundReservation: false,
          },
        ]),
    };
    const service = new PaymentReadService(
      {
        $transaction: vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) =>
          callback(tx),
        ),
      } as unknown as PrismaService,
      {
        getGrossParticipantShares: vi
          .fn()
          .mockResolvedValue([{ participantId, amountMinor: 1000n }]),
      } as unknown as PaymentAllocationService,
      { record: vi.fn().mockResolvedValue(undefined) } as never,
    );

    await expect(
      service.bookingAllocations(
        '33333333-3333-4333-8333-333333333333',
        '44444444-4444-4444-8444-444444444444',
        { requestId: 'payment-read-overpayment-test' },
      ),
    ).rejects.toThrow('PAYMENT_ALLOCATION_NEGATIVE_REMAINING');
  });

  it('separates gross remaining from collectible ACTIVE participant balance', async () => {
    const tx = {
      $executeRawUnsafe: vi.fn().mockResolvedValue(undefined),
      $queryRawUnsafe: vi.fn().mockResolvedValue([
        {
          id: '22222222-2222-4222-8222-222222222222',
          bookingId: '33333333-3333-4333-8333-333333333333',
          amountDue: '1000.00',
          recognizedPaid: '300.00',
          priceSnapshotId: '55555555-5555-4555-8555-555555555555',
        },
      ]),
    };
    const transaction = vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );
    const allocation = {
      getRemainingActiveParticipantShares: vi
        .fn()
        .mockResolvedValue([
          { participantId: '44444444-4444-4444-8444-444444444444', amountMinor: 400n },
        ]),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new PaymentReadService(
      { $transaction: transaction } as unknown as PrismaService,
      allocation as unknown as PaymentAllocationService,
      audit as never,
    );
    const result = await service.obligationDetail(
      '22222222-2222-4222-8222-222222222222',
      '44444444-4444-4444-8444-444444444444',
      { requestId: 'payment-read-unit-test' },
    );
    expect(result.data).toMatchObject({
      collectibleOutstanding: '400',
      grossOutstanding: '700',
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'PAYMENT_OBLIGATION_READ', metadata: { readOnly: true } }),
    );

    const overpaidTx = {
      $executeRawUnsafe: vi.fn().mockResolvedValue(undefined),
      $queryRawUnsafe: vi.fn().mockResolvedValue([
        {
          id: '22222222-2222-4222-8222-222222222222',
          bookingId: '33333333-3333-4333-8333-333333333333',
          amountDue: '1000.00',
          recognizedPaid: '1200.00',
          priceSnapshotId: '55555555-5555-4555-8555-555555555555',
        },
      ]),
    };
    const overpaidService = new PaymentReadService(
      {
        $transaction: vi.fn(async (callback: (value: typeof overpaidTx) => Promise<unknown>) =>
          callback(overpaidTx),
        ),
      } as unknown as PrismaService,
      allocation as unknown as PaymentAllocationService,
      audit as never,
    );
    await expect(
      overpaidService.obligationDetail(
        '22222222-2222-4222-8222-222222222222',
        '44444444-4444-4444-8444-444444444444',
        { requestId: 'payment-read-overpayment-test' },
      ),
    ).rejects.toThrow('PAYMENT_OBLIGATION_RECOGNIZED_OVERPAYMENT');
  });
});
