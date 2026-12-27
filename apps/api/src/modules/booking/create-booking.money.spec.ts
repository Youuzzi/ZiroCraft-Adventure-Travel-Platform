import { describe, expect, it } from 'vitest';
import { CreateBookingService } from './create-booking.service.js';

describe('CreateBookingService whole-Rupiah deposit rounding', () => {
  const service = Object.create(CreateBookingService.prototype) as CreateBookingService;
  const halfAmount = Reflect.get(service, 'halfAmount') as (value: string) => string;
  const subtractMoney = Reflect.get(service, 'subtractMoney') as (left: string, right: string) => string;

  it.each([
    ['1', '1'],
    ['2', '1'],
    ['3', '2'],
    ['1000001', '500001'],
  ])('rounds 50 percent of %s Rupiah half-up to %s Rupiah', (total, expectedDeposit) => {
    expect(halfAmount.call(service, total)).toBe(expectedDeposit);
    expect(BigInt(expectedDeposit) + BigInt(subtractMoney.call(service, total, expectedDeposit))).toBe(BigInt(total));
  });
});
