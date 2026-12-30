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
    const service = new PaymentReadService(
      {
        $transaction: transaction,
      } as unknown as PrismaService,
      {} as PaymentAllocationService,
      { record: vi.fn().mockResolvedValue(undefined) } as never,
    );
    await service.listTransactions({});
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'RepeatableRead',
    });
    expect(execute).toHaveBeenCalledWith('SET TRANSACTION READ ONLY');
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls.every((call) => String(call[0]).trimStart().startsWith('SELECT'))).toBe(
      true,
    );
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
    await expect(service.listTransactions({ page: '0' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(transaction).not.toHaveBeenCalled();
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
    expect(result.data).toMatchObject({ collectibleOutstanding: '400', grossOutstanding: '700' });
    expect(audit.record).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'PAYMENT_OBLIGATION_READ', metadata: { readOnly: true } }),
    );
  });
});
