import { describe, expect, it, vi } from 'vitest';
import {
  PaymentAllocationService,
  moneyToMinorUnits,
  minorUnitsToMoney,
  splitByLargestRemainder,
} from '../../../../src/modules/payment/allocation.service.js';

const ids = [
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
] as const;

describe('PaymentAllocationService largest-remainder algorithm', () => {
  it('allocates exact minor units and resolves equal remainders by participant ID', () => {
    const result = splitByLargestRemainder(
      100n,
      ids.map((participantId) => ({ participantId, amountMinor: 1n })),
    );
    expect(result).toEqual([
      { participantId: ids[1], amountMinor: 34n },
      { participantId: ids[2], amountMinor: 33n },
      { participantId: ids[0], amountMinor: 33n },
    ]);
    expect(result.reduce((sum, item) => sum + item.amountMinor, 0n)).toBe(100n);
  });

  it('uses participant price weights for shared Booking-level components', () => {
    const result = splitByLargestRemainder(100n, [
      { participantId: ids[0], amountMinor: 200n },
      { participantId: ids[1], amountMinor: 100n },
    ]);
    expect(result).toEqual([
      { participantId: ids[1], amountMinor: 33n },
      { participantId: ids[0], amountMinor: 67n },
    ]);
  });

  it('uses equal shares when the source snapshot has no positive participant weights', () => {
    const result = splitByLargestRemainder(5n, [
      { participantId: ids[0], amountMinor: 0n },
      { participantId: ids[1], amountMinor: 0n },
    ]);
    expect(result).toEqual([
      { participantId: ids[1], amountMinor: 3n },
      { participantId: ids[0], amountMinor: 2n },
    ]);
  });

  it('converts IDR decimal values to and from exact minor units', () => {
    expect(moneyToMinorUnits('12345.00')).toBe(12_345n);
    expect(minorUnitsToMoney(12_345n)).toBe('12345');
    expect(() => moneyToMinorUnits('12345.67')).toThrowError();
    expect(() => moneyToMinorUnits('12.345')).toThrowError();
  });
});

describe('PaymentAllocationService participant-scoped BALANCE', () => {
  it('allocates a scoped BALANCE transaction only to the named active participant share', async () => {
    const participantOne = ids[0];
    const participantTwo = ids[1];
    const transactionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const bookingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const query = vi.fn(async (sql: string, ...values: unknown[]) => {
      void values;
      if (sql.includes('FROM booking_participants WHERE')) {
        return [
          { id: participantOne, status: 'ACTIVE' },
          { id: participantTwo, status: 'ACTIVE' },
        ];
      }
      if (sql.includes('FROM booking_price_snapshots')) {
        return [
          {
            subtotal: '1000.00',
            discount_total: '0.00',
            fee_total: '0.00',
            tax_total: '0.00',
            grand_total: '1000.00',
            amount_due: '1000.00',
          },
        ];
      }
      if (sql.includes('FROM booking_price_snapshot_lines')) {
        return [
          {
            participant_id: participantOne,
            allocation_scope: 'PARTICIPANT',
            line_total: '600.00',
          },
          {
            participant_id: participantTwo,
            allocation_scope: 'PARTICIPANT',
            line_total: '400.00',
          },
        ];
      }
      if (sql.includes('FROM payment_transaction_participant_allocations allocation')) {
        return [{ participant_id: participantOne, paid_amount: '200.00' }];
      }
      if (sql.includes('INSERT INTO payment_transaction_participant_allocations')) {
        return [{ id: transactionId }];
      }
      return [];
    });
    const service = new PaymentAllocationService();

    await service.allocate({ $queryRawUnsafe: query } as never, {
      paymentTransactionId: transactionId,
      bookingId,
      paymentStage: 'BALANCE',
      participantId: participantOne,
      amount: '400.00',
      currency: 'IDR',
    });

    const inserts = query.mock.calls.filter(([sql]) =>
      sql.includes('INSERT INTO payment_transaction_participant_allocations'),
    );
    expect(inserts).toHaveLength(1);
    expect(inserts[0]?.[1]).toBe(transactionId);
    expect(inserts[0]?.[3]).toBe(participantOne);
    expect(inserts[0]?.[5]).toBe('400');
  });

  it('rejects an incomplete price snapshot whose line subtotal differs from the snapshot subtotal', async () => {
    const participantId = ids[0];
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM booking_participants WHERE')) {
        return [{ id: participantId, status: 'ACTIVE' }];
      }
      if (sql.includes('FROM booking_price_snapshots')) {
        return [
          {
            subtotal: '1000.00',
            discount_total: '0.00',
            fee_total: '0.00',
            tax_total: '0.00',
            grand_total: '1000.00',
            amount_due: '1000.00',
          },
        ];
      }
      if (sql.includes('FROM booking_price_snapshot_lines')) {
        return [
          {
            participant_id: participantId,
            allocation_scope: 'PARTICIPANT',
            line_total: '900.00',
          },
        ];
      }
      return [];
    });
    const service = new PaymentAllocationService();
    await expect(
      service.getGrossParticipantShares(
        { $queryRawUnsafe: query } as never,
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      ),
    ).rejects.toThrow('PAYMENT_ALLOCATION_PRICE_SNAPSHOT_TOTAL_MISMATCH');
  });

  it('rejects a scoped BALANCE amount that differs from the participant remaining share', async () => {
    const participantOne = ids[0];
    const transactionId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const bookingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM booking_participants WHERE')) {
        return [{ id: participantOne, status: 'ACTIVE' }];
      }
      if (sql.includes('FROM booking_price_snapshots')) {
        return [
          {
            subtotal: '1000.00',
            discount_total: '0.00',
            fee_total: '0.00',
            tax_total: '0.00',
            grand_total: '1000.00',
            amount_due: '1000.00',
          },
        ];
      }
      if (sql.includes('FROM booking_price_snapshot_lines')) {
        return [
          {
            participant_id: participantOne,
            allocation_scope: 'PARTICIPANT',
            line_total: '1000.00',
          },
        ];
      }
      if (sql.includes('FROM payment_transaction_participant_allocations allocation')) {
        return [];
      }
      return [];
    });
    const service = new PaymentAllocationService();
    await expect(
      service.allocate({ $queryRawUnsafe: query } as never, {
        paymentTransactionId: transactionId,
        bookingId,
        paymentStage: 'BALANCE',
        participantId: participantOne,
        amount: '999.00',
        currency: 'IDR',
      }),
    ).rejects.toThrow('PAYMENT_BALANCE_PARTICIPANT_ALLOCATION_MISMATCH');
  });
});

