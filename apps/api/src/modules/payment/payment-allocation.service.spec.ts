import { describe, expect, it } from 'vitest';
import { moneyToMinorUnits, minorUnitsToMoney, splitByLargestRemainder } from './payment-allocation.service.js';

const ids = [
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
] as const;

describe('PaymentAllocationService largest-remainder algorithm', () => {
  it('allocates exact minor units and resolves equal remainders by participant ID', () => {
    const result = splitByLargestRemainder(100n, ids.map(participantId => ({ participantId, amountMinor: 1n })));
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
    expect(moneyToMinorUnits('12345.67')).toBe(1_234_567n);
    expect(minorUnitsToMoney(1_234_567n)).toBe('12345.67');
    expect(() => moneyToMinorUnits('12.345')).toThrowError();
  });
});
