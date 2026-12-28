import { describe, expect, it } from 'vitest';
import { allocateRefundSourcesFifo } from '../../../../src/modules/refund/source-allocation.js';

const dp = '00000000-0000-4000-8000-000000000001';
const balance = '00000000-0000-4000-8000-000000000002';
const later = '00000000-0000-4000-8000-000000000003';

describe('Refund FIFO source allocation', () => {
  it('allocates the earlier DP source first and continues to settlement', () => {
    expect(
      allocateRefundSourcesFifo('1500000.00', [
        {
          paymentTransactionId: balance,
          receivedAt: new Date('2026-12-10T03:00:00Z'),
          netAllocatedAmount: '1000000.00',
          reservedAmount: '0.00',
        },
        {
          paymentTransactionId: dp,
          receivedAt: new Date('2026-12-01T03:00:00Z'),
          netAllocatedAmount: '1000000.00',
          reservedAmount: '0.00',
        },
      ]),
    ).toEqual([
      { paymentTransactionId: dp, sourceAmount: '1000000' },
      { paymentTransactionId: balance, sourceAmount: '500000' },
    ]);
  });

  it('uses only the unreserved share before moving to the next transaction', () => {
    expect(
      allocateRefundSourcesFifo('500000.00', [
        {
          paymentTransactionId: dp,
          receivedAt: new Date('2026-12-01T03:00:00Z'),
          netAllocatedAmount: '1000000.00',
          reservedAmount: '700000.00',
        },
        {
          paymentTransactionId: balance,
          receivedAt: new Date('2026-12-10T03:00:00Z'),
          netAllocatedAmount: '1000000.00',
          reservedAmount: '0.00',
        },
      ]),
    ).toEqual([
      { paymentTransactionId: dp, sourceAmount: '300000' },
      { paymentTransactionId: balance, sourceAmount: '200000' },
    ]);
  });

  it('uses UUID ascending as a deterministic tie-breaker for equal received_at', () => {
    expect(
      allocateRefundSourcesFifo('100.00', [
        {
          paymentTransactionId: later,
          receivedAt: new Date('2026-12-01T03:00:00Z'),
          netAllocatedAmount: '100.00',
          reservedAmount: '0.00',
        },
        {
          paymentTransactionId: dp,
          receivedAt: new Date('2026-12-01T03:00:00Z'),
          netAllocatedAmount: '100.00',
          reservedAmount: '0.00',
        },
      ]),
    ).toEqual([{ paymentTransactionId: dp, sourceAmount: '100' }]);
  });

  it('skips exhausted sources and requires exact source coverage', () => {
    expect(
      allocateRefundSourcesFifo('250.00', [
        {
          paymentTransactionId: dp,
          receivedAt: new Date('2026-12-01T03:00:00Z'),
          netAllocatedAmount: '100.00',
          reservedAmount: '100.00',
        },
        {
          paymentTransactionId: balance,
          receivedAt: new Date('2026-12-10T03:00:00Z'),
          netAllocatedAmount: '300.00',
          reservedAmount: '0.00',
        },
      ]),
    ).toEqual([{ paymentTransactionId: balance, sourceAmount: '250' }]);
    expect(() =>
      allocateRefundSourcesFifo('301.00', [
        {
          paymentTransactionId: balance,
          receivedAt: new Date('2026-12-10T03:00:00Z'),
          netAllocatedAmount: '300.00',
          reservedAmount: '0.00',
        },
      ]),
    ).toThrow('REFUND_SOURCE_BALANCE_INSUFFICIENT');
  });

  it('rejects duplicate, invalid, or over-reserved source candidates', () => {
    const candidate = {
      paymentTransactionId: dp,
      receivedAt: new Date(),
      netAllocatedAmount: '100.00',
      reservedAmount: '0.00',
    };
    expect(() => allocateRefundSourcesFifo('1.00', [candidate, candidate])).toThrow(
      'REFUND_SOURCE_TRANSACTION_DUPLICATE',
    );
    expect(() =>
      allocateRefundSourcesFifo('1.00', [{ ...candidate, receivedAt: new Date('invalid') }]),
    ).toThrow('REFUND_SOURCE_RECEIVED_AT_INVALID');
    expect(() =>
      allocateRefundSourcesFifo('1.00', [{ ...candidate, reservedAmount: '101.00' }]),
    ).toThrow('REFUND_SOURCE_RESERVATION_EXCEEDS_ALLOCATION');
  });

  it('rejects zero or negative refund amounts', () => {
    expect(() => allocateRefundSourcesFifo('0.00', [])).toThrow(
      'REFUND_SOURCE_AMOUNT_MUST_BE_POSITIVE',
    );
  });
});