describe('PaymentAllocationService payment edge conditions', () => {
  it.each([
    { total: 1n, weights: [1n, 1n, 1n] },
    { total: 2n, weights: [1n, 1n, 1n] },
    { total: 5n, weights: [2n, 3n, 5n] },
    { total: 1_000_001n, weights: [1n, 1n, 1n] },
  ])('conserves every Rupiah for total $total', ({ total, weights }) => {
    const participants = ids.map((participantId, index) => ({
      participantId,
      amountMinor: weights[index]!,
    }));
    const result = splitByLargestRemainder(total, participants);
    expect(result.reduce((sum, item) => sum + item.amountMinor, 0n)).toBe(total);
    expect(result.every((item) => item.amountMinor >= 0n)).toBe(true);
    expect(splitByLargestRemainder(total, [...participants].reverse())).toEqual(result);
  });

  it('rejects empty, negative, out-of-range, and malformed allocation inputs', () => {
    expect(() => splitByLargestRemainder(1n, [])).toThrow('PAYMENT_ALLOCATION_SPLIT_INVALID');
    expect(() =>
      splitByLargestRemainder(-1n, [{ participantId: ids[0], amountMinor: 1n }]),
    ).toThrow('PAYMENT_ALLOCATION_SPLIT_INVALID');
    expect(() =>
      splitByLargestRemainder(1_000_000_000_000n, [{ participantId: ids[0], amountMinor: 1n }]),
    ).toThrow('PAYMENT_ALLOCATION_SPLIT_INVALID');
    expect(() =>
      splitByLargestRemainder(1n, [{ participantId: 'not-a-uuid', amountMinor: 1n }]),
    ).toThrow('PAYMENT_ALLOCATION_WEIGHT_INVALID');
    expect(() =>
      splitByLargestRemainder(1n, [{ participantId: ids[0], amountMinor: -1n }]),
    ).toThrow('PAYMENT_ALLOCATION_WEIGHT_INVALID');
  });

  it('excludes cancelled and forfeited participants from collectible balance shares', async () => {
    const activeId = ids[0];
    const cancelledId = ids[1];
    const forfeitedId = ids[2];
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM booking_participants WHERE')) {
        return [
          { id: activeId, status: 'ACTIVE' },
          { id: cancelledId, status: 'CANCELLED' },
          { id: forfeitedId, status: 'FORFEITED' },
        ];
      }
      if (sql.includes('FROM booking_price_snapshots')) {
        return [
          {
            subtotal: '1000.00',
            discount_total: '0.00',
            fee_total: '0.00',
            tax_total: '0.00',
            grand_total: '1000.00',
            amount_due: '1000.00',
          },
        ];
      }
      if (sql.includes('FROM booking_price_snapshot_lines')) {
        return [
          { participant_id: activeId, allocation_scope: 'PARTICIPANT', line_total: '400.00' },
          { participant_id: cancelledId, allocation_scope: 'PARTICIPANT', line_total: '300.00' },
          { participant_id: forfeitedId, allocation_scope: 'PARTICIPANT', line_total: '300.00' },
        ];
      }
      if (sql.includes('FROM payment_transaction_participant_allocations allocation')) {
        return [{ participant_id: activeId, paid_amount: '100.00' }];
      }
      return [];
    });
    const service = new PaymentAllocationService();
    await expect(
      service.getRemainingActiveParticipantShares(
        { $queryRawUnsafe: query } as never,
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      ),
    ).resolves.toEqual([{ participantId: activeId, amountMinor: 300n }]);
  });

  it('fails closed when recorded participant allocations exceed the immutable share', async () => {
    const participantId = ids[0];
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM booking_participants WHERE')) {
        return [{ id: participantId, status: 'ACTIVE' }];
      }
      if (sql.includes('FROM booking_price_snapshots')) {
        return [
          {
            subtotal: '1000.00',
            discount_total: '0.00',
            fee_total: '0.00',
            tax_total: '0.00',
            grand_total: '1000.00',
            amount_due: '1000.00',
          },
        ];
      }
      if (sql.includes('FROM booking_price_snapshot_lines')) {
        return [
          { participant_id: participantId, allocation_scope: 'PARTICIPANT', line_total: '1000.00' },
        ];
      }
      if (sql.includes('FROM payment_transaction_participant_allocations allocation')) {
        return [{ participant_id: participantId, paid_amount: '1001.00' }];
      }
      return [];
    });
    const service = new PaymentAllocationService();
    await expect(
      service.getRemainingActiveParticipantShares(
        { $queryRawUnsafe: query } as never,
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      ),
    ).rejects.toThrow('PAYMENT_ALLOCATION_NEGATIVE_REMAINING');
  });
});
