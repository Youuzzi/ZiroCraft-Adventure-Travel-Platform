import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calculateOutstanding,
  FinanceOverviewService,
} from '../../../../src/modules/finance-overview/finance-overview.service.js';

describe('FinanceOverviewService', () => {
  const tx = {
    $executeRawUnsafe: vi.fn(),
    $queryRawUnsafe: vi.fn(),
  };
  const prisma = {
    $transaction: vi.fn(),
  };
  let service: FinanceOverviewService;

  beforeEach(() => {
    vi.resetAllMocks();
    tx.$executeRawUnsafe.mockResolvedValue(0);
    tx.$queryRawUnsafe.mockImplementation(async (query: string) => {
      if (query.includes('transaction_timestamp()'))
        return [{ data_as_of: new Date('2026-12-26T00:00:00.000Z') }];
      return [];
    });
    prisma.$transaction.mockImplementation(async (callback: (client: typeof tx) => unknown) =>
      callback(tx),
    );
    service = new FinanceOverviewService(prisma as never);
  });

  it('reads all Finance metrics from one repeatable-read, read-only snapshot', async () => {
    const result = await service.getOverview({
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-26T23:59:59.999Z',
    });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
      'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY',
    );
    expect(result.dataAsOf).toEqual(new Date('2026-12-26T00:00:00.000Z'));
    expect(result.metrics).toMatchObject({
      bookingValue: [],
      recognizedInflow: [],
      outstandingObligation: [],
      refundOutflow: [],
      exceptionalRefundCashOut: [],
      paymentExceptionReturnCashOut: [],
      recordedExpenses: [],
      financeAdjustments: [],
      paymentExceptionQueue: [],
      reconciliationStatus: [],
    });
    const statements = tx.$queryRawUnsafe.mock.calls.map((call) => String(call[0]));
    expect(statements.length).toBe(11);
    expect(statements.every((sql) => !/\b(INSERT|UPDATE|DELETE|TRUNCATE)\b/i.test(sql))).toBe(true);
  });

  it('runs the same read-only snapshot through an explicitly supplied restricted reader client', async () => {
    const reader = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    const result = await service.getOverviewFromDatabase(reader as never, {});
    expect(reader.$transaction).toHaveBeenCalledOnce();
    expect(tx.$executeRawUnsafe).toHaveBeenCalledWith(
      'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY',
    );
    expect(result.dataAsOf).toEqual(new Date('2026-12-26T00:00:00.000Z'));
  });

  it('rejects invalid and inverted date ranges before opening a transaction', async () => {
    await expect(service.getOverview({ from: 'not-a-date' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.getOverview({ from: '2026-12-26', to: '2026-12-25' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.getOverview({ from: '2025-01-01', to: '2026-12-26' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('calculates outstanding only from ACTIVE participant shares using snapshot largest-remainder allocation', () => {
    const result = calculateOutstanding(
      [
        {
          booking_id: 'booking-1',
          currency: 'IDR',
          snapshot_currency: 'IDR',
          amount_due: '100.00',
          grand_total: '100.00',
          status: 'PARTIALLY_PAID',
        },
      ],
      [
        {
          booking_id: 'booking-1',
          participant_id: '00000000-0000-4000-8000-000000000001',
          status: 'ACTIVE',
          in_date_range: true,
        },
        {
          booking_id: 'booking-1',
          participant_id: '00000000-0000-4000-8000-000000000002',
          status: 'ACTIVE',
          in_date_range: true,
        },
        {
          booking_id: 'booking-1',
          participant_id: '00000000-0000-4000-8000-000000000003',
          status: 'FORFEITED',
          in_date_range: false,
        },
      ],
      [
        {
          booking_id: 'booking-1',
          participant_id: '00000000-0000-4000-8000-000000000001',
          allocation_scope: 'PARTICIPANT',
          line_total: '1.00',
        },
        {
          booking_id: 'booking-1',
          participant_id: '00000000-0000-4000-8000-000000000002',
          allocation_scope: 'PARTICIPANT',
          line_total: '1.00',
        },
        {
          booking_id: 'booking-1',
          participant_id: '00000000-0000-4000-8000-000000000003',
          allocation_scope: 'PARTICIPANT',
          line_total: '1.00',
        },
      ],
      [
        {
          booking_id: 'booking-1',
          participant_id: '00000000-0000-4000-8000-000000000001',
          paid_amount: '34.00',
        },
        {
          booking_id: 'booking-1',
          participant_id: '00000000-0000-4000-8000-000000000002',
          paid_amount: '10.00',
        },
        {
          booking_id: 'booking-1',
          participant_id: '00000000-0000-4000-8000-000000000003',
          paid_amount: '33.00',
        },
      ],
    );
    expect(result).toEqual([{ currency: 'IDR', amount: '23', bookingCount: 1 }]);
  });

  it('fails closed for unknown participant lifecycle states or snapshot currency drift', () => {
    const obligation = {
      booking_id: 'booking-1',
      currency: 'IDR',
      snapshot_currency: 'IDR',
      amount_due: '10.00',
      grand_total: '10.00',
      status: 'UNPAID',
    };
    const participant = {
      booking_id: 'booking-1',
      participant_id: '00000000-0000-4000-8000-000000000001',
      status: 'UNKNOWN',
      in_date_range: true,
    };
    const line = {
      booking_id: 'booking-1',
      participant_id: '00000000-0000-4000-8000-000000000001',
      allocation_scope: 'PARTICIPANT',
      line_total: '10.00',
    };
    expect(() => calculateOutstanding([obligation], [participant], [line], [])).toThrow(
      InternalServerErrorException,
    );
    expect(() =>
      calculateOutstanding(
        [{ ...obligation, snapshot_currency: 'USD' }],
        [{ ...participant, status: 'ACTIVE' }],
        [line],
        [],
      ),
    ).toThrow(InternalServerErrorException);
  });

  it('fails closed when a participant allocation exceeds its immutable gross share', () => {
    expect(() =>
      calculateOutstanding(
        [
          {
            booking_id: 'booking-1',
            currency: 'IDR',
            snapshot_currency: 'IDR',
            amount_due: '10.00',
            grand_total: '10.00',
            status: 'UNPAID',
          },
        ],
        [
          {
            booking_id: 'booking-1',
            participant_id: '00000000-0000-4000-8000-000000000001',
            status: 'ACTIVE',
            in_date_range: true,
          },
        ],
        [
          {
            booking_id: 'booking-1',
            participant_id: '00000000-0000-4000-8000-000000000001',
            allocation_scope: 'PARTICIPANT',
            line_total: '10.00',
          },
        ],
        [
          {
            booking_id: 'booking-1',
            participant_id: '00000000-0000-4000-8000-000000000001',
            paid_amount: '11.00',
          },
        ],
      ),
    ).toThrow(InternalServerErrorException);
  });
});
